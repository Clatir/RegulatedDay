/**
 * The search palette (Ctrl K, D387): a window over the current screen – a field, the arrow keys, Enter opens the result
 * (a click does the same), Esc or a click beside it closes. Matching is `shared/search.ts`; the days come from the main
 * process once when it opens, everything else from the data the window already has. Empty: the last chosen results and
 * the commands.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactElement } from 'react'
import type { SearchCorpus } from '@shared/api'
import { buildIndex, hitView, queryWords, searchIndex, type GroupId, type Range, type SearchRecord } from '@shared/search'
import { useCompact } from '../../components/compact'
import { OldLogsLine } from '../../components/OldLogsLine'
import { EmptyState, cx } from '../../components/ui'
import { onModal, useEscapeLayer } from '../../lib/escape'
import { DIALOG_BACKDROP } from '../../lib/outside'
import { withoutAway } from '../../lib/awayWords'
import { useData } from '../../store/data'
import { PAGE_LABEL, pageKeys } from '../../app/pages'
import { PaletteActions } from './PaletteActions'
import type { PaletteAction } from './actionList'
import { choose, firstStop, loadRecents, recentRecords, rowsOf, saveRecent, selectable, stepIndex, todayOf, withChanges, withoutReasoned, type Row } from './paletteLogic'
import { useQuickSettings } from './useQuickSettings'
import { commandsOf, searchRecords } from './records'
import { closeSearch, useSearch } from './searchStore'

export function Palette() {
  return useSearch((s) => s.open) ? <PaletteBody /> : null
}

/** The text with the marked ranges (the phrase typed) in bold, in the lamp colour. */
function Marked({ text, ranges }: { text: string; ranges: Range[] }) {
  const parts: Array<string | ReactElement> = []
  let at = 0
  ranges.forEach(([a, b], i) => {
    if (a > at) parts.push(text.slice(at, a))
    parts.push(
      <mark key={i} className="bg-transparent font-semibold text-lamp">
        {text.slice(a, b)}
      </mark>
    )
    at = b
  })
  if (at < text.length) parts.push(text.slice(at))
  return <>{parts}</>
}

const NO_ACTIONS: PaletteAction[] = []

type Days = SearchCorpus | 'loading' | 'failed'

function PaletteBody() {
  const [query, setQuery] = useState('')
  const [opened, setOpened] = useState<ReadonlySet<GroupId>>(new Set())
  // null: the start of the list (`firstStop`) – until the arrows or the mouse pick a row.
  const [active, setActive] = useState<number | null>(null)
  const [days, setDays] = useState<Days>('loading')
  // The phone (T4190): the days read again once the older days' logs came („Pobierz”); a computer reads them once.
  const [reads, setReads] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  // D1081: the actions on the block running or selected (`paletteActions`) – the main window only: the phone's palette has none.
  const [actions, setActions] = useState<PaletteAction[]>([])
  const { rd, templates, requests, routines, seriesPlans, allDay } = useData()
  const viewToday = useData((s) => s.view?.today ?? null)
  const today = todayOf(viewToday)
  useEscapeLayer(true, closeSearch)
  // The phone (TEL5, T4258): the palette is the whole screen above the menu (UX-TEL-8 – the menu stays, or the keyboard when it is up, D954), a „Zamknij” beside the field (no Esc), no hint of keys.
  const compact = useCompact()
  useEffect(() => {
    // A dialog of the page waits meanwhile (its shortcuts, as for any dialog); the focus comes back where it was.
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const modal = onModal()
    input.current?.focus()
    return () => {
      modal.off()
      if (before?.isConnected) before.focus()
    }
  }, [])
  useEffect(() => {
    let gone = false
    window.rd.searchDays().then(
      (c) => !gone && setDays(c),
      () => !gone && setDays('failed')
    )
    return () => {
      gone = true
    }
  }, [reads])
  const own = compact ? NO_ACTIONS : actions
  // „Rytuał” of the actions (the ritual is due) stands in the place of the static command of the same name.
  const ritualDue = own.some((a) => a.record.id === 'ritual')
  const records = useMemo(() => {
    const found = searchRecords({ today, rd, templates, requests, routines, series: seriesPlans, allDay, blocks: typeof days === 'object' ? days.blocks : [], pageLabel: PAGE_LABEL, pageKeys: compact ? () => null : pageKeys, phone: compact })
    return [...own.map((a) => a.record), ...(ritualDue ? found.filter((r) => !(r.kind === 'command' && r.id === 'ritual')) : found)]
  }, [today, rd, templates, requests, routines, seriesPlans, allDay, days, compact, own, ritualDue])
  const index = useMemo(() => buildIndex(records), [records])
  const qw = useMemo(() => queryWords(query), [query])
  const [recents] = useState(loadRecents)
  // D1124: a setting changed from the words („bufor 10”) – the computer's palette, as the actions of D1081.
  const quick = useQuickSettings(query, today, records, !compact)
  const rows: Row[] = useMemo(() => {
    if (qw.length) return withChanges(rowsOf(withoutReasoned(searchIndex(index, query, today), quick.reasoned), opened), quick.changes, quick.leads)
    const last = recentRecords(recents, records)
    return [
      // D1081: the actions on top while the field is empty.
      ...(own.length ? [{ type: 'head', label: 'Działania' } as Row, ...own.map((a): Row => ({ type: 'hit', record: a.record }))] : []),
      ...(last.length ? [{ type: 'head', label: 'Ostatnio wybrane' } as Row, ...last.map((record): Row => ({ type: 'hit', record }))] : []),
      { type: 'head', label: 'Polecenia' },
      ...commandsOf(compact)
        .filter((c) => !(ritualDue && c.id === 'ritual'))
        .map((record): Row => ({ type: 'hit', record }))
    ]
  }, [qw, index, query, today, opened, recents, records, compact, own, ritualDue, quick])
  const stops = useMemo(() => selectable(rows), [rows])
  const current = Math.min(active ?? firstStop(rows, stops), Math.max(stops.length - 1, 0))
  const rowAt = stops[current] ?? -1
  const selected = rows[rowAt]
  const changesSetting = selected?.type === 'hit' && quick.changes.includes(selected.record)
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [rowAt, rows])

  const run = (i: number) => {
    const row = rows[stops[i] ?? -1]
    if (!row) return
    if (row.type === 'more') setOpened(new Set([...opened, row.group]))
    else if (row.type === 'hit') {
      // D1081: an action does what the same words do in the window (the palette closes first, its focus goes back); it is no result to remember.
      const action = row.record.kind === 'action' ? own.find((a) => a.record.id === row.record.id) : undefined
      if (row.record.kind !== 'action') saveRecent(row.record)
      closeSearch()
      if (action) action.run()
      else if (row.record.kind === 'action') quick.apply(row.record.id)
      else choose(row.record, today)
    }
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setActive(stepIndex(current, stops.length, e.key === 'ArrowDown' ? 1 : -1))
    } else if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      run(current)
    } else if (e.key === 'Tab') {
      // The focus stays in the field: the results are chosen with the arrows.
      e.preventDefault()
    }
  }
  const note =
    days === 'loading'
      ? 'Wczytuję dni…'
      : days === 'failed'
        ? 'Nie udało się wczytać dni – szukam tylko w tym, co okno już ma.'
        : !days.complete
          ? 'Część dni jest teraz nieczytelna – ich bloków może brakować w wynikach.'
          : null

  return (
    <div className={compact ? 'fixed inset-x-0 top-0 bottom-[max(var(--phone-nav-h,0px),var(--kb-inset,0px))] z-50 flex flex-col bg-bg pt-[env(safe-area-inset-top)]' : 'fixed inset-0 z-50 flex items-start justify-center scrim px-4 pt-[12vh]'} data-sheet={compact ? 'full' : undefined} onMouseDown={(e) => !compact && e.target === e.currentTarget && closeSearch()} {...{ [DIALOG_BACKDROP]: '' }} data-testid="search">
      <div role="dialog" aria-modal="true" aria-label="Szukaj" className={compact ? 'flex min-h-0 w-full flex-1 flex-col overflow-hidden bg-panel' : 'flex max-h-[70vh] w-full max-w-[640px] animate-fade-in flex-col overflow-hidden rounded-lg border border-line-strong bg-panel'}>
        <div className={compact ? 'flex shrink-0 items-center gap-2 border-b border-line pr-2' : 'contents'}>
        <input
          ref={input}
          value={query}
          onChange={(e) => {
            setQuery(e.currentTarget.value)
            setActive(null)
            setOpened(new Set())
          }}
          onKeyDown={onKey}
          role="combobox"
          aria-expanded="true"
          aria-controls="search-list"
          aria-activedescendant={rowAt >= 0 ? `search-row-${rowAt}` : undefined}
          aria-label="Szukaj"
          placeholder={compact ? 'Szukaj bloków, notatek, szablonów…' : withoutAway('Szukaj bloków, notatek, wydarzeń, szablonów, próśb, rutyn, ustawień…', rd.general.features)}
          className={cx('input w-full shrink-0 rounded-none border-x-0 border-t-0 px-4 text-[14px]', compact ? 'min-w-0 flex-1 border-b-0' : 'h-[42px]')}
          data-testid="search-input"
        />
        {compact && (
          <button type="button" className="btn shrink-0" onClick={closeSearch} data-testid="search-close">
            Zamknij
          </button>
        )}
        </div>
        {compact && <OldLogsLine className="shrink-0 border-b border-line px-4 py-1.5" onFetched={() => setReads((x) => x + 1)} testId="search-old-logs" />}
        <div id="search-list" ref={list} role="listbox" className="min-h-0 flex-1 overflow-y-auto py-1" data-testid="search-results">
          {qw.length > 0 && rows.length === 0 && (
            <EmptyState why={`Nic nie pasuje do „${query.trim()}”. Szukam po początkach słów – bez ogonków i wielkości liter, ale bez literówek. Spróbuj początku innego słowa.`} data-testid="search-empty" />
          )}
          {rows.map((row, i) => {
            if (row.type === 'head')
              return (
                <div key={`h${i}`} className="px-4 pb-1 pt-2 text-[11.5px] text-muted" data-testid="search-head">
                  {row.label}
                </div>
              )
            const on = i === rowAt
            const common = { id: `search-row-${i}`, role: 'option', 'aria-selected': on, onMouseMove: () => setActive(stops.indexOf(i)), onClick: () => run(stops.indexOf(i)) } as const
            if (row.type === 'more')
              return (
                <div key={`m${i}`} {...common} className={cx('cursor-default px-4 py-1.5 text-[12.5px] text-lamp phone:flex phone:min-h-[44px] phone:items-center', on && 'bg-lamp-soft')} data-testid="search-more">
                  Pokaż jeszcze {row.rest}
                </div>
              )
            const r: SearchRecord = row.record
            const v = qw.length ? hitView(r, qw) : { title: [], snippet: null }
            return (
              <div key={`r${i}`} {...common} className={cx('flex cursor-default flex-col justify-center gap-0.5 px-4 py-1.5 phone:min-h-[48px]', on && 'bg-lamp-soft')} data-testid="search-hit" data-kind={r.kind}>
                <div className="flex items-baseline gap-3">
                  <span className="min-w-0 flex-1 truncate">
                    <Marked text={r.title} ranges={v.title} />
                  </span>
                  {r.hint && (
                    <span className="num max-w-[55%] shrink-0 truncate text-[11.5px] text-muted" title={r.hint}>
                      {r.hint}
                    </span>
                  )}
                </div>
                {v.snippet && (
                  <span className="truncate text-[12px] text-muted">
                    <Marked text={v.snippet.text} ranges={v.snippet.ranges} />
                  </span>
                )}
              </div>
            )
          })}
        </div>
        {!compact && <PaletteActions today={today} onActions={setActions} />}
        <div className="flex shrink-0 items-center gap-3 border-t border-line px-4 py-1.5 text-[11.5px] text-muted">
          {!compact && <span>↑↓ wybór · Enter {changesSetting ? 'zmienia ustawienie' : 'otwiera'} · Esc zamyka</span>}
          {note && (
            <span className="ml-auto" data-testid="search-note">
              {note}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
