/**
 * Selecting many sprawy and changing them together (D527–D530) for the two places that list them – the page „Sprawy” and the panel beside
 * the axis of „Dziś”. The selection is `useSelection` (`lib/useSelection.ts`) over the lists: Shift+click, Shift+arrows and Ctrl+A go within
 * the list the anchor is in (the order handed to the hook is that list's), Ctrl+click joins sprawy of different lists (T1542) – what is
 * selected in another list stays after the ones of the anchor's list. A plain click selects only the row (and gives it the focus, as before – the
 * target of Del), the right button or Shift+F10 opens „Zmień N spraw” (`casesMenu`) for the whole selection, „Zaplanuj…” opens „Od której?”.
 * Every change says itself in the line of the screen (`GroupLine`, `view`). The hook hands the screen what each row needs (`rowProps`), the line
 * over the lists („Zaplanowano…” aside – that is the line of the window) and the overlay (menu, window).
 */
import { useCallback, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { paths } from '@shared/data/paths'
import { listOf as caseListOf, patchedRaw, type CaseItem } from '@shared/engine/cases'
import { caseSummaryItems } from '@shared/engine/casesGroup'
import { groupSummary } from '@shared/groupSummary'
import { DEFAULT_TASK_CATEGORY, priorityFrom, requestFrom, type CaseList } from '@shared/model/requests'
import { settingsOn } from '@shared/model/settings'
import { logicalDayOf } from '@shared/time/day'
import { shortTitle } from '@shared/widget'
import { ContextMenu, menuBind, type MenuEntry } from '../../components/ContextMenu'
import { useCompact } from '../../components/compact'
import { isEditable, type DeleteTarget } from '../../lib/deleteKey'
import { useSelection, type SelectionApi } from '../../lib/useSelection'
import { categoryCases, dateCases, doneCases, estimateCases, moveCases, priorityCases, restoreCases, type GroupResult } from '../../store/casesGroup'
import { nextTaskText } from '../../store/cases'
import { rawRecord, useData } from '../../store/data'
import { showGroupLine, type GroupView } from '../../store/groupLine'
import { openHistoryOf, toast, undoToast } from '../../store/ui'
import { groupedCategoryOptions } from '../plan/blockView'
import { caseTitle, presetDate } from './casesLogic'
import { CASE_VERB, casesMenu, casesMenuTitle, casesUndo, removeCasesTarget, removeGroup, showCasesLine, type CasesMenuOn } from './groupActions'
import { movedNoting } from './doneFrom'
import { PlanGroupDialog } from './PlanGroupDialog'
import { ownControl } from './usePointerDrag'

/** A press that moved this far is a drag, not a click (`dragStarted`'s 4 px). */
const CLICK_SLOP = 4

export interface CasesGroupOptions {
  /** Where its line stands (`GroupLine view`). */
  view: GroupView
  /** Every sprawa the screen shows. */
  items: readonly CaseItem[]
  /** The ids of each list as the screen shows them, top to bottom – Shift and Ctrl+A go within one. */
  lists: ReadonlyArray<readonly string[]>
  /** Another value drops the selection (the view, the page). */
  scope?: string | null
  /** Whether the keys of the selection are heard (the screen is shown). */
  enabled: boolean
  /** The focus is in this screen: the page and the panel never both take a key. */
  when: (e: KeyboardEvent) => boolean
  /** The panel's drag (`usePointerDrag.started`): a click that follows a gesture that started is no click on the row. */
  dragStarted?: () => boolean
  today: string
}

/** The most of a sprawa's name in the message of its change. */
const ONE_NAME_CHARS = 40

/** What a row of „Sprawy” does for the menu of its sprawa (D1123): its forms under the row, its own „Usuń” and the question before a move. */
export interface RowForms {
  dates: () => void
  steps: () => void
  repeat: () => void
  plan: () => void
  remove: () => void
  /**
   * A change that takes the sprawa to another list: with a rule of „Powtarzaj” written but not saved (it would be lost with its form, D563 P5) the
   * row takes it over – asks, then runs `run` itself; true – taken over.
   */
  ask: (run: () => void) => boolean
}

export interface CasesGroup {
  sel: SelectionApi
  /** The selected sprawy in the order the screen shows them (the order „Zaplanuj…” puts them in). */
  selected: CaseItem[]
  /** „Zaznaczone: 4 · 3 h 20 min · energia −18 G · …” for two and more; null otherwise. */
  summary: string | null
  /** What Del removes when the selection has two or more: „Usunąć 3 sprawy?”; null – the screen's single removal. */
  removeTarget: DeleteTarget | null
  /** Props of the element of a row: the click, the right button and the menu key; `data-selected`. */
  rowProps: (x: CaseItem) => {
    onClick: (e: ReactMouseEvent<HTMLElement>) => void
    onContextMenu: (e: ReactMouseEvent<HTMLElement>) => void
    onKeyDown: (e: ReactKeyboardEvent<HTMLElement>) => void
    onPointerDownCapture: (e: ReactPointerEvent<HTMLElement>) => void
    'data-selected': 'true' | undefined
  }
  /** A row registers what it does for the menu of its sprawa (null – the row is gone); read when the menu is drawn and when it acts. */
  registerRow: (id: string, row: { current: RowForms } | null) => void
  /** The menu of one sprawa – under its „…” and the right button alike (D1123); `forms` – of its row (the matrix and the panel have none). */
  menuOf: (x: CaseItem, forms?: RowForms, prefix?: string) => MenuEntry[]
  /** The menu and the window „Od której?” – rendered once by the screen. */
  overlay: ReactNode
}

export function useCasesGroup(o: CasesGroupOptions): CasesGroup {
  const rd = useData((s) => s.rd)
  // The list the anchor is in (the last click): the order of the hook is its ids; a click on another list moves it there. It goes with the
  // selection: another scope (the matrix and back) has none.
  const scope = o.scope ?? null
  const [held, setHeld] = useState<{ scope: string | null; at: number }>({ scope, at: -1 })
  // Another scope forgets it for good (the matrix and back is not the same selection).
  if (held.scope !== scope) setHeld({ scope, at: -1 })
  const at = held.scope === scope ? held.at : -1
  const setAt = (index: number) => setHeld({ scope, at: index })
  const lists = o.lists
  const flat = useMemo(() => lists.flat(), [lists])
  const order = lists[at] ?? []
  const sel = useSelection({ order, present: flat, scope, enabled: o.enabled, when: o.when })
  const byId = useMemo(() => new Map(o.items.map((x) => [x.record.id, x])), [o.items])
  const place = useMemo(() => new Map(flat.map((id, i) => [id, i])), [flat])
  const itemsOf = (ids: readonly string[]): CaseItem[] =>
    ids
      .flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []))
      .sort((a, b) => (place.get(a.record.id) ?? 0) - (place.get(b.record.id) ?? 0))
  // One array while the selection and the lists are the same (the panel is drawn on every move of a drag).
  const selected = useMemo(() => itemsOf(sel.selected), [sel.selected, byId, place])
  const listOf = (id: string) => lists.findIndex((l) => l.includes(id))

  const rows = useRef(new Map<string, { current: RowForms }>())
  const registerRow = useCallback((id: string, row: { current: RowForms } | null) => void (row ? rows.current.set(id, row) : rows.current.delete(id)), [])
  /** The change of one sprawa taken over by its row (see `RowForms.ask`). */
  const guarded = (ids: readonly string[], run: () => void): void => {
    if (ids.length === 1 && rows.current.get(ids[0]!)?.current.ask(run) === true) return
    run()
  }
  const [menu, setMenu] = useState<{ at: { x: number; y: number }; ids: string[] } | null>(null)
  const [planning, setPlanning] = useState<string[] | null>(null)
  const down = useRef<{ x: number; y: number } | null>(null)
  const names = useMemo(() => ({ rd, settings: settingsOn(rd.settings, o.today) }), [rd, o.today])
  const groups = useMemo(() => groupedCategoryOptions(names), [names])

  const openMenu = (id: string, point: { x: number; y: number }) => {
    const ids = sel.onItemContext(id)
    // The element outside the selection is now the only one selected: the anchor is in its list.
    if (ids.length === 1 && ids[0] === id) setAt(listOf(id))
    setMenu({ at: point, ids: [...ids] })
  }

  const rowProps: CasesGroup['rowProps'] = (x) => {
    const id = x.record.id
    return {
      onPointerDownCapture: (e) => {
        down.current = { x: e.clientX, y: e.clientY }
      },
      onClick: (e) => {
        // The row's own fields and buttons are theirs, and so is an opened form of the row (`data-row-form`: dates, repeat, steps, „Zaplanuj”);
        // a press that moved is a drag of the panel's row.
        if (ownControl(e.target) || isEditable(e.target) || (e.target instanceof Element && e.target.closest('[data-row-form]'))) return
        if (o.dragStarted?.()) {
          down.current = null
          return
        }
        const from = down.current
        if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > CLICK_SLOP) return
        sel.onItemClick(id, e)
        setAt(listOf(id))
        // A click on the row gives it the focus (the row is where Del and the keys of the selection look for it).
        if (document.activeElement !== e.currentTarget) e.currentTarget.focus({ preventScroll: true })
      },
      ...menuBind((at) => openMenu(id, at)),
      'data-selected': sel.isSelected(id) ? 'true' : undefined
    }
  }

  const energy = rd.general.modules.energy
  const summary = useMemo(() => {
    const rules = names.settings.categories
    return groupSummary(caseSummaryItems(selected.map((x) => x.record), rules), { energy })
  }, [selected, names, energy])
  const removeTarget = selected.length >= 2 ? removeCasesTarget(selected.length, () => removeGroup(o.view, selected.map((x) => x.record.id))) : null

  // The phone (D886, T4619): the menu's moves to and out of „Zrobione” keep the memory of the lists as the row's box does.
  const compact = useCompact()
  const act = async (verb: string, run: () => Promise<GroupResult>, one: CaseItem | null) => {
    const r = await run()
    if (!one || !r.saved || r.changed !== 1 || r.skipped.length > 0) return showCasesLine(o.view, verb, r)
    // One sprawa (D1123): the message names it, as the change of one block does (D975); a task that repeats, done, says the next one as its
    // box and button do (D465) – in the same message with „Cofnij” of both.
    const next = r.nextIds[0] ? rawRecord(paths.record('request', r.nextIds[0])) : null
    const text = next ? nextTaskText(next, logicalDayOf(Date.now())) : `${verb} „${shortTitle(caseTitle(one.record, rd), ONE_NAME_CHARS)}”`
    const undo = casesUndo(r.undo)
    // The phone: the line stands at the top of a long page, out of sight of the row – the message with „Cofnij” instead.
    if (compact || next) undoToast(text, () => undo().then((kept) => void (kept && toast(kept))), { redo: true })
    else showGroupLine(o.view, { text, undo, redo: true })
  }
  const noting = (ids: readonly string[], to: CaseList, run: () => Promise<GroupResult>): (() => Promise<GroupResult>) => {
    const items = itemsOf(ids).map((x) => ({ id: x.record.id, list: x.list }))
    return compact ? () => movedNoting(items, to, run) : run
  }
  /** Whether a date of „Wykonać” takes the sprawa to another list – then its row is mounted anew (D454). */
  const movesList = (x: CaseItem, doDate: string | null): boolean => {
    const raw = rawRecord(paths.record('request', x.record.id))
    const next = raw ? patchedRaw(raw, { doDate }, Date.now()) : null
    const r = next && 'raw' in next ? requestFrom(next.raw) : null
    return r != null && caseListOf(r, logicalDayOf(Date.now())) !== x.list
  }
  /** What the entries of the menu do for `ids`; one sprawa asked for the value it has already writes nothing and says nothing. */
  const actsFor = (ids: string[], forms?: RowForms): CasesMenuOn => {
    const items = itemsOf(ids)
    const one = items.length === 1 ? items[0]! : null
    return {
      list: (l) => {
        if (one?.list === l) return
        guarded(ids, () => void act(CASE_VERB.moved, noting(ids, l, () => moveCases(ids, l)), one))
      },
      priority: (v) => {
        const priority = priorityFrom(v)
        if (one && (one.record.priority ?? null) === priority) return
        void act(CASE_VERB.changed, () => priorityCases(ids, priority), one)
      },
      date: (field, preset) => {
        // The day of the pick, not of the menu's drawing (D455).
        const date = preset ? presetDate(preset, logicalDayOf(Date.now())) : null
        if (one && one.record[field] === date) return
        const run = () => void act(CASE_VERB.changed, () => dateCases(ids, field, date), one)
        if (one && field === 'doDate' && movesList(one, date)) guarded(ids, run)
        else run()
      },
      category: (c) => {
        if (one && (one.record.categoryId ?? DEFAULT_TASK_CATEGORY) === c) return
        void act(CASE_VERB.changed, () => categoryCases(ids, c), one)
      },
      estimate: (m) => {
        if (one && one.record.estimateMin === m) return
        void act(CASE_VERB.changed, () => estimateCases(ids, m), one)
      },
      done: () => guarded(ids, () => void act(CASE_VERB.done, noting(ids, 'done', () => doneCases(ids)), one)),
      restore: () => void act(CASE_VERB.restored, noting(ids, 'inbox', () => restoreCases(ids)), one),
      // One sprawa with a row: the form its „Zaplanuj…” button opens; else „Od której?”.
      plan: () => (forms ? forms.plan() : setPlanning(ids)),
      // One with a row: the removal of Del and of its „Usuń” (one at a time, its message); else the line.
      remove: () => (forms ? forms.remove() : void removeGroup(o.view, ids))
    }
  }
  const menuOf: CasesGroup['menuOf'] = (x, forms, prefix = 'case-menu') =>
    casesMenu([x], groups, actsFor([x.record.id], forms), {
      today: o.today,
      prefix,
      one: { ...(forms ? { dates: forms.dates, steps: forms.steps, repeat: forms.repeat } : {}), history: () => openHistoryOf(paths.record('request', x.record.id)) }
    })
  const menuItems = menu ? itemsOf(menu.ids) : []
  const single = menu?.ids.length === 1 ? menuItems[0] : undefined
  const overlay = (
    <>
      {menu && menuItems.length > 0 && (
        <ContextMenu
          title={single ? '' : casesMenuTitle(menu.ids.length)}
          {...(single ? { label: 'Sprawa' } : {})}
          at={menu.at}
          onClose={() => setMenu(null)}
          items={single ? menuOf(single, rows.current.get(single.record.id)?.current, 'cases-menu') : casesMenu(menuItems, groups, actsFor(menu.ids), { today: o.today })}
        />
      )}
      {planning && <PlanGroupDialog items={itemsOf(planning)} today={o.today} view={o.view} onClose={() => setPlanning(null)} />}
    </>
  )
  return { sel, selected, summary, removeTarget, rowProps, registerRow, menuOf, overlay }
}
