/**
 * „Na skali: <nazwa>” (1.46.0, D734, D735, T3561): one event on the scale of the others – the configurator's list for one pool at a time (the tabs
 * G·E·B·C in the colours of the pools, the filter, „Szukaj wydarzenia”, the header of the axis, the rows `PoolRow` with the scale the configurator
 * remembered, the ticks of the patterns of the last run, the keys of the configurator) with the event on top, stood out, and the other events of the pool under
 * it. One save „Zapisz N wydarzeń” (`applyOnScale`, with „Cofnij” as the configurator's); „Anuluj” and Esc drop what was moved – there is no draft (T3561).
 * A block's own numbers go – at the save's choice – to the block alone or to its source (subcategory / variant / routine: every block of it without its own
 * cost); a form's numbers go back to the form (`onPick`), only the others are written.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFeature } from '../../store/features'
import { useCompact } from '../../components/compact'
import { DEFAULT_SCALE, hintValue } from '@shared/engine/costWizard'
import { onScaleCount, onScalePlan, targetRow, type BlockChoice } from '@shared/engine/onScale'
import { POOLS, type Pool } from '@shared/model/categories'
import { Dialog } from '../../components/Dialog'
import { cx, Segmented } from '../../components/ui'
import { useBusy } from '../../lib/busy'
import { poolColor } from '../plan/energyDraw'
import { useWizardStored } from './costWizardSave'
import { closeOnScale, useOnScale, type OnScaleOpen } from './onScaleStore'
import { feltMark, useFeltCosts, applyOnScale } from './onScaleSave'
import { asksChoice, BLOCK_ONLY_TEXT, defaultChoice, feltKeyOf, followedSource, formCosts, NO_VALUES, onScaleTitle, otherItems, poolChanges, savedChoice, scaleDraft, scaleRowView, selfChanged, sourceChoiceText, sourceItem, tabText, withScaleValue } from './onScaleView'
import { AxisHeader } from './PoolStep'
import { PoolRow } from './PoolRow'
import { useWizardItems } from './useWizardItems'
import { FILTERS, groupRows, movedKey, POOL_FULL_NAME, saveLabel, visibleItems, type PoolFilter } from './wizardView'
import { useTheme } from '../../store/machine'

const COLUMNS = 'grid-cols-[230px_minmax(300px,1fr)_56px_minmax(170px,240px)]'
const noop = (): void => undefined

export function OnScaleDialog({ open, onClose }: { open: OnScaleOpen; onClose: () => void }) {
  const theme = useTheme()
  const { target, onPick } = open
  const compact = useCompact()
  const items = useWizardItems()
  const routinesOn = useFeature('routines')
  const { scale: stored, hint } = useWizardStored()
  const scale = stored ?? DEFAULT_SCALE
  const felt = useFeltCosts()
  const row = useMemo(() => targetRow(target, items), [target, items])
  const others = useMemo(() => otherItems(target, items), [target, items])
  const names = useMemo(() => new Map(items.map((i) => [i.key, i.name])), [items])
  const [values, setValues] = useState(NO_VALUES)
  const [pool, setPool] = useState<Pool>('head')
  const [filter, setFilter] = useState<PoolFilter>('all')
  const [query, setQuery] = useState('')
  // The rows set while the filter „nieustawione” is on stay until the filter changes or the focus leaves them (as the configurator's, T3540).
  const [pinned, setPinned] = useState<readonly string[]>([])
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const [choice, setChoice] = useState<BlockChoice>(() => defaultChoice(target))
  const [busy, run] = useBusy()
  const begun = useRef(new Date().toISOString())
  const list = useRef<HTMLDivElement>(null)
  const draft = useMemo(() => scaleDraft(scale, hint, row, values, begun.current), [scale, hint, row, values])
  const visible = useMemo(() => visibleItems(others, draft, pool, filter, query, pinned), [others, draft, pool, filter, query, pinned])
  const groups = useMemo(() => groupRows(visible), [visible])
  const shownKeys = useMemo(() => new Set(visible.map((i) => i.key)), [visible])
  const order = useMemo(() => [row.key, ...visible.map((i) => i.key)], [row.key, visible])
  const active = activeKey != null && order.includes(activeKey) ? activeKey : row.key
  const ask = asksChoice(target, items, row, values)
  const saving = savedChoice(target, items, choice, ask)
  const plan = onScalePlan(target, items, values, saving)
  const follow = followedSource(target, saving, plan.self, row)
  const count = onScaleCount(target, items, values, saving)
  const source = sourceItem(target, items)
  // The window opens on the event's own slider: the keys go to it at once (the dialog's own first focus – the search – goes before this effect).
  useEffect(() => {
    document.querySelector<HTMLElement>(`[data-testid="on-scale"] [data-axis="${CSS.escape(row.key)}"]`)?.focus()
  }, [])
  const move = (key: string, delta: 1 | -1) => {
    const to = movedKey(order, key, delta)
    if (to != null) list.current?.parentElement?.querySelector<HTMLElement>(`[data-axis="${CSS.escape(to)}"]`)?.focus()
  }
  const setValue = (key: string, v: number | null) => setValues((now) => withScaleValue(now, row, key, pool, v))
  const pin = (key: string) => setPinned((k) => (k.includes(key) ? k : [...k, key]))
  const save = () =>
    run(async () => {
      const saved = await applyOnScale(target, items, values, saving)
      // Nothing sent (a toast said why): the window stays as it is.
      if (saved == null) return
      if (target.kind === 'form' && selfChanged(row, values)) onPick?.(formCosts(row, values))
      onClose()
    })
  const rowProps = (it: typeof row, isTarget: boolean) => {
    const parent = it.parentKey ? (names.get(it.parentKey) ?? null) : null
    const feltFor = isTarget ? feltKeyOf(target) : it.key
    return {
      it,
      items,
      draft,
      pool,
      parentName: parent,
      parentShown: !isTarget && it.parentKey != null && shownKeys.has(it.parentKey),
      tail: '',
      hint: hintValue(hint, it.key, pool, items),
      // T3616: the target's mark is the one of the item it takes its cost from (a block's source, a form's edited item).
      felt: feltFor == null ? null : feltMark(felt, feltFor, pool),
      view: scaleRowView(row, values, it, pool, draft, follow, routinesOn),
      plain: true,
      target: isTarget,
      active: it.key === active,
      onFocus: () => setActiveKey(it.key),
      onValue: (x: typeof it, v: number) => {
        if (filter === 'unset') pin(x.key)
        setValue(x.key, v)
      },
      onClear: (x: typeof it) => setValue(x.key, null),
      onLeave: (key: string) => setPinned((k) => (k.includes(key) ? k.filter((x) => x !== key) : k)),
      onChoice: noop,
      onMove: move
    }
  }
  return (
    <Dialog
      title={<span data-testid="on-scale-title">{onScaleTitle(row.name)}</span>}
      onClose={onClose}
      xwide
      // T3599: moved numbers are not lost by a press beside the window (Esc and „Anuluj” drop them); none moved – the backdrop closes as in the other windows.
      keepOnBackdrop={Object.keys(values.self).length > 0 || Object.keys(values.others).length > 0}
      data-testid="on-scale"
      actions={
        <>
          {ask && source && (
            <div role="radiogroup" aria-label="Gdzie zapisać liczby bloku" className="mr-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px]" data-testid="on-scale-choice">
              <label className="flex items-center gap-1.5">
                <input type="radio" name="on-scale-choice" checked={choice === 'block'} onChange={() => setChoice('block')} data-testid="on-scale-choice-block" />
                {BLOCK_ONLY_TEXT}
              </label>
              <label className="flex items-center gap-1.5">
                <input type="radio" name="on-scale-choice" checked={choice === 'source'} onChange={() => setChoice('source')} data-testid="on-scale-choice-source" />
                {sourceChoiceText(source)}
              </label>
            </div>
          )}
          <button type="button" className="btn" onClick={onClose} data-testid="on-scale-cancel">
            Anuluj
          </button>
          <button type="button" className="btn btn-accent" disabled={busy || count === 0} onClick={() => void save()} data-testid="on-scale-save">
            {saveLabel(count)}
          </button>
        </>
      }
    >
      <div className="-mx-4 flex flex-col">
        <div className="flex flex-wrap items-center gap-2 px-4 pb-2" data-testid="on-scale-tabs">
          {POOLS.map((p) => {
            const on = p === pool
            return (
              <button
                key={p}
                type="button"
                className={cx('rounded-md border-b-2 px-3 py-[6px] text-[14px] hover:bg-hover', on ? 'bg-raised font-medium' : 'border-transparent')}
                style={{ color: poolColor(p, theme), borderBottomColor: on ? poolColor(p, theme) : undefined }}
                aria-current={on ? 'step' : undefined}
                onClick={() => {
                  setPool(p)
                  setPinned([])
                }}
                data-testid={`on-scale-tab-${p}`}
              >
                {tabText(POOL_FULL_NAME[p], poolChanges(row, others, values, p))}
              </button>
            )
          })}
          <span className="flex-1" />
          <input className="input w-[200px]" value={query} onChange={(e) => setQuery(e.currentTarget.value)} placeholder="Szukaj wydarzenia" aria-label="Szukaj wydarzenia" data-testid="on-scale-search" />
          <span className="text-[12px] text-muted">Pokaż:</span>
          <Segmented<PoolFilter>
            value={filter}
            options={FILTERS.map((f) => ({ value: f.value, label: f.label }))}
            onChange={(f) => {
              setFilter(f)
              setPinned([])
            }}
            aria-label="Pokaż"
            data-testid="on-scale-filter"
          />
        </div>
        <div className="overflow-x-auto px-4" data-hscroll="">
          <div className="min-w-[760px]">
            <div className={cx('grid items-end gap-x-4 px-2 pb-1.5 pt-1 text-[11px] text-muted', COLUMNS)}>
              <span>Wydarzenie · typowy blok</span>
              <AxisHeader scale={scale} />
              <span className="text-right" style={{ color: poolColor(pool, theme) }}>
                {POOL_FULL_NAME[pool]}
              </span>
              <span>Słowo · stan</span>
            </div>
            <div className="mb-2 rounded-lg border border-lamp bg-lamp-soft" data-testid="on-scale-target">
              <PoolRow {...rowProps(row, true)} />
            </div>
            <div className="max-h-[38vh] overflow-auto" ref={list} data-testid="on-scale-list">
              {groups.map((g) => (
                <div key={g.groupId} data-testid="cost-group" data-group={g.groupId}>
                  <div className="label border-b border-line px-2 pb-1 pt-2">{g.groupName}</div>
                  {g.items.map((it) => (
                    <PoolRow key={it.key} {...rowProps(it, false)} />
                  ))}
                </div>
              ))}
              {!visible.length && (
                <p className="px-2 py-6 text-[13px] text-muted" data-testid="on-scale-empty">
                  {query.trim() || filter !== 'all' ? 'Nic nie pasuje do filtra i szukania.' : 'Nie ma tu innych wydarzeń.'}
                </p>
              )}
            </div>
          </div>
        </div>
        <p className="px-4 pt-2 text-[12px] text-muted">{compact ? 'Dotknij miejsca na osi wiersza albo przeciągnij kropkę' : 'Kliknij miejsce na osi wiersza albo przeciągnij kropkę · ← → o 1 · ↑ ↓ następne wydarzenie · Delete – cofnij zmianę wiersza · Esc – zamknij bez zapisu'}</p>
      </div>
    </Dialog>
  )
}

/** The one place the window is drawn (the app mounts it once). */
export function OnScaleHost() {
  const open = useOnScale((s) => s.open)
  return open ? <OnScaleDialog open={open} onClose={closeOnScale} /> : null
}
