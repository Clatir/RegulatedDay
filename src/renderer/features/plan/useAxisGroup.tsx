/**
 * The selection of many blocks of an axis (D527, D528) – „Dziś” and a version of a template: the hook that `useSelection`'s keys (Ctrl+A, Shift+arrows,
 * Esc – only while the focus is on the axis, not in the panel beside it) and the pieces the screen draws – the ring of every selected tile (`marked`),
 * the line „Zaznaczone: 4 · 3 h 20 min · energia …” over the axis (`line`), the menu of the right button (`overlay`) and the target of Del for two or more.
 * A plain click is the screen's (it selects the one block and opens its panel, D462 – `selectOnly`); Ctrl and Shift only select (`onSelect` answers false).
 * A selection of one that a plain click made goes with the panel, as the open block always did: the screen's closing of the panel is `release` (a group of
 * two or more, made with Ctrl or Shift, stays).
 */
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import type { PlanBlock } from '@shared/model/plan'
import { useSelection, type SelectionApi } from '../../lib/useSelection'
import { removeTarget as removeOneTarget, type DeleteTarget } from '../../lib/deleteKey'
import type { GroupView } from '../../store/groupLine'
import { BlockGroupMenu } from './BlockGroupMenu'
import { blockNotSeries } from '@shared/engine/series'
import { blockSummary, byStart, onAxis, removeBlocksTarget, REPEAT_OUTSIDE_TEXT, type BlockMenuOn, type GroupWhere, type MenuBlock, type MenuCtx, type MenuJudge, type MenuState } from './groupMenu'
import { runBlockGroup } from './groupRun'
import type { TimelineItem } from './Timeline'
import type { SourceBlock } from '@shared/engine/costSource'
import type { PermanentJudged } from '@shared/engine/templatePermanent'
import { planSource } from './costSourceSave'
import { useCompact } from '../../components/compact'
import { holdSelect, PickBar, usePickMode } from '../../components/touchBars'

/** What the hook needs of a tile of the axis. */
export type AxisTile = Pick<TimelineItem, 'id' | 'startMin' | 'endMin' | 'cost' | 'movable' | 'dim' | 'title' | 'categoryId'>

export interface AxisGroupOptions {
  view: Extract<GroupView, 'today' | 'template'>
  /** The tiles that can be selected – every one the axis draws (the revealed block of a hidden calendar too), in any order: they are the order, the line and the menu. */
  tiles: readonly AxisTile[]
  /** The blocks of the day or of the version (their category, variant and routine go into the menu). */
  plan: readonly PlanBlock[]
  /** Every id the screen still has (a selected one that is not here drops out – removed on another computer). */
  present: readonly string[]
  /** Another value drops the selection (the day, the version of a template). */
  scope: string
  today: string
  /** The day of the blocks (the window „Przenieś na dzień…” starts from the next one). */
  moveFrom?: string
  /** The module of the energy is on (the line says it). */
  energy: boolean
  ctx: MenuCtx
  /** Where a block is in its day (default: still to come). */
  stateOf?: (id: string, tile: AxisTile) => MenuState
  /** Where the blocks are (the day, the template's version) – the change of the menu goes there. */
  where: GroupWhere
  /** The engine's judgement of the menu's entries on the view's model (T1720); none – `stateOf`. */
  judge?: MenuJudge
  /** „Zapisz jako szablon / rutynę…” in the menu (N15 – „Dziś”; not a template's version). */
  saveAs?: boolean
  /** D657: the blocks of the day's snapshot – how the day got each block (`made`, „Dziś”); left out – none known. */
  snapshot?: readonly PlanBlock[]
  /** D953 a: „Dodaj blok równolegle” in the menu of a block alone („Dziś”); left out – no such entry. Stable between renders (the menu's entries count once). */
  parallel?: BlockMenuOn['parallel']
  /** D1119: what a block of the plan may keep for good in its template („Dziś”); left out – no such entries. Stable between renders. */
  permanent?: (b: PlanBlock, state: MenuState) => PermanentJudged
}

export interface AxisGroup {
  sel: SelectionApi
  /** The text over the axis for two or more selected; null otherwise. */
  summary: string | null
  /** The line over the axis (`summary` in its element, `axis-selection`); null – nothing to say. */
  line: ReactNode
  /** For the Timeline's `marked`. */
  marked: (id: string) => boolean
  /** A click: with Ctrl or Shift it only selects (false); a plain click – true: the screen opens the block (and `selectOnly`s it). */
  onSelect: (id: string, mods: { ctrl: boolean; shift: boolean }) => boolean
  /** The block now the only one selected (the screen opened it). */
  selectOnly: (id: string) => void
  /** The panel closed, a new block started, the block removed: a selection of one goes (it was the open block's), a group stays. */
  release: () => void
  onContext: (id: string, at: { x: number; y: number }) => void
  /** What Del removes when two or more are selected: „Usunąć 4 bloki?”; null – the screen's own. */
  removeTarget: DeleteTarget | null
  /**
   * What Del removes when one block of the plan is selected (D1079): at once with „Cofnij”, the very removal of „Usuń” of the menu (a block of a series
   * asks „Usunąć „…”?” first – this path has no scope question, as „Tydzień”, T6193). The screen's open block answers first (its panel's „Usuń”); this one is
   * for a block selected with Ctrl or Shift, no panel holding it (ZG8). Null – not one selected, or one the plan does not have.
   */
  onlyTarget: DeleteTarget | null
  /** The menu and its windows – rendered once by the screen. */
  overlay: ReactNode
  /** The phone's pick mode („Zaznacz”, TEL6) is on: a tap selects – the screen's own taps of the axis wait (D952's „+ Blok”). */
  picking: boolean
}

export function useAxisGroup(o: AxisGroupOptions): AxisGroup {
  const order = useMemo(() => byStart(o.tiles).map((t) => t.id), [o.tiles])
  const sel = useSelection({ order, present: o.present, scope: o.scope, when: onAxis })
  const tiles = useMemo(() => new Map(o.tiles.map((t) => [t.id, t])), [o.tiles])
  const chosen = useMemo(() => sel.selected.flatMap((id) => (tiles.has(id) ? [tiles.get(id)!] : [])), [sel.selected, tiles])
  const summary = useMemo(() => blockSummary(chosen, o.energy), [chosen, o.energy])
  const [menu, setMenu] = useState<{ ids: readonly string[]; at: { x: number; y: number } } | null>(null)
  // The phone (TEL6): „Zaznacz” of the menu – a tap then adds or takes off a block (the phone's Ctrl+click), the bar at the bottom says the selection.
  const compact = useCompact()
  const pick = usePickMode(o.scope, sel.clear)
  const removeTarget = sel.count >= 2 ? removeBlocksTarget(sel.count, () => runBlockGroup(o.view, [...sel.selected], { kind: 'remove' }, o.where)) : null
  const only = sel.count === 1 ? sel.selected[0] : undefined
  const onlyBlock = only !== undefined ? o.plan.find((b) => b.id === only) : undefined
  const onlyTile = only !== undefined ? tiles.get(only) : undefined
  const onlyTarget =
    only !== undefined && onlyBlock && onlyTile ? removeOneTarget(onlyTile.title, () => runBlockGroup(o.view, [only], { kind: 'remove' }, o.where), onlyBlock.origin !== 'series') : null
  // Stable while the screen's inputs are (the menu counts its entries again only when they change).
  const ctx: MenuCtx = useMemo(() => (o.judge ? { ...o.ctx, judge: o.judge } : o.ctx), [o.ctx, o.judge])
  const count = useRef(0)
  count.current = sel.count
  /**
   * The selected blocks as the menu knows them: what the plan says (category, variant, routine), what the tile says (cost, hour), where they are in the day.
   * A tile the plan does not have – a block begun outside it („Pracuję”, a break from the bar – N17.9) – by its tile: its category, no variant nor routine.
   */
  const { plan, stateOf, permanent } = o
  const blocksOf = useCallback(
    (ids: readonly string[]): MenuBlock[] =>
      ids.flatMap((id) => {
        const b = plan.find((x) => x.id === id)
        const t = tiles.get(id)
        if (!t) return []
        const state = stateOf?.(id, t) ?? 'open'
        const costs = t.cost?.costs ?? null
        if (!b) return [{ id, categoryId: t.categoryId, variantId: null, routine: null, autoStart: null, costs, state, movable: t.movable === true, notSeries: REPEAT_OUTSIDE_TEXT }]
        const notSeries = blockNotSeries(b)?.message
        return [{ id, categoryId: b.categoryId, variantId: b.variantId ?? null, routine: b.routine ?? null, autoStart: b.autoStart ?? null, costs, state, movable: t.movable === true, ...(notSeries ? { notSeries } : {}), ...(permanent ? { permanent: permanent(b, state) } : {}) }]
      }),
    [plan, tiles, stateOf, permanent]
  )
  // D657: „Zapisz koszty na stałe w źródłach” – „Dziś” only (a template's version is the source itself): the block of the plan (none – begun outside it), its
  // tile's cost, its day.
  const day = 'date' in o.where ? o.where.date : null
  const { snapshot } = o
  const sources = useCallback(
    (ids: readonly string[]): SourceBlock[] =>
      day == null
        ? []
        : ids.flatMap((id) => {
            const t = tiles.get(id)
            const b = plan.find((x) => x.id === id)
            return t ? [{ key: id, date: day, block: b ? planSource(b, snapshot?.find((x) => x.id === id)) : null, cost: t.cost, state: stateOf?.(id, t) ?? 'open' }] : []
          }),
    [plan, tiles, stateOf, day, snapshot]
  )
  return {
    sel,
    summary,
    line:
      summary == null || pick.picking ? null : (
        <div className="text-[12px] text-muted" data-testid="axis-selection">
          {summary}
        </div>
      ),
    marked: sel.isSelected,
    onSelect: (id, mods) => {
      if (pick.picking) {
        sel.onItemClick(id, { ctrlKey: true, shiftKey: false })
        return false
      }
      if (!mods.ctrl && !mods.shift) return true
      sel.onItemClick(id, { ctrlKey: mods.ctrl, shiftKey: mods.shift })
      return false
    },
    selectOnly: (id) => void sel.onItemClick(id, { ctrlKey: false, shiftKey: false }),
    release: () => {
      if (count.current === 1) sel.clear()
    },
    // D870: a hold in the pick mode adds the block – the menu is for the whole selection.
    onContext: (id, at) => setMenu({ ids: [...holdSelect(sel, id, pick.picking)], at }),
    removeTarget,
    onlyTarget,
    picking: pick.picking,
    overlay: (
      <>
        <BlockGroupMenu view={o.view} menu={menu} onClose={() => setMenu(null)} blocksOf={blocksOf} ctx={ctx} today={o.today} moveFrom={o.moveFrom} where={o.where} saveAs={o.saveAs === true} {...(o.view === 'today' ? { sources } : {})} {...(compact && !pick.picking ? { onPickMode: pick.start } : {})} {...(o.parallel ? { parallel: o.parallel } : {})} />
        {pick.picking && (
          <PickBar
            count={sel.count}
            summary={summary}
            onActions={() => setMenu({ ids: [...sel.selected], at: { x: 0, y: 0 } })}
            onDone={() => {
              pick.stop()
              sel.clear()
            }}
          />
        )}
      </>
    )
  }
}
