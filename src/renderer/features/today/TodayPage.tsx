/**
 * Dziś (and any day the calendar opens): the plan as an axis of time (D293) with the editing panel on the right, the
 * morning plan (questions about symptoms, the plan's questions, requests from the queue, the boundary and its
 * exception), getting up later, the change of the day's type, the exchange for a work block added after the approval,
 * moving and copying.
 */
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { dayTitleShorter, durationLabel, logicalClock, plDate, plural } from '@shared/format'
import { clipText } from '@shared/engine/blockPaste'
import { focusIn, useBlockClipboard } from '../../lib/useBlockClipboard'
import { clipCopiedText, COPY_BEFORE_NOW_TEXT, pasteBlocks } from '../plan/blockPaste'
import { proposeExchange, type ExchangeProposal } from '@shared/engine/exchange'
import { addedPast, isPastAdd, pastEdges } from '@shared/engine/pastFix'
import { freedByEdit } from '@shared/engine/gaps'
import { detectLateWake, lateWakeSeenId } from '@shared/engine/lateWake'
import { leavesByCancel, newUserBlock } from '@shared/engine/planEdit'
import { isRegenAfterIn } from '@shared/engine/blocks'
import { seriesBlockId } from '@shared/engine/series'
import type { EditEntry, RawRecord, SeriesScope } from '@shared/api'
import { ownerToAdd, type BlockPlace } from '@shared/model/attachment'
import { categoryName } from '@shared/model/rd'
import { seriesOfBlock } from '@shared/model/series'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { dayPlan } from '@shared/engine/createDay'
import { besideOpen, NOT_BESIDE, parallelFullText } from '@shared/engine/parallel'
import type { StepOp } from '@shared/model/steps'
import { DAY_TYPE_NAMES, RANGES } from '@shared/model/settings'
import { logicalDayOf, logicalMinuteOf, ownLogicalMinuteOf, skippedHourOf } from '@shared/time/day'
import { addDays, weekday } from '@shared/time/zone'
import { TimeField } from '../../components/fields'
import { useNarrowWindow } from '../../components/narrow'
import { EmptyState, SIDE_PANEL_WIDTH, cx } from '../../components/ui'
import { useSheetDrag } from '../../components/sheet'
import { useDialogFocus } from '../../lib/useDialogFocus'
import { CompactContext } from '../../components/compact'
import { commitActiveField } from '../../lib/commit'
import { closingCommit } from '../../lib/closing'
import { BARE_DIALOG, useOutsidePointer } from '../../lib/outside'
import { useNow } from '../../lib/clock'
import { useNewShortcut } from '../../lib/escape'
import { usePeriodKeys } from '../../lib/periodKeys'
import { dayFilesNow, isSaved, saveAnswer, useData, type SaveAnswer, type SendState } from '../../store/data'
import { dayTypeNow, dayUsable, useDay, type DayModel } from '../../store/day'
import { clearDaySelection, publishDaySelection } from '../../store/daySelection'
import { useDense } from '../../store/density'
import { dropSavedDraft, navigate, onLeaveBlockDraft, openDay, patchBlockDraft, setBlockDraft, takePick, toast, useUi } from '../../store/ui'
import { useMachine, useTheme } from '../../store/machine'
import { attachTransfer } from '../attachments/attachDrop'
import { dayPlace as placeOfDay, withAttachCounts } from '../attachments/attachView'
import { BlockEditor } from '../plan/BlockEditor'
import { BlockSeries, RepeatNote, blockMayRepeat, repeatNote } from '../series/BlockSeries'
import { askScope } from '../series/scopeAsk'
import { PanelScopeLine, usePanelScope } from '../series/panelScope'
import { removeTarget, useDeleteResolver, useDeleteSelected, type DeleteTarget } from '../../lib/deleteKey'
import { StepsEditor } from '../steps/StepsEditor'
import { saveBlockSteps, stepsAskScope } from '../steps/blockSteps'
import { finishBySteps } from '../steps/stepsFinish'
import { RoutineVersionPick, routineVersionShown } from '../steps/RoutineVersionPick'
import { pickRoutineVersion, tickBlockStep } from '../../store/steps'
import { featureOn } from '@shared/model/features'
import { routineStepsOf, stepsBesideRoutine } from '@shared/model/routineSteps'
import { removeSeries } from '../series/seriesActions'
import { seriesFirst } from '../series/seriesScope'
import { occurrenceRuleText } from '../series/seriesForm'
import { saveTileCosts, saveTileNoEnergy } from '../plan/costSave'
import { ConfirmPast, pastOffered } from './ConfirmPast'
import { BlockNowActions, blockNowOf, finishBlock, frontBlock, startBlockNow } from './blockNow'
import { BlockFelt } from './blockFelt'
import { planSource, tileSource } from '../plan/costSourceSave'
import { blockLengthSource } from '../plan/lengthSourceSave'
import { LengthRestoreButton, LengthSourceButton } from '../plan/CostSourceButton'
import { afterPanelSave, notePanelSave, restoreTemplateLength, saveTemplateDuration, templateLengthBack, templateLengthOf, type PanelSave } from '../plan/templateCost'
import { permanentOfDay, permanentOffers } from '../plan/permanent'
import type { PermanentKind } from '@shared/engine/templatePermanent'
import { PermanentButton, PermanentNote } from '../plan/PermanentButtons'
import { blockScale } from '../plan/blockScale'
import { sourceDiff, sourceDiffText, templateIndexOn } from '@shared/engine/costSource'
import { blockName, type Names } from '../plan/blockView'
import { dayAxis } from '../plan/dayItems'
import { blockMainAction, menuCtxOf, onAxis, PARALLEL_OFF_TEXT, RESUME_LABEL, TOMORROW_LABEL, type MenuState } from '../plan/groupMenu'
import { useAxisGroup, type AxisTile } from '../plan/useAxisGroup'
import { renameInfo, useTileRename } from '../plan/tileRename'
import { judgeBlocks } from '../plan/groupRun'
import { newBlockStart, rememberNewBlockCategory } from '../plan/lastCategory'
import { edgeSummary, resizeAnswer, resizeAsked, resizeToSend } from '../plan/edgeEdit'
import { resizePreview, runningEdges, type ResizePreview } from '@shared/engine/resize'
import { addedChange, asItRan, PastButtons, PastFields, usePastEdit } from '../plan/pastEdit'
import { addPast, pastAddsSeen, pastToast, removePastAdds, wasPastAdd } from '../../store/past'
import { Timeline, type BlockSpan, type DragEdge, type EdgeLimits, type TimelineTrial, type TrialDrag } from '../plan/Timeline'
import { changeTrial, type Trial } from '../plan/trialEnergy'
import { aheadTrial, costTrial, resizeTrial } from '@shared/engine/trialEnergy'
import { useAxisOpening, type PlacedDay } from './axisOpening'
import { EnergyLegendHelp, EnergyLegendRow, useEnergyLegend, useLaneDims } from '../plan/EnergyLanes'
import { hasEnergy } from '../plan/energyDraw'
import { dayCourse } from '@shared/engine/dayCourse'
import { setAxisCursor } from './axisCursor'
import { AxisCursorLine, EnergyBands } from './EnergyBands'
import { HeldPoolsRow } from './HeldPoolsRow'
import { NowStrip, nowStripOf } from './NowStrip'
import { DAY_TYPE_COLORS } from '../calendar/dayTypes'
import { blockFill, categoryStrong } from '@shared/theme'
import { begunIds } from '@shared/engine/facts'
import { clickResize, movedText, moveBegunBlock, newBlocksToast, skipSelfStart, patchDayBlock, patchedBlock, pushDayBlocks, putChange, removalWord, removeDayBlock, saveDay, saveParallel, saveSwap, setDayWake, resizedText, showMoveLine, tellFreed, undoEditToast, type MoveLies } from './dayActions'
import { copyPreview } from '../plan/blockCopy'
import { copyDayBlock } from '../week/weekMove'
import { addChange, daySwap, daySwapTrial, dragChange, moveOverlap, moveSpread, panelChange, parallelChange, parallelHint, planAfter, pushedSpans, pushedStarts, type DayChange, type DaySwap } from './dayPush'
import { fixedOverlapText, overlapWords, SPREAD_LABEL } from '@shared/engine/rigid'
import { aheadDropOk, unanchored, withoutRun } from '@shared/engine/moveAhead'
import { BEFORE_NOW_TEXT } from '../week/weekViews'
import { daySpread, spreadDays } from './groupActions'
import { estimateOf, type CaseItem } from '@shared/engine/cases'
import { CasesPanel } from '../cases/CasesPanel'
import { carriedBy, planGroupDrop } from '../cases/groupActions'
import { groupBlockMinutes } from '@shared/engine/casesGroup'
import { GroupLine } from '../../components/GroupLine'
import { RigidLines } from './RigidLines'
import { caseTitle } from '../cases/casesLogic'
import { caseFreeStart } from '../cases/gapSlots'
import { forecastEndOf, panelPlace } from './axisPlace'
import { axisEndOf, besideDraft, groupBase, hourTarget } from './besideDraft'
import { besideSpecOf } from '../cases/besidePlan'
import { planOnAxis } from '../cases/planOnAxis'
import { useCaseDrag } from '../cases/useCaseDrag'
import type { GrabEvent } from '../cases/usePointerDrag'
import { parkedItems } from '@shared/engine/parked'
import { ParkedList, parkedName } from './ParkedList'
import { dropParked } from './parkedActions'
import { draftTile, freshPlace, lengthByChoiceOf } from './blockDraft'
import { useBusy, useHeldBusy } from '../../lib/busy'
import { escapeDraft, firstSave, useFirstSaveRunning } from './draftSave'
import { DayMenu } from './DayMenu'
import { menuBind } from '../../components/ContextMenu'
import { useDayMenu } from '../calendar/useDayMenu'
import { BlockPanelFrame, DayRail, POOLS_GUTTER, PoolsGutter, PoolsPanel, SideFrame } from './DayPanels'
import { useDayPanels } from '../../store/dayPanels'
import { DayNumbers, DaySummary } from './DayNumbers'
import { BlockDayNotes } from './DayNotes'
import { DayWarnings, dayWarningTexts } from './DayWarnings'
import { CheapestSwapLine } from './CheapestSwap'
import { RegenHereHint, RegenHereLine } from './RegenHere'
import { useReserveKey } from './useProposal'
import { ExchangeDialog } from './ExchangeDialog'
import { LateWakeCard } from './LateWakeCard'
import { MorningPlan } from './MorningPlan'
import { moveBlockTo, MoveDialog, tomorrowFor } from './MoveDialogs'
import { RoutineCards } from './RoutineCard'
import { TypeChangeDialog } from './TypeChangeDialog'
import { useWokeNow, WokeNowButton } from './WokeNow'
import { ritualDue } from '@shared/engine/ritual'
import { GameLine } from '../game/GameLine'
import { PeersFreshness } from '../settings/ComputersSection'
import { RitualPanel } from '../ritual/RitualPanel'
import { AllDayBar } from '../allday/AllDayBar'
import { askAllDay } from '../../store/allDayAsk'
import { AllDayLines } from '../allday/AllDayLines'
import { pushedText } from '@shared/engine/pushApart'
import { hiddenBlocksAmong, useVisibleBlocks } from '../calendars/calendarFilter'
import { CalendarChips } from '../calendars/CalendarChips'
import { axisWithRevealed, useVisibleAllDayIn } from '../calendars/visibleViews'
import { dragPreview } from '@shared/engine/groupDrag'
import { restDragPreview, restGrabs } from '@shared/engine/dragRest'
import { dragDayGroup } from '../plan/groupDrag'
import { dropRest, restAlsoOf } from '../plan/restDrag'
import { PHONE_ROW_BUTTON, PhoneDayRow } from './PhoneDayRow'

const WEEKDAY_NAMES = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela']
/** What belongs to the new block on the screen: a press there is no click elsewhere (D461) – its panel and its tile on the axis. */
const DRAFT_OWN = '[data-testid="block-editor"], [data-draft-tile], [data-phone-sheet]'
/** The test ids of the day's menu: what was in the „⋯” keeps its own (`day-copy`, …); `day-type` and `day-wake` are the controls of the day's bar. */
const dayEntryId = (key: string): string => (['copy', 'save-template', 'save-routine', 'add-type'].includes(key) ? `day-${key}` : `day-menu-${key}`)

export function TodayPage() {
  const view = useData((s) => s.view)
  const chosen = useUi((s) => s.day)
  const today = view?.today ?? ''
  const date = chosen ?? today
  const model = useDay(date)
  // The day the axis was put for: DayView is mounted anew with each day (the page says „Liczę dzień…” between), this stays.
  const placed: PlacedDay = useRef(undefined)
  if (!view || view.status !== 'open') return <EmptyState why="Folder danych nie jest jeszcze otwarty." />
  if (!model) return <div className="p-6 text-muted">Liczę dzień…</div>
  return <DayView model={model} today={today} placed={placed} />
}

function DayView({ model, today, placed }: { model: DayModel; today: string; placed: PlacedDay }) {
  // The phone (TEL3): no room beside the axis – the block's panel over it, the day's side panel not shown (its place – TEL4).
  const compact = useContext(CompactContext)
  // D1010 (UX-PC-16): in a window narrower than ~1000 px the block's panel is an overlay over the right part of the axis (the axis keeps its whole width beneath).
  const narrowWindow = useNarrowWindow()
  // D898: the phone's „Gęsta” – the rows over the axis tighter (the type, the wake, the notes and „+ Blok” in one row, the budget with „Potwierdź” in the next), the strip of the pools 34 px.
  const dense = useDense()
  const lanesWidth = useLaneDims().width
  const { rd, routines, requests, series } = useData()
  const routinesOn = featureOn(rd, 'routines')
  const view = useData((s) => s.view)!
  const brightness = useMachine((s) => s.prefs.brightness)
  const theme = useTheme()
  const now = useNow(30_000)
  const date = model.date
  const isToday = date === today
  const names: Names = useMemo(() => ({ rd, settings: model.state.settings, routines, requests }), [rd, model.state.settings, routines, requests])
  // N3 by N20 (T2961, T2964): the day's key of the proposals once per count – the side panel and the hints of the axis share it.
  const dayKey = useReserveKey(model, date < today)
  const axis = useMemo(() => dayAxis(model, names, isToday ? now : null, today), [model, names, isToday, now, today])
  // D1031 (T5690): the course of the day the bands B+ read – the very track of the axis (null: the energy off, a day gone by without a check-in).
  const course = useMemo(() => dayCourse({ day: model, track: axis.energy, now: isToday ? now : null, today }), [model, axis, isToday, now, today])
  // D1032: the lanes of 1.24 beside the axis only with „Pasy energii przy osi” on (off by default) – their legend goes with them.
  const lanesOn = useMachine((s) => s.prefs.energyLanes)
  const lanesShown = lanesOn && hasEnergy(axis.energy)
  // D655: the blocks „Potwierdź minione wg planu” offers – the button stands at the line „teraz” only with some (one rule with its list).
  const confirmable = useMemo(() => pastOffered(model, today), [model, today])
  // D666, D669, D670: the block running in front („Skończyłem: <nazwa>”) and today's blocks gone by not begun („Odbył się wg planu”) – the block's
  // panel and the menu of its tile.
  const blockNow = useMemo(() => blockNowOf(model, today), [model, today])
  const phoneRuns = useMemo(
    () => ({ running: (id: string) => id === blockNow.front || blockNow.behind.has(id), toFront: (id: string) => blockNow.toFront.has(id), onFront: (id: string) => void frontBlock(id) }),
    [blockNow]
  )
  // D410: the attachments of the day's blocks – the 📎 on a tile, a drop of files on it, the panel's section.
  const attachments = useData((s) => s.attachments)
  const templates = useData((s) => s.templates)
  // SE5: the type of now (a change of type this very minute too – the engine counts the type of the minute, a change from the next one), as the type button shows it.
  const typeNow = dayTypeNow(model)
  const dayPlace = useMemo<BlockPlace>(() => placeOfDay(date, model.snapshot.templateId, templates, typeNow), [date, model.snapshot.templateId, templates, typeNow])
  const items = useMemo(() => {
    const byId = new Map(model.ctx.plan.map((b) => [b.id, b]))
    return withAttachCounts(axis.items, (id) => byId.get(id) ?? null, dayPlace, attachments)
  }, [axis, model, dayPlace, attachments])
  // D419, D425: the axis draws the blocks of the checked calendars only (and the strip its events); the curve of energy, the
  // boundary, the push of blocks (counted from the day) and the numbers of the day stay whole. „ukryte: N” counts both.
  const seen = useVisibleBlocks(items)
  const { hiddenInRange: hiddenEvents } = useVisibleAllDayIn(date, date)
  const [selected, setSelectedState] = useState<string | null>(null)
  // The selection as last set (not as last drawn): the end of a first save that ran on selects its block only if nothing else was
  // selected meanwhile (T1079).
  const selectedNow = useRef<string | null>(null)
  /**
   * D662 (T3098, przegląd 3): the block made from a range dragged (also „Więcej” of „Tydzień”) whose first save has run – its length stays yours until the
   * panel leaves it (another block, „Zamknij”, a new draft, another day).
   */
  const rangedId = useRef<string | null>(null)
  const setSelected = (id: string | null) => {
    selectedNow.current = id
    if (id !== rangedId.current) rangedId.current = null
    setSelectedState(id)
    // D527: the block opened is the one selected (a plain click, a new block, Ctrl K); the panel closed (a new draft, a removal) takes a selection of one
    // with it, as the open block always was – a group of two or more stays.
    if (id != null) group.selectOnly(id)
    else group.release()
  }
  const plan = model.ctx.plan
  /** D649: the panel's last change of its block on its way – the length's button writes after it. */
  const panelSave = useRef<PanelSave | null>(null)
  /** The panel's change as it is now – what „Przywróć długość” and its „Cofnij” write with (a render later, D656). */
  const changeNow = useRef<(b: PlanBlock, patch: Partial<PlanBlock>, isDraft: boolean) => Promise<SaveAnswer>>(() => Promise.resolve(false))
  /**
   * D649 (T3026): the button of the panel's length – a block of a template whose length on this day is not the template's then; D656 (T3086): „Przywróć
   * długość z szablonu” – the template's length of this day into the day (the panel's own save, as the field), with „Cofnij” while the length stays so.
   */
  const lengthSourceOf = (b: PlanBlock) => {
    const t = templateLengthOf(templates, b, date, model.snapshot.blocks.find((x) => x.id === b.id))
    const back = templateLengthBack(templates, b, date)
    // D662, D663 (T3097): a source other than a template – a routine (its steps of the day's version), a variant, the subcategory (their default length).
    const version = routineStepsOf(b, routines, model.dayFile?.routineSteps)?.version ?? 'normal'
    const other = t || back ? null : blockLengthSource(b, date, today, { templates, routines, categories: model.state.settings.categories, rd, version })
    if (!t && !back && !other) return undefined
    // The field the click leaves saves first; the length is read in the turn of the template's save (D649 przegląd 1).
    const save = async () => {
      commitActiveField()
      return t ? afterPanelSave(panelSave, b.id, () => saveTemplateDuration(t, { today })) : false
    }
    // The field the click leaves saves first; the length before is the day's after it (read in `restoreTemplateLength`, przegląd 1).
    const restore = async () => {
      if (!back) return
      commitActiveField()
      return restoreTemplateLength({ date, blockId: b.id, back, panel: panelSave, change: (x, patch) => changeNow.current(x, patch, false) })
    }
    return (
      <>
        {t && <LengthSourceButton name={t.name} save={save} />}
        {back && <LengthRestoreButton name={back.name} minutes={back.durationMin} save={restore} />}
        {other && (
          <LengthSourceButton
            kind={other.kind}
            name={other.name}
            save={async () => {
              commitActiveField()
              return afterPanelSave(panelSave, b.id, other.save)
            }}
          />
        )}
      </>
    )
  }
  // D461: the new block not saved yet lives in the window's state (it stays when the exchange for it is not answered, A6-17); one
  // whose block the plan already has is saved – the day shows it as the block it is.
  const stored = useUi((s) => s.blockDraft)
  // T6905: the plan may be read before the first save is answered – until then it is the draft still, with its panel: only that save's end selects the block, and
  // a panel gone in between took the name just being typed with it. Only a save begun in this panel (`savedHere`): back on the day while one begun as you left
  // still runs – its tile, no panel.
  const storedIn = stored?.date === date && plan.some((b) => b.id === stored.block.id)
  const storedSaving = useFirstSaveRunning(stored?.block.id ?? null)
  const savedHere = useRef<string | null>(null)
  const draft = stored?.date === date && (!storedIn || (storedSaving && savedHere.current === stored.block.id)) ? stored.block : null
  const setDraft = (b: PlanBlock | null, intended = false, ranged = false, plus = false) => setBlockDraft(date, b, intended, ranged, plus)
  useEffect(() => {
    if (!stored || !storedIn || draft) return
    // D662 (przegląd 3): saved, a draft made from a range keeps its length yours (`rangedId`).
    if (stored.ranged) rangedId.current = stored.block.id
    dropSavedDraft(date, stored.block.id)
  }, [stored, storedIn, storedSaving, date])
  const [exchange, setExchange] = useState<{ block: PlanBlock; proposal: ExchangeProposal } | null>(null)
  // „Dodaj” of the phone's draft saving (T4642).
  const [adding, runAdd] = useBusy()
  // The exchange asked for a block of another day is no longer asked.
  useEffect(() => setExchange(null), [date])
  const [dialog, setDialog] = useState<null | 'type' | { move: PlanBlock }>(null)
  // D1118: the one menu of a day – the „⋯” and the right button on the day's bar, with its windows.
  const ofDay = useDayMenu('today', { testId: 'day-context', entryId: dayEntryId })
  // D365: the bottom edge of a running block dropped past the boundary – its cost waits for „Potwierdź” or „Anuluj” for 10 s,
  // nothing is written meanwhile; the confirmation is the same click again (`confirm`) to the same instant.
  const [pending, setPending] = useState<{ id: string; to: number; endMin: number; text: string; seq: number } | null>(null)
  const drops = useRef(0)
  useEffect(() => {
    if (!pending) return
    const t = setTimeout(() => setPending(null), 10_000)
    return () => clearTimeout(t)
  }, [pending])
  useEffect(() => setPending(null), [date])
  // The block stopped running meanwhile (ended, parked): no edge, nothing to confirm.
  const pendingEdge = pending ? axis.items.find((i) => i.id === pending.id)?.resize : undefined
  useEffect(() => {
    if (pending && pendingEdge !== 'end') setPending(null)
  }, [pending, pendingEdge])
  // The preview of the edge being dragged is counted when its end on the grid changes (the day counted again once).
  const previewed = useRef<{ model: DayModel; key: string; value: ResizePreview | null } | null>(null)
  const previewOf = (id: string, endMin: number): ResizePreview | null => {
    const key = `${id}:${endMin}`
    if (previewed.current?.model !== model || previewed.current.key !== key) previewed.current = { model, key, value: resizePreview(model.ctx, model.state, id, endMin, Date.now()) }
    return previewed.current.value
  }
  const resizeNote = (id: string, span: BlockSpan, edge: DragEdge, shown: BlockSpan): string | null => {
    const item = axis.items.find((i) => i.id === id)
    const b = plan.find((x) => x.id === id)
    if (item?.movable && b) return edgeSummary(b, span, edge, shown)
    const p = previewOf(id, span.endMin)
    if (!p) return null
    const what = p.refused ?? p.costText ?? (p.minutes > 0 ? `Przedłuż +${p.minutes}` : p.minutes < 0 ? `krócej o ${-p.minutes} min` : null)
    return [durationLabel(span.endMin - span.startMin), what, ...p.warnings].filter(Boolean).join(' · ')
  }
  // What bounds a running block's bottom edge, taken when it is grabbed (the engine's `runningEdges`, the same bounds the
  // preview keeps, so the hint is what is written).
  const edgeLimits = (id: string): EdgeLimits | null => {
    const e = runningEdges(model.state, Date.now()).get(id)
    return e ? { minEndMin: e.earliestEnd, maxEndMin: e.latestEnd } : null
  }
  /**
   * A running block's edge dropped (D365), `p` counted at the drop (now, not when the pointer moved): the main process
   * decides (it may see more than the window: an end after the closing, a change from the other computer) – up to the
   * boundary it writes at once, past it the cost waits for „Potwierdź”; what the window's count says (`refused`) only words
   * the hint.
   */
  const dropRunning = async (id: string, p: ResizePreview, to: number) => {
    const a = resizeAnswer(await clickResize(id, date, to, false), p.minutes)
    if (a.kind === 'confirm') setPending({ id, to, endMin: p.end, text: a.text, seq: ++drops.current })
    else {
      setPending(null)
      if (a.kind === 'refused') toast(a.why, 'error', 6000)
    }
  }
  const confirmResize = async () => {
    if (!pending) return
    const p = pending
    setPending(null)
    const r = await clickResize(p.id, date, p.to, true)
    if (!r.ok) toast(r.why ?? 'Nie przedłużono bloku.', 'error', 6000)
  }
  useEffect(() => {
    setSelected(null)
    savedHere.current = null
  }, [date])
  // Ctrl+N: a new block in the nearest free place (spec „Tworzenie”) – today from the next quarter, another day an hour
  // after the wake (A6-24); at night it ends at 04:00 at the latest (D1086), never starting before now (D1087). D662 (T3099): a free place as long as the new block will be.
  // D1077: of the subcategory used last (`newBlockStart`), as the window of „Tydzień”.
  const newHere = () => create((categoryId) => freshPlace(model.state, { isToday, nowMin: ownLogicalMinuteOf(date, Date.now()), wakeMin: model.ctx.wakeMin }, model.state.settings.categories, categoryId).startMin, undefined, true, true)
  useNewShortcut(newHere)
  // PgUp / PgDn / Home (D6, P8): the day before, the day after, today – as the arrows and „Dziś” of the heading.
  usePeriodKeys({ prev: () => openDay(addDays(date, -1)), next: () => openDay(addDays(date, 1)), today: () => (isToday ? undefined : openDay(null)) })
  const from = useUi((s) => s.from)
  // D384: a sprawa of the panel beside the axis put on it – dropped at a minute, or in the nearest free place from now. A day
  // gone is history: no panel there (as no pushing, D367).
  const casesOn = date >= today
  // D513: Ctrl held at the drop – a copy of the sprawa is planned there, the original stays on its list.
  const planCaseOne = (id: string, minute: number, copy = false) => {
    const r = requests.find((x) => x.id === id)
    if (r) void planOnAxis(model, today, r, caseTitle(r, rd), minute, undefined, copy)
  }
  // The selection of the panel „Sprawy” (it tells at every change) – what a drag of one of its sprawy carries.
  const panelSelected = useRef<readonly CaseItem[]>([])
  // D530: a sprawa of a selection of the panel dragged carries all of it – one after another from the minute of the drop.
  const planCaseAt = (id: string, minute: number, copy = false) => {
    const group = carriedBy(panelSelected.current, id)
    if (group) void planGroupDrop(model, today, group, minute, copy)
    else planCaseOne(id, minute, copy)
  }
  // T3079: the nearest free place on the day without the sprawa's own block of before (as „Zaplanuj…” proposes it).
  const planCaseNext = (x: CaseItem) => {
    const start = caseFreeStart(model, today, [x.record], { isToday, nowMin: ownLogicalMinuteOf(date, Date.now()), wakeMin: model.ctx.wakeMin }, x.estimateMin)
    // No place counted (T3079): nothing is put on the axis.
    if (start != null) planCaseOne(x.record.id, start)
  }
  const { drag: caseDrag, grab: grabCase, started: caseDragStarted } = useCaseDrag(planCaseAt)
  const draggedCase = caseDrag?.target != null ? requests.find((x) => x.id === caseDrag.id) : undefined
  const draggedGroup = caseDrag ? carriedBy(panelSelected.current, caseDrag.id) : null
  const caseGhost: BlockSpan | null = draggedCase && caseDrag?.target != null ? { startMin: caseDrag.target, endMin: caseDrag.target + (draggedGroup ? groupBlockMinutes(draggedGroup.map((x) => x.record)) : estimateOf(draggedCase)) } : null
  // D1040: a block of the list „Zaparkowane” dragged onto the axis (the computer, today and the days to come) – back at the minute of the drop; the ghost as
  // long as what waits of it.
  const parkedNow = parkedItems(model.ctx, model.state)
  const dropParkedAt = (id: string, minute: number) => {
    const it = parkedNow.find((x) => x.id === id)
    if (it) void dropParked(model, it, minute, parkedName(it, model.ctx.plan, date, names))
  }
  const { drag: parkedDrag, grab: grabParked, started: parkedDragStarted } = useCaseDrag(dropParkedAt)
  const draggedParked = parkedDrag?.target != null ? parkedNow.find((x) => x.id === parkedDrag.id) : undefined
  const ghost: BlockSpan | null = caseGhost ?? (draggedParked && parkedDrag?.target != null ? { startMin: parkedDrag.target, endMin: parkedDrag.target + draggedParked.restMin } : null)

  const raw = model.data.dayFile
  // What the search (Ctrl K) left here: the command „Nowy blok” (as Ctrl+N), or a block of this day – selected as a click on
  // it does, the panel of the block opens (a day gone by too). One that is no longer on the day says so.
  const pick = useUi((s) => s.pick)
  useEffect(() => {
    // The search's command is today's; one with a day (the empty day of „Agenda”) is that day's.
    if (pick?.kind === 'command' && pick.id === 'newBlock' && (pick.date ? pick.date === date : isToday)) {
      takePick((p) => p.kind === 'command' && p.id === 'newBlock')
      newHere()
    } else if (pick?.kind === 'block' && pick.date === date) {
      takePick((p) => p.kind === 'block')
      if (plan.some((b) => b.id === pick.id)) {
        // A new block not saved yet is saved first (D461: the panel goes to another block).
        const id = pick.id
        void leaveDraft().then((left) => {
          if (!left) return
          setDraft(null)
          setSelected(id)
        })
      } else toast('Tego bloku nie ma już na tym dniu.')
    }
  }, [pick, date, plan])
  const block = draft ?? plan.find((b) => b.id === selected) ?? null
  // D473: a block of a routine without steps of its own shows the routine's in „Kroki” (a new block's draft – its own list only).
  // „Rutyny” put away (D1130): only the block's own steps beside them are seen – a change is written as ever, over the routine's list.
  const routineList = block && !draft ? routineStepsOf(block, routines, model.dayFile?.routineSteps, new Set(model.dayFile?.stepsDone[block.id] ?? [])) : null
  // D427: what the axis draws of a hidden calendar's blocks: the one whose panel is open (Ctrl K found it – or it was open when the
  // calendar was unchecked) and the ones that must stay (running, begun outside the plan – T1002), each with the calendar's name on its
  // tile. Not counted as „ukryte”. The axis keeps the hours of all the blocks (`extent`), the pushing of blocks is counted from the day.
  const openId = block?.id ?? null
  const axisItems = useMemo(() => axisWithRevealed(items, seen.shown, openId, rd), [items, seen, openId, rd])
  // D656 (T3082): the mark „zmieniony” of the tiles – once for the day's tiles and plan, the templates of the day in one index.
  const changedOf = useMemo(() => {
    const index = templateIndexOn(templates, date)
    const byId = new Map(plan.map((b) => [b.id, b]))
    // The block as the day got it (its snapshot): a template changed since says so (D656, przegląd 1).
    const made = new Map(model.snapshot.blocks.map((b) => [b.id, b]))
    const o = { templates, routines, categories: model.state.settings.categories, rd, index, today }
    const out = new Map<string, string>()
    for (const i of axisItems.items) {
      const b = byId.get(i.id)
      const d = sourceDiff(b ? planSource(b, made.get(i.id)) : b, i.cost, date, o)
      if (d) out.set(i.id, sourceDiffText(d, featureOn(rd, 'routines')))
    }
    return out
  }, [axisItems, plan, templates, routines, model.state.settings, model.snapshot, rd, date, today])
  // D527, D528: the selection of many blocks of the axis – Ctrl+click, Shift+click, Shift+arrows, Ctrl+A, the menu of the right button; scope: the day. It
  // selects what the axis draws (the checked calendars' blocks and the revealed one), in one list for the order, the line and the menu.
  // D669, D670, D675: today the menu also knows the blocks running – in front and behind, with their names – and the blocks gone by not begun (`blockNow`).
  const menuCtx = useMemo(() => {
    // A block begun outside the plan („Pracuję”, a break from the bar – N17.9) by the name its tile has (`namedById`, as everywhere).
    const running = new Map<string, string>()
    for (const id of [blockNow.front, ...blockNow.behind]) {
      if (id == null) continue
      const b = plan.find((x) => x.id === id)
      const name = b ? blockName(b, names) : axisItems.items.find((i) => i.id === id)?.title
      if (name != null) running.set(id, name)
    }
    // D869: „Start” in the menu for today's blocks the panel offers it for, not begun (a paused one has D714's „Wznów”).
    const startable = new Set(isToday ? plan.filter((b) => canStart(model, b.id) && model.state.facts.blocks.get(b.id)?.startedAt == null).map((b) => b.id) : [])
    return { ...menuCtxOf(names), now: { running, past: blockNow.past, endAt: blockNow.endAt, pausable: blockNow.pausable, resumable: blockNow.resumable, startable } }
  }, [names, blockNow, plan, isToday, model, axisItems])
  /** D966: the phone's main action of the block in the panel (the menu's words and conditions) – in the sheet's footer, not in the panel's content. */
  const mainAction = compact && block && !draft ? blockMainAction(menuCtx.now, block.id) : null
  /** D966: the phone's sheet footer of a block of the plan – its main action (the bar's own „Cofnij” after it), „Na jutro” (D1101) and „Przenieś na dzień…”. */
  const tomorrow = compact && block && !draft ? tomorrowFor(model, block, today) : null
  const sheetFooter =
    compact && block && !draft ? (
      <SheetFooter
        block={block.id}
        main={mainAction}
        seen={[model.data]}
        onMain={() => (mainAction?.kind === 'finish' ? finishBlock(block.id) : startBlock(model, block))}
        onTomorrow={tomorrow ? () => moveBlockTo(model, block, names, tomorrow) : undefined}
        onMove={() => setDialog({ move: block })}
      />
    ) : undefined
  // Stable while the day's model is: the menu opened counts its entries again when the day or its data change (T1720), not at every render.
  const stateOf = useCallback((id: string, tile: AxisTile): MenuState => {
    const f = model.state.facts.blocks.get(id)
    return f?.startedAt != null ? 'begun' : f?.parkedAt != null || f?.cancelledAt != null ? 'off' : tile.dim ? 'past' : 'open'
  }, [model])
  // T1720: the entries by the engine's rules on the day as the axis shows it (the write judges again, in its turn).
  const judge = useCallback((ids: readonly string[]) => judgeBlocks(model, ids, today), [model, today])
  const where = useMemo(() => ({ date }), [date])
  // D1119: „Na stałe w szablonie” – the hour, a new block, one called off (the panel's buttons and the menu's entries).
  const permanentOn = useCallback((b: PlanBlock, state: MenuState) => permanentOfDay(model, b, today, state, templates), [model, today, templates])
  // D953 a: „Dodaj blok równolegle” – off for a block nothing may stand beside (ended, parked, cancelled, its time gone by, a day gone by – as „Zaplanuj…”
  // beside it, D694 `besideOpen`); the pick is the draft's (`besideNewDraft`, below – a ref: the menu's entries count once).
  const parallelAdd = useRef<(id: string) => void>(() => undefined)
  const parallelOn = useMemo(
    () => ({
      add: (id: string) => parallelAdd.current(id),
      why: (id: string) => (besideOpen(model.ctx.plan, besideSpecOf(model, model, today, { target: id, max: rd.general.parallelMax })) ? undefined : PARALLEL_OFF_TEXT)
    }),
    [model, today, rd.general.parallelMax]
  )
  const group = useAxisGroup({
    view: 'today',
    tiles: axisItems.items,
    plan,
    present: items.map((i) => i.id),
    scope: date,
    today,
    moveFrom: date,
    energy: rd.general.modules.energy,
    ctx: menuCtx,
    stateOf,
    where,
    judge,
    saveAs: true,
    snapshot: model.snapshot.blocks,
    parallel: parallelOn,
    permanent: permanentOn
  })
  // D1114: the past corrected here – the edges of the blocks gone by, the gaps „co tu było?”, the panel's hours; on the phone a tap picks a block gone by
  // (its handles and the bar), another opens it – nothing of it while blocks are selected by taps.
  const openHere = (id: string) =>
    void leaveDraft().then((left) => {
      if (!left) return
      setDraft(null)
      setSelected(id)
    })
  const pastEdit = usePastEdit({
    view: 'today',
    day: date,
    tiles: items,
    gaps: axis.gaps,
    names,
    onPick: (id) =>
      void leaveDraft().then((left) => {
        if (!left) return
        setDraft(null)
        setSelected(null)
        pastEdit.pick(id)
      }),
    onOpen: (id) => (plan.some((b) => b.id === id) ? () => openHere(id) : undefined),
    off: group.picking
  })
  useEffect(() => {
    if (openId) pastEdit.pick(null)
  }, [openId])
  const blockPast = block && !draft ? pastEdges(model.state, block.id) : null
  // Put in after the fact: its plan is what happened. Until the day read again has its run, the window that put it in knows it.
  useEffect(() => pastAddsSeen(date, model.state.facts.blocks.keys()), [date, model.state])
  const isAddedPast = (id: string): boolean => {
    const f = model.state.facts.blocks.get(id)
    return f ? addedPast(f) : wasPastAdd(date, id)
  }
  // D1081: the palette (Ctrl K) acts on the block selected here – the screen says which while it is open (the open block is selected too).
  const selectedKey = group.sel.selected.join('\u0000')
  useEffect(() => {
    publishDaySelection(date, group.sel.selected, openId)
  }, [date, selectedKey, openId])
  useEffect(() => clearDaySelection, [])
  // D707: Ctrl+C – the selected blocks of the plan into the app's clipboard; Ctrl+V – the clipboard's blocks onto this day at their hours (one line, „Cofnij”).
  useBlockClipboard({
    enabled: true,
    when: onAxis,
    pasteWhen: (e) => onAxis(e) || focusIn(e, 'today'),
    copy: () => {
      const tiles = group.sel.selected.flatMap((id) => {
        const t = axisItems.items.find((i) => i.id === id)
        return t && plan.some((b) => b.id === id) ? [{ id, startMin: t.startMin, endMin: t.endMin, name: t.title }] : []
      })
      return tiles.length ? { keys: tiles.map((t) => ({ date, id: t.id })), text: clipText(tiles, logicalClock) } : null
    },
    paste: (keys) => void pasteBlocks({ view: 'today', keys, to: date }),
    copied: (n) => toast(clipCopiedText(n), 'info')
  })
  // N9: F2 on the one selected block or a double click on a tile's name – its name in place, saved as the panel's „Nazwa” saves it but for this day alone
  // (a block of a series asks no scope, D430); a block begun outside the plan, or one the axis does not draw, has no field.
  const rename = useTileRename({
    target: () => (group.sel.count === 1 ? (group.sel.selected[0] ?? null) : null),
    info: (id) => {
      const b = plan.find((x) => x.id === id)
      return renameInfo(b, axisItems.items.some((i) => i.id === id), () => blockName({ ...b!, name: null }, names))
    },
    save: (id, name) => {
      const b = plan.find((x) => x.id === id)
      return b ? patchDayBlock(date, raw, b, { name }) : undefined
    },
    scope: date
  })
  // The scope picked for a change of a block of a series holds while its panel stays open – the steps (T798) and every field (D1078): another block or none – asked again.
  const stepsScope = usePanelScope(block?.id)
  // „Powtarzaj” made the block the series' first occurrence – another id: the panel follows it once the day shows it.
  const follow = useRef<{ from: string; to: string } | null>(null)
  useEffect(() => {
    const f = follow.current
    if (!f || selected !== f.from || plan.some((b) => b.id === f.from) || !plan.some((b) => b.id === f.to)) return
    follow.current = null
    setSelected(f.to)
  }, [plan, selected])
  /** The selected block has begun, and how „Usuń” takes it (D336): a running one ends now, one that is over only leaves the plan. */
  const blockFact = block && !draft ? model.state.facts.blocks.get(block.id) : undefined
  const started = blockFact?.startedAt != null
  // T6669: a block put in after the fact – with the hours it ran, as on the axis.
  const panelBlock = block && blockPast?.ran && addedPast(blockFact) ? asItRan(block, blockPast, blockFact!.planned!.durationMin) : block
  const begun: 'no' | 'over' | 'open' = !started ? 'no' : isToday && blockFact?.endedAt == null ? 'open' : 'over'
  const byCancel = block != null && !draft && leavesByCancel(block.id, model.snapshot, model.dayFile, { date, plan })
  // D1119: what the block of the panel keeps for good; its save waits for the field the click left (as the length's). One leaving the day too – the panel goes with it, as „Usuń”.
  const blockTile = block && !draft ? axisItems.items.find((i) => i.id === block.id) : undefined
  const blockState: MenuState = block && blockTile ? stateOf(block.id, blockTile) : 'open'
  const permanent = block && !draft ? permanentOn(block, blockState) : null
  const permanentButtons = (kinds: readonly PermanentKind[]) =>
    block &&
    permanent &&
    permanentOffers(permanent, { date, id: block.id, state: blockState, today })
      .filter((o) => kinds.includes(o.kind))
      .map((o) => (
        <PermanentButton
          key={o.kind}
          offer={o}
          under={o.kind === 'hour'}
          save={(run) => {
            commitActiveField()
            if (o.kind === 'cancel' && blockState === 'open') setSelected(null)
            return afterPanelSave(panelSave, block.id, run)
          }}
        />
      ))
  const currentType = typeNow
  const lateWake = useMemo(() => (isToday ? detectLateWake(model.ctx, model.state, model.dayFile) : null), [isToday, model])
  const nowMin = logicalMinuteOf(date, now)
  // „Wstałeś później?” waits for the answer once shown (D337): the window reports it as seen (the first in the log wins) with
  // the hour the day's first block was moved to and the wake in the id (D488), and the proposal is counted from that hour.
  const lateShown = lateWake != null && (lateWake.waitUntilMin == null || nowMin >= lateWake.waitUntilMin)
  const lateSeenId = lateShown && dayUsable(model.data) ? lateWakeSeenId(date, lateWake) : null
  useEffect(() => {
    if (!lateSeenId) return
    // Only a window in the foreground with presence is heard (the main process): again when it comes to the front.
    const report = () => {
      if (document.visibilityState === 'visible' && document.hasFocus()) window.rd.seen([lateSeenId])
    }
    report()
    window.addEventListener('focus', report)
    return () => window.removeEventListener('focus', report)
  }, [lateSeenId])
  // D563 (P6): the axis put at its hour (`axisOpening.ts`); a card brought into view below (the ritual, the check-in) ends its following of the content.
  const scrollRef = useRef<HTMLDivElement>(null)
  // The bands B+ – the phone's row of a held block asks whether they are on the screen (D1036, T5726).
  const bandsRef = useRef<HTMLDivElement>(null)
  const showCard = useAxisOpening(scrollRef, useUi((u) => u.day), placed)
  // The ritual (D318): today after the end of work (a day without work: any time), a day before from the ritual's first
  // day while it is not frozen (the morning's „Popraw” opens it, D320).
  const ritualFrom = rd.ritualFrom
  const ritual = ritualDue(model.state, today, ritualFrom)
  const focus = useUi((s) => s.focus)
  const ritualRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if ((focus !== 'ritual' && focus !== 'ritualCases') || !ritualRef.current) return
    // The scroll to the ritual is the last word: the axis does not follow the content back over it, the card stays at the top while the page
    // still grows above it (SNT6.3: from another screen the view is mounted anew and the morning plan and the card come late).
    showCard(ritualRef.current, focus === 'ritualCases' ? '[data-testid="ritual-cases"]' : undefined)
    useUi.setState({ focus: null })
  }, [focus, ritual])
  // D1069: the bar's „pytania ▸” – the morning plan's card in view (the card opened itself on the check-in's questions, its effect runs first).
  const morningRef = useRef<HTMLElement>(null)
  useEffect(() => {
    if (focus !== 'checkin' || !morningRef.current) return
    showCard(morningRef.current)
    useUi.setState({ focus: null })
  }, [focus, isToday])

  // D367: a day to come pushes blocks apart (a day gone is history).
  const pushes = date >= today
  /**
   * A change of the plan saved – the fields of the block (D305, D365, over the block as the file holds it then), a new
   * block put in – with the blocks it pushes apart as one edit of the day (the bar's „Przesunięto N bloków · Cofnij”,
   * D367); nothing pushed: the change alone, as before.
   */
  const saveChange = async (c: DayChange, sent?: { entry: EditEntry | null; made: RawRecord | null; state?: SendState; guard?: () => boolean; blocked?: boolean }) => {
    // D368: a block shortened today by its bottom edge frees its end – the bar may ask about the gap (a move, the top edge: no).
    const freed = isToday && c.was ? freedByEdit(model.state, c.was, c.block) : null
    const pushed = pushedStarts(plan, c)
    const out = await pushDayBlocks(date, raw, (r) => putChange(r, date, plan, c), pushed, sent)
    // T3361: refused in the turn of the write (`guard` – a question about the day) – nothing written, nothing to say of it.
    if (isSaved(out) && !sent?.blocked) {
      void tellFreed(date, freed)
      // D428: the pushing counts the blocks of an unchecked calendar too; the line of the bar (the desktop's, the same one) never
      // says so – the window does, here (the block whose panel is open is drawn, so not hidden).
      const hidden = hiddenBlocksAmong(pushed.map((p) => p.block), openId)
      if (pushed.length && hidden) toast(pushedText(pushed.length, hidden), 'info')
    }
    // How many it pushed apart – counted once, for the save and for what is said of it (a new block: the bar's „Cofnij”, no toast).
    return { out, pushed: pushed.length }
  }
  /**
   * Fields of the block changed in its panel (D368: „Długość” shorter today – the bar may ask about the gap). The answer
   * is the note editor’s (T670): saved, refused, or asked after the send.
   */
  const saveFields = async (b: PlanBlock, patch: Partial<PlanBlock>): Promise<SaveAnswer> => {
    // D1114, T6669: a block put in after the fact – its hours are those it had, the rest its entry in the plan.
    if (isAddedPast(b.id)) {
      const change = addedChange(patch)
      if ('hours' in change) return pastEdit.acts.hours(b.id, change.hours)
      patch = change.patch
    }
    // D401: a change of a block of a series in the panel asks its scope; „Tylko to” is the day's own edit (below, as any block's).
    // T3386: a begun occurrence – its „Regeneracja po bloku” alone is the day's own (no question).
    const first = await seriesFirst({ series, block: b, date, today, name: blockName(b, names), patch, remember: stepsScope.of(b.id), begun: model.state.facts.blocks.get(b.id)?.startedAt != null })
    if (first !== 'only') return first
    const freed = isToday ? freedByEdit(model.state, b, { ...b, ...patch }) : null
    const state: SendState = { afterSend: false }
    // D492 (T1166): a new start or „po bloku” of a block of a group takes it out of the group; the others stay together. D708 p. 3: a new start or
    // length – the blocks „po bloku” after it stay where they stand, with their hours (as a drag).
    const placed = panelChange(model, b, patch)
    const after = { ...b, ...placed.patch }
    const out = placed.others.length
      ? await saveDay(date, raw, (r) => putChange(r, date, plan, { was: b, block: after, patch: placed.patch, others: placed.others }), state)
      : await saveDay(date, raw, (r) => patchedBlock(r, date, b, placed.patch, model.ctx.routineCosts), state)
    if (isSaved(out)) void tellFreed(date, freed)
    return saveAnswer(out, state)
  }
  /**
   * „Usuń” of a block of a series asks its scope (D401); „Tylko to” and any other block – the day's own removal (a begun one:
   * D336). „To i następne” and „Cała seria” end the series (the occurrences that stood changed go with it, T708). One put in after the fact (D1114) goes
   * with what it ran – it was only ever there with it.
   */
  const removeBlock = async (b: PlanBlock) => {
    const of = seriesOfBlock(series, b, date)
    const name = blockName(b, names)
    const scope = of ? await askScope('remove', name, occurrenceRuleText(of, date, today)) : 'only'
    if (!scope) return
    setSelected(null)
    if (scope === 'only' && isAddedPast(b.id)) {
      const undo = await removePastAdds(date, [b.id])
      if (undo) pastToast(`${removalWord(false, 'over')}: ${name}`, [undo])
      return
    }
    if (scope === 'only') {
      // D368: a block not begun removed today frees its place and that of the blocks anchored to it, which leave with it
      // – the bar may ask about the gap (a begun one: its end in the log).
      const freed = isToday && begun === 'no' ? freedByEdit(model.state, b, null) : null
      // T3388: a regeneration put in after a block leaves by being cancelled, but it is yours – „Usunięty”.
      if (await removeDayBlock(date, raw, b, byCancel, name, begun, isRegenAfterIn(date, b.id, plan))) void tellFreed(date, freed)
      return
    }
    await removeSeries({ date, blockId: b.id }, scope, scope === 'all' ? `Usunięta seria: ${name}` : `Seria kończy się przed tym dniem: ${name}`)
  }
  // D462, D1079: Del removes the selected block at once – the very code of „Usuń” / „Odwołaj na ten dzień” (its „Cofnij”; a block of a series
  // asks its scope itself); only a selection of two and more asks first (`group.removeTarget`). A tile focused but not selected is no target (the panel shows the selected one).
  // D712: a buffer of a file is read as your block of Regeneracja – „Usuń” as any of yours.
  // T3380: a regeneration put in after a block is yours – „Usuń”, though it leaves by being cancelled.
  const cancelWord = block != null && byCancel && !started && block.origin !== 'series' && !isRegenAfterIn(date, block.id, plan)
  const singleTarget: DeleteTarget | null =
    block && !draft
      ? cancelWord
        ? { title: `Odwołać „${blockName(block, names)}” na ten dzień?`, yes: 'Odwołaj', asked: true, run: () => removeBlock(block) }
        : removeTarget(blockName(block, names), () => removeBlock(block), true)
      : null
  // D528: two or more selected – one question „Usunąć 4 bloki?” (the focused tile must be one of them). D1079 (ZG8): one selected with Ctrl or Shift, no
  // panel open for it – at once, as „Usuń” of the menu (`group.onlyTarget`).
  const deleteTarget = group.removeTarget ?? singleTarget ?? group.onlyTarget
  useDeleteResolver('block', (id) =>
    group.removeTarget ? (group.sel.isSelected(id) ? group.removeTarget : null) : singleTarget && block!.id === id ? singleTarget : group.onlyTarget && group.sel.isSelected(id) ? group.onlyTarget : null
  )
  useDeleteSelected(deleteTarget)
  /**
   * D708: what a moved block lies on, counted before the save (the day as it is now): the words of the line and „Rozsuń” – the push apart of
   * before on a click (D367). Nothing under it – nothing to say.
   */
  const liesOf = (c: DayChange, day: Pick<DayModel, 'ctx' | 'state'> = model, also: readonly string[] = []): MoveLies => {
    if (!pushes) return { text: null }
    // D720: `also` – the other block a swap moved (neither lies on the other; „Rozsuń” holds both).
    const overlap = moveOverlap(day, c, isToday ? 'forecast' : 'plan', also)
    const text = overlapWords(overlap)
    if (!text || !overlap.blocks.length) return { text }
    const spread = moveSpread(day, c, also)
    const after = planAfter(plan, c)
    return { text, ...(spread.length ? { act: { label: SPREAD_LABEL, run: () => spreadDays('today', [daySpread(date, after, spread, [c.block.id, ...also])]) } } : {}) }
  }
  /**
   * D305, D708: a block moved by its body or an edge saved – only it moves; what it lies on said in the line of „Dziś” (`liesOf`). D975: lying on
   * nothing – one message with „Cofnij” (`undoEditToast`: „Przeniesiono „X” na 09:15”, `edge` – „Zmieniono długość „X”: 09:15–10:45”); the line
   * alone when it lies on others (no second message). D1117: a move by the body – „Resztę też o ±N min” beside „Cofnij” of either, when the rest of the
   * day has something to move (the minutes from where its tile stood).
   */
  const saveMove = async (c: DayChange, edge = false) => {
    const lies = liesOf(c)
    const tile = axis.items.find((i) => i.id === c.block.id)
    const by = edge || !tile || c.block.startMin == null ? 0 : c.block.startMin - tile.startMin
    const sent: { entry: EditEntry | null; made: RawRecord | null } = { entry: null, made: null }
    const r = await saveChange(c, sent)
    if (!isSaved(r.out) || !sent.entry) return r
    const also = by !== 0 ? restAlsoOf('today', model, raw, [c.block.id], by, today, { date, entry: sent.entry, made: sent.made }) : undefined
    if (lies.text) showMoveLine(date, sent.entry, sent.made, lies.text, lies.act, also)
    else {
      const name = blockName(c.block, names)
      undoEditToast(date, sent.entry, sent.made, edge ? resizedText(name, c.block.startMin ?? undefined, c.block.durationMin) : movedText(name, c.block.startMin ?? 0), undefined, also)
    }
    return r
  }
  /**
   * D706: a block of today gone by (`ahead` – begun, over, passed not begun) dropped at `startMin`: before now – nothing (it goes back, as before);
   * now or later – it moves there; a begun one leaves its run off the day (`moveBegunBlock`, one „Cofnij” of both).
   */
  const moveAhead = (id: string, startMin: number): false | void => {
    if (!isToday || !aheadDropOk(startMin, ownLogicalMinuteOf(date, Date.now()))) return false
    // A block „po bloku” – its anchor becomes the hour it is put at (D708 p. 3).
    const dragged = dragChange(model, id, { startMin, endMin: startMin }, null, { startMin, endMin: startMin }, pushes)
    if (!dragged) return false
    const c = unanchored(dragged)
    if (model.state.facts.blocks.get(id)?.startedAt == null) {
      void saveMove(c)
      return
    }
    // What it lies on – counted on the day without its run (it stands there as a block not begun).
    const lies = liesOf(c, { ctx: model.ctx, state: withoutRun(model.state, id) })
    void moveBegunBlock({ date, id, name: blockName(c.block, names), save: (sent) => saveChange(c, sent), lies })
  }
  /** D1117: the blocks a drag of tile `id` with Shift starts the rest of the day from – the selection it is in, or itself. */
  const restIds = (id: string): readonly string[] => (group.sel.count >= 2 && group.sel.isSelected(id) ? group.sel.selected : [id])
  /** A block of the plan that may be dragged (D305): what its drag to `span` changes and pushes apart (D367). */
  const movableChange = (id: string, span: BlockSpan, edge: DragEdge | null, shown: BlockSpan): DayChange | null => (axis.items.find((i) => i.id === id)?.movable ? dragChange(model, id, span, edge, shown, pushes) : null)
  /**
   * D492: a movable block dropped onto another block of the plan not passed, parked nor cancelled (its tile not dimmed): what it
   * changes – beside its group, or after a full one – with the blocks it pushes apart.
   */
  const ontoChange = (id: string, target: string) => {
    const item = axis.items.find((i) => i.id === target)
    if (!axis.items.find((i) => i.id === id)?.movable || !item || item.dim || !plan.some((b) => b.id === target)) return null
    // D642: a full group – the dragged block after its end where the forecast puts it (not where an assumed tile is drawn).
    const endOf = (x: string) => forecastEndOf(axis.items, x)
    return parallelChange(model, id, target, rd.general.parallelMax, endOf, (b) => blockName(b, names), pushes)
  }
  /** D513: what a copy of the movable block `id` dropped at `startMin` pushes apart (the preview: as a new block, D367). */
  const copyChange = (id: string, startMin: number): DayChange | null => {
    const b = plan.find((x) => x.id === id)
    return b && axis.items.find((i) => i.id === id)?.movable ? copyPreview(model, b, startMin, pushes) : null
  }
  /**
   * D513: the block `id` dropped with Ctrl held – its copy at `startMin` (the sprawy it is for copied, its attachments' files too) by
   * the way of „Tydzień”: the day read and counted in the turn of the write (two quick copies – the second counts the first); one
   * „Cofnij” in the toast.
   */
  const copyHere = (id: string, startMin: number) => {
    const b = plan.find((x) => x.id === id)
    // D706, D707 (review r1, r2): a copy of a block gone by of today – not before now (as its move; one rule with „Tydzień”): refused, said.
    if (b && copyDeniedAt(id, startMin)) return void toast(COPY_BEFORE_NOW_TEXT, 'info')
    if (b) void copyDayBlock({ blockId: id, name: blockName(b, names), from: date, to: date, startMin })
  }
  /** Why a copy (Ctrl) of tile `id` may not stand at `startMin` (its ghost says it): a block gone by of today – before now. */
  const copyDeniedAt = (id: string, startMin: number): string | null => (isToday && axis.items.find((i) => i.id === id)?.ahead && !aheadDropOk(startMin, ownLogicalMinuteOf(date, Date.now())) ? BEFORE_NOW_TEXT : null)
  /**
   * D720: the block `id` grabbed by the right half of its tile and dropped onto block `target` – they swap places (today and later, `daySwap`); null – no
   * swap there (the drag stays a move, D492).
   */
  const swapOf = (id: string, target: string): DaySwap | null => (pushes ? daySwap(model, axis.items, id, target, ownLogicalMinuteOf(date, Date.now()), (b) => blockName(b, names)) : null)
  const ontoShown = (id: string) => {
    const i = axis.items.find((x) => x.id === id)
    return i ? { startMin: i.startMin, endMin: i.endMin } : null
  }
  /**
   * N19: the lowest energy before and with the change a drag in progress would write – the same change the preview draws and the drop saves (the
   * plan after `dragChange` / `parallelChange` / `copyChange`, a group's `dragPreview`, the rest of the day's `restDragPreview`, the events of a running block's edge), counted on trial
   * off the pointer's path (`useTrialLowest`); a day gone by is history – nothing to say. The key holds all the change depends on.
   */
  const trialOfDrag = (d: TrialDrag): Trial | null => {
    const at = `${d.id}|${d.edge ?? ''}|${d.span.startMin}|${d.span.endMin}|${d.shown.startMin}|${d.shown.endMin}|${d.copy}`
    if (d.group && !d.rest) {
      const ids = group.sel.selected
      const via = isToday ? 'forecast' : 'plan'
      return { key: `g|${d.id}|${d.minutes}|${d.copy}|${ids.join(',')}`, change: () => { const plan = dragPreview(model, ids, d.minutes, today, { copy: d.copy, axis: via })?.plan; return plan ? { plan } : null } }
    }
    // D1117: held with Shift – the rest of the day with it (as `restDrag.drop` writes it).
    if (d.rest) {
      const change = () => {
        const p = restDragPreview(model, restIds(d.id), d.minutes, today, isToday ? 'forecast' : 'plan')
        return p?.plan ? { plan: p.plan, ...(p.events.length ? { events: p.events } : {}) } : null
      }
      return { key: `rest|${d.id}|${d.minutes}|${restIds(d.id).join(',')}`, change }
    }
    // D720: a swap – the plan with both blocks at their new places.
    if (d.swap) {
      const target = d.swap
      return { key: `s|${d.id}|${target}`, change: () => { const s = swapOf(d.id, target); return s ? daySwapTrial(model, s) : null } }
    }
    if (d.onto) {
      const target = d.onto
      return { key: `o|${d.id}|${target}`, change: () => { const c = ontoChange(d.id, target); return c && c !== 'same' ? changeTrial(model, c) : null } }
    }
    const item = axis.items.find((i) => i.id === d.id)
    // D706: a block gone by moved by its body – to now or later; a begun one without its run (the undos of `unrun`).
    if (item?.ahead && !d.edge && !d.copy) {
      return { key: `a|${at}`, change: () => { if (!aheadDropOk(d.span.startMin, ownLogicalMinuteOf(date, Date.now()))) return null; const c = dragChange(model, d.id, { startMin: d.span.startMin, endMin: d.span.startMin }, null, { startMin: d.span.startMin, endMin: d.span.startMin }, pushes); return c ? aheadTrial(model, planAfter(plan, unanchored(c)), d.id) : null } }
    }
    if (item?.movable) {
      return { key: `m|${at}`, change: () => { const c = d.copy ? copyChange(d.id, d.span.startMin) : movableChange(d.id, d.span, d.edge, d.shown); return c ? changeTrial(model, c) : null } }
    }
    // A running block's bottom edge: the events the timer's resize writes (confirmed past the boundary, as „Potwierdź”).
    if (item?.resize === 'end' && d.edge === 'end') {
      return { key: `r|${d.id}|${d.span.endMin}`, change: () => { const p = previewOf(d.id, d.span.endMin); return p ? resizeTrial(model, d.id, p.to) : null } }
    }
    return null
  }
  // The window of a tile's cost says the energy only with the module on (without it – no line, no place for it).
  const energyTrial: TimelineTrial | undefined = pushes ? { day: model, drag: trialOfDrag, cost: rd.general.modules.energy ? (day, id, costs) => costTrial(day, id, costs) : undefined } : undefined

  /**
   * A new block: in the panel first, drawn dashed on the axis (D466); an hour long, or as long as the range dragged over the axis
   * (D366). It saves itself (D461) – at its first committed field, or when you leave it as it stands when it was made on purpose
   * (`intended`: a range dragged out, „+ Blok”, Ctrl+N; T1045); a bare click of the axis left untouched creates nothing, Esc throws
   * an untouched draft away. A draft that stood before is left first (saved or thrown away so), as by any other click elsewhere.
   */
  const create = async (startAt: number | ((categoryId: string) => number), durationMin?: number, intended = durationMin != null, plus = false, place?: Partial<PlanBlock>) => {
    if (!(await leaveDraft())) return
    // D662 (T3099): without a range dragged – the default length of its subcategory (60 min without one). `place` – D953: beside a block (its group, D963's offset).
    // D1077: the subcategory is the one used last, as in the window of „Tydzień” (a range dragged keeps its own length).
    // T6197: read once, after the draft before is left (its save remembers its own subcategory) – the free place of Ctrl+N / „+ Blok” (`startAt` as a function) is counted for this very subcategory.
    const start = newBlockStart(names)
    const startMin = typeof startAt === 'function' ? startAt(start.categoryId) : startAt
    const b = { ...newUserBlock(start.categoryId, startMin, durationMin ?? start.length, model.state.settings.categories[start.categoryId]), ...place }
    setSelected(null)
    // D662 (T3098): a range dragged – its length is yours. `plus` – „+ Blok” / Ctrl+N (D845 on the phone).
    setDraft(b, intended, durationMin != null, plus)
  }
  /**
   * D953, D963: a new block's draft beside block `target`, `offsetMin` after its group's first block (0 – with it, „Dodaj blok równolegle”) – as a block
   * dropped onto it (D492): in its group, or right after a full one with the note. No place – the plain draft at `fallback` (the hour tapped), or nothing.
   */
  const besideNewDraft = async (target: string, offsetMin: number, fallback: number | null) => {
    // T5306, T5314: the draft before (saved when left, not on the axis yet) and every block not in the plan the axis was drawn from (saved by an
    // earlier tap) – the blocks whose end counts by the plan.
    const fresh = draft?.id ?? null
    const drawn = new Set(plan.map((b) => b.id))
    // T5297: counted once the draft before is left – on the day's plan of that moment (that draft saved stands in the group, its limit N counts it).
    if (!(await leaveDraft())) return
    const raw = (await dayFilesNow([date], () => model.data.dayFile))[date] ?? null
    const there = dayPlan(model.ctx.snapshot, raw ? dayFileFrom(raw, date) : null)
    const max = rd.general.parallelMax
    // D970 (T5295): from the group's place on the axis (the forecast's), never before now – the draft stands where the block will.
    const at = { base: groupBase(plan, axisItems.items, target), nowMin: isToday ? ownLogicalMinuteOf(date, Date.now()) : null }
    // Review r2–r4: a block saved since the axis was drawn is not on it yet – its end from the plan, where the axis has its group (a full group: the new
    // draft after it, never on it); a block the axis does not draw (parked, cancelled) – no end.
    const d = besideDraft(there, target, max, axisEndOf(there, (x) => forecastEndOf(axis.items, x), (x) => x === fresh || !drawn.has(x), at), offsetMin, at)
    if (!d) return fallback == null ? undefined : void create(fallback, undefined, true, true)
    if (d.full) toast(parallelFullText(max), 'info')
    void create(d.startMin, undefined, true, true, d.patch)
  }
  parallelAdd.current = (id) => void besideNewDraft(id, 0, null)
  /** D952, D953 b: „+ Blok 9:15” pressed – a free hour: the draft there (as „+ Blok”); the column of hours over a block: beside it from that minute (D963). */
  const offerPick = (min: number, hours: boolean) => {
    const at = hours ? hourTarget(plan, axisItems.items, min) : null
    if (at) void besideNewDraft(at.target, at.offsetMin, min)
    else void create(min, undefined, true, true)
  }
  /** Puts `b` into the day: a work block added today after the approval gets the exchange first (spec „Wymiana”); `quiet` – no dialog now. */
  const add = async (b: PlanBlock, quiet: boolean): Promise<'saved' | 'pushed' | 'asked' | 'failed'> => {
    // D1114: at hours gone by it happened – in the plan and done at once; nothing yields to it, nothing moves.
    if (isPastAdd(model.ctx, model.state, b)) {
      if (!(await addPast(date, { k: 'add', block: b }))) return 'failed'
      rememberNewBlockCategory(b.categoryId)
      return 'saved'
    }
    if (isToday) {
      const p = proposeExchange(model.ctx, model.state, b)
      if (p.needed) {
        if (!quiet) setExchange({ block: b, proposal: p })
        return 'asked'
      }
    }
    // D367: on a taken place it pushes the flexible blocks after it apart (the bar's line has the „Cofnij” then).
    const c = addChange(model, b, pushes)
    // D701: planned onto a fixed block it stays beside it – said („nakłada się na stały (12:30)”).
    const onFixed = pushes ? moveOverlap(model, c, isToday ? 'forecast' : 'plan').fixedAt : null
    const { out, pushed } = await saveChange(c)
    if (!isSaved(out)) return 'failed'
    if (onFixed != null) toast(fixedOverlapText(onFixed), 'info')
    rememberNewBlockCategory(b.categoryId)
    return pushed > 0 ? 'pushed' : 'saved'
  }
  const dateNow = useRef(date)
  dateNow.current = date
  /** The day's draft `id` as the store holds it now (never the one read at the render before). */
  const draftNow = (id: string): PlanBlock | null => {
    const d = useUi.getState().blockDraft
    return d?.date === date && d.block.id === id ? d.block : null
  }
  /** The day's draft `id` touched – a field or a step changed (T1080) – as the store holds it now. */
  const touchedNow = (id: string): boolean => {
    const d = useUi.getState().blockDraft
    return d?.date === date && d.block.id === id && d.touched
  }
  /**
   * A field of the block in the panel committed (`isDraft`: the panel shows the new block). The new block's first one saves it with
   * that field (D461): the draft becomes a block of the day, the panel goes on editing it. Once that save has started, a field waits
   * for it and is its own change of the block, in the window's turn (`firstSave.after`, T1072 – shown in the draft at once, kept
   * there when the first save fails); a block of the plan – its field as ever; a draft gone meanwhile (thrown away) – nothing. `quiet`
   * (leaving the screen): the exchange is not asked. The answer is the note editor's (T670): saved, refused, or asked (the draft
   * keeps the value; why not – the toast or the dialog says).
   */
  const changeBlock = (b: PlanBlock, given: Partial<PlanBlock>, isDraft: boolean, quiet = false, hold = compact): Promise<SaveAnswer> => {
    const d = draftNow(b.id)
    // D953 (T5283): a draft beside a block given another place in its panel (the start, „po bloku”) leaves the group – as a block of the plan does (`placePatch`).
    const patch = d?.alongside != null && ((given.startMin !== undefined && given.startMin !== d.startMin) || (given.anchor !== undefined && given.anchor !== d.anchor)) ? { ...given, ...NOT_BESIDE } : given
    // What the change is made over (D368's gap, a series' scope): the draft before it – every change before it in it – or the plan's
    // block; never the first save's snapshot (T1079).
    const over = d ?? b
    const later = firstSave.after(b.id, () => saveFields(over, patch))
    if (d) {
      // D845 (T4473): the phone's draft is changed only – saved by „Dodaj”, „×” or the backdrop, not by its first field. A field committed
      // with the value it showed (the name's blur) is no touch: an untouched draft goes when it is closed.
      const changed = Object.entries(patch).filter(([k, v]) => JSON.stringify((d as unknown as Record<string, unknown>)[k] ?? null) !== JSON.stringify(v ?? null))
      patchBlockDraft(date, hold && !later ? Object.fromEntries(changed) : patch)
    }
    if (later) return later
    if (!isDraft) return saveFields(b, patch)
    if (!d) return Promise.resolve(true)
    if (hold) return Promise.resolve(true)
    const full = { ...d, ...patch }
    const was = selectedNow.current
    savedHere.current = quiet ? null : full.id
    return firstSave
      .start(full, async () => {
        const r = await add(full, quiet)
        if (r !== 'saved' && r !== 'pushed') return false
        // D461: it saved itself – it says so, with „Cofnij” (a push has the bar's own).
        if (r === 'saved') newBlocksToast([{ date, id: full.id }])
        // Its panel goes on to the block – unless another day or another block was opened meanwhile (T1079).
        if (dateNow.current === date && selectedNow.current === was) setSelected(full.id)
        return true
      })
      .then((ok) => (ok ? true : 'asked'))
  }
  changeNow.current = changeBlock
  /**
   * A tick of the panel (D440); the last step ticked off today saves the block's routine (its card closes, T1108) and ends the
   * block now, done (D474 – „Skończono: … · Cofnij”).
   */
  const tickStep = async (b: PlanBlock, id: string, done: boolean) => {
    const r = await tickBlockStep(date, b, id, done, raw)
    const version = routineStepsOf(b, routines, model.dayFile?.routineSteps)?.version ?? 'normal'
    if (r.finished && isToday) await finishBySteps(date, b, blockName(b, names), b.routine ? { version, steps: r.steps.map((s) => s.id) } : null)
    return r
  }
  /**
   * A change of the steps of the block in the panel (`isDraft` as in `changeBlock`): the new block's go into its draft (over the
   * latest draft) – and once its first save has started, also after it as the block's own change (written, T1072); a block of the
   * plan – as ever; a draft gone meanwhile – nothing. `fromRoutine` – the list is the block's routine's (D473, T1102; also one you do not see, D1130).
   */
  const changeSteps =(b: PlanBlock, op: StepOp, isDraft: boolean, fromRoutine = false): Promise<SaveAnswer> => {
    const o = { date, today, raw, series, names, patchDraft: (steps: PlanBlock['steps']) => patchBlockDraft(date, { steps }), scope: stepsScope.of(b.id) }
    // The list of the block's routine (D473): its change is the day's own, never asked of a series (T1102).
    if (fromRoutine && !isDraft) return saveBlockSteps(o, b, op, false, true)
    const d = draftNow(b.id)
    const shown = d ? saveBlockSteps(o, d, op, true) : null
    const later = firstSave.after(b.id, () => saveBlockSteps(o, d ?? b, op, false))
    if (later) return later
    if (shown) return shown
    return isDraft ? Promise.resolve(true) : saveBlockSteps(o, b, op, false)
  }
  /**
   * Leaving the new block (a click elsewhere, a day, a screen, another block, „Zamknij”): the field being typed in is committed and
   * the block saved as it stands – a bare click of the axis left untouched is thrown away instead (T1045); a first save that runs is
   * waited for. False – it is not saved (the exchange asks, or the save was refused): the panel stays.
   */
  const leaveDraft = async (quiet = false): Promise<boolean> => {
    if (!draft) {
      // The plan shows the new block already, its first save may still run (the bar told of the push): it ends first (T1079).
      const running = firstSave.pending()
      if (running) await running
      return true
    }
    // D981: a leave that closes the panel (another block, a new draft, a screen, „Zamknij”) – a refusal in this commit is said; a click away
    // from the draft was committed by `useOutsidePointer` already (the panel stays as the saved block's – its field has the words under it).
    closingCommit()
    const started = firstSave.of(draft.id)
    if (started) return started.run
    const d = useUi.getState().blockDraft
    // Gone meanwhile (thrown away a moment ago, or written by the exchange's dialog): nothing to leave.
    if (d?.date !== date || d.block.id !== draft.id) return true
    // D845: the phone's untouched draft of „+ Blok” is thrown away when left – „×”, the backdrop, another screen (a changed one is saved);
    // a draft of „Więcej” of „Tydzień” or the month holds what its small window had – saved as on a computer (T4641).
    if (!d.intended || (compact && d.plus && !d.touched)) {
      setDraft(null)
      return true
    }
    return (await changeBlock(d.block, {}, true, quiet, false)) === true
  }
  /**
   * „Dodaj” of the phone's draft (D845): saved as it stands, touched or not; the sheet goes once it is (an exchange asked – it stays). Both
   * buttons are off while its save runs (`adding`, T4642): „Odrzuć” then would leave the block saved and the sheet gone without it.
   */
  const addDraft = () =>
    runAdd(async () => {
      if (!draft) return
      commitActiveField()
      const started = firstSave.of(draft.id)
      const d = useUi.getState().blockDraft
      if (!started && (d?.date !== date || d.block.id !== draft.id)) return
      const saved = started ? await started.run : (await changeBlock(d!.block, {}, true, false, false)) === true
      if (saved) setSelected(null)
    })
  /**
   * The draft's first save runs (started by „Dodaj”, or by leaving the panel – a tap outside, another screen): the phone's „Dodaj” and
   * „Odrzuć” are off meanwhile (T4656) – never a „Odrzuć” ignored without a word.
   */
  const firstRunning = useFirstSaveRunning(draft?.id ?? null)
  /** „Odrzuć” (D845): the draft thrown away without a write – never while its first save runs (the block would be written all the same). */
  const discardDraft = () => {
    if (draft && firstSave.of(draft.id) && firstSave.pending()) return
    setExchange(null)
    setDraft(null)
    setSelected(null)
  }
  /** The panel closed („Zamknij”, Esc): a new block left first – the panel stays when it is not saved (the exchange asks). */
  const closePanel = () => {
    // D981: also a saved block's panel and the swipe of the phone's sheet (no pointer on the field before): the field's refusal is said as it closes.
    closingCommit()
    return leaveDraft().then((left) => {
      if (!left) return false
      setDraft(null)
      setSelected(null)
      return true
    })
  }
  const leaving = useRef(leaveDraft)
  leaving.current = leaveDraft
  // A change of the screen or the day first leaves it (`store/ui`), then a click anywhere outside the panel does.
  useEffect(() => {
    return onLeaveBlockDraft(() => void leaving.current(true))
  }, [])
  useOutsidePointer(draft != null, DRAFT_OWN, () => void leaving.current())

  // D883: the panels of the day put away – a computer's „Dzień” (a rail in its place), the phone's strip of the pools (a tab at the edge).
  const sideAway = useDayPanels((s) => !compact && s.hidden.includes('side'))
  const poolsAway = useDayPanels((s) => compact && s.hidden.includes('pools'))
  // D1036 (T5727): the phone's bands B+ stand in the top of the day – put away with it (⌃/⌄, the focus mode), not stuck while it scrolls.
  const topAway = useDayPanels((s) => compact && s.hidden.includes('top'))
  // The letters that open the legend are over the lanes: with the lanes away the legend is closed, not only unseen (it would stay open when they return).
  useEffect(() => {
    if (poolsAway) useEnergyLegend.setState({ open: false })
  }, [poolsAway])
  // The day's side panel: beside the axis on a computer; on the phone (TEL4, D813) the folded „Dzień” under the axis.
  const side = (
    <SidePanel
      model={model}
      names={names}
      routines={isToday}
      past={date < today}
      onSelect={setSelected}
      onMove={(b) => setDialog({ move: b })}
      compact={compact}
      today={today}
      {...(!compact && date >= today ? { grabParked, parkedStarted: parkedDragStarted } : {})}
      cases={casesOn ? <CasesPanel drag={caseDrag} grab={grabCase} draggable={!compact} started={caseDragStarted} onPlan={planCaseNext} onSelected={(s) => void (panelSelected.current = s)} hint={compact ? COMPACT_CASES_HINT : undefined} /> : undefined}
    />
  )
  const typeColor = DAY_TYPE_COLORS[currentType]
  // The day's controls: on a computer in the heading, on the phone the first row of the scrolled content (D848, T4472).
  const typeButton = (
    <button
      type="button"
      className={cx('inline-flex h-[26px] items-center rounded border px-2 text-[12.5px]', !compact && 'ml-2')}
      style={{ background: blockFill(typeColor, theme, brightness), borderColor: categoryStrong(typeColor, theme) }}
      onClick={() => setDialog('type')}
      data-testid="day-type"
    >
      {DAY_TYPE_NAMES[currentType]}
    </button>
  )
  // D1113: „Wstałem teraz” beside the wake, in the morning it stands for. On the phone it takes the place of the word „pobudka” (the axis says it at its
  // line, the field keeps its name for the reader), so the row stays one and the axis loses nothing (D898, D1036).
  const woke = useWokeNow(model, isToday)
  const wokeButton = woke && <WokeNowButton model={model} offer={woke} />
  const wakeField = (
    <label className={cx('flex items-center gap-1.5 text-[12px] text-muted', !compact && 'ml-2')}>
      {!(compact && woke) && 'pobudka'}
      <TimeField
        value={model.ctx.wakeMin}
        range={RANGES.wakeMin}
        onCommit={(v) => void setDayWake([date], () => raw, v === model.snapshot.wakeMin && !model.dayFile?.wakeMin ? null : v, { [date]: { snapshot: model.snapshot, keep: begunIds(model.state.facts) } })}
        shellClassName="w-[76px]"
        aria-label="Pobudka tego dnia"
        data-testid="day-wake"
      />
    </label>
  )
  const notes = isToday && (
    <div className={cx('flex flex-wrap items-center gap-x-3', dense && !woke ? 'min-w-0 flex-[1_1_7rem]' : 'basis-full', dense && 'empty:hidden')} data-testid="day-head-notes">
      <GameLine />
      <PeersFreshness />
    </div>
  )
  const addBlock = (
    <button type="button" className="btn h-[26px] border-accent bg-accent font-medium text-on-accent" onClick={newHere} data-testid="day-add">
      + Blok
    </button>
  )
  const dayMenu = (
    <DayMenu
      items={[
        // D958: the phone's day has no empty strip of all-day events – the new one is added here.
        ...(compact ? [{ label: '+ Wydarzenie całodniowe', onPick: () => askAllDay(date), testId: 'day-allday-add' }] : []),
        // D1118: the same entries as the right button on the day in every view (N15, D615: also „Zapisz jako szablon / rutynę…”).
        ...ofDay.entriesOf(model)
      ]}
    />
  )
  // ‹ date › and the way back – the phone's row has them borderless (D898), a computer's as ever.
  const dayNav = (
    <>
      {/* A day opened from „Tydzień” or the calendar (D2, UX8): back to it, where it was. */}
      {from && (
        <button type="button" className={cx('btn', compact ? 'h-[32px] shrink-0 px-2' : 'h-[26px]', dense && 'mr-1.5')} onClick={() => navigate(from)} data-testid="day-back">
          {from === 'week' ? '← Tydzień' : '← Kalendarz'}
        </button>
      )}
      <button type="button" className={compact ? PHONE_ROW_BUTTON : 'btn h-[26px] px-2'} onClick={() => openDay(addDays(date, -1))} aria-label="Poprzedni dzień" data-testid="day-prev">
        ‹
      </button>
      <DayTitle compact={compact} isToday={isToday} onToday={() => openDay(null)} shorter={dayTitleShorter(date, isToday)}>
        {`${isToday ? 'Dziś, ' : ''}${WEEKDAY_NAMES[weekday(date) - 1]} ${plDate(date)}`}
      </DayTitle>
      <button type="button" className={compact ? PHONE_ROW_BUTTON : 'btn h-[26px] px-2'} onClick={() => openDay(addDays(date, 1))} aria-label="Następny dzień" data-testid="day-next">
        ›
      </button>
    </>
  )
  return (
    <div className={cx('flex min-h-0 flex-1 flex-col', caseDrag?.copy && '[&_*]:cursor-copy!')} data-testid="today">
      {/* The phone (D848, D898): one fixed row „‹ date › [⌃] ⋯” – no „Dziś” (the bottom menu is it); the type, the wake and „+ Blok” scroll with the content. */}
      {compact ? (
        <PhoneDayRow menu={dayMenu}>{dayNav}</PhoneDayRow>
      ) : (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line px-4 py-2" onContextMenu={menuBind((at) => ofDay.open([date], at)).onContextMenu} data-testid="day-head">
          {dayNav}
          {/* One rule of „dziś” on every screen of periods (D6): always there, off where you already are. */}
          <button type="button" className="btn h-[26px]" disabled={isToday} onClick={() => openDay(null)} data-testid="day-today">
            Dziś
          </button>
          {typeButton}
          {wakeField}
          {wokeButton}
          {isToday && (
            <>
              <GameLine />
              <PeersFreshness />
            </>
          )}
          <span className="flex-1" />
          {addBlock}
          {dayMenu}
        </div>
      )}
      <div className={cx('flex min-h-0 flex-1', (compact || (narrowWindow && block != null)) && 'relative')}>
        <div className="min-w-0 flex-1 overflow-y-auto" ref={scrollRef} data-testid="day-scroll">
          {/* D898: „Gęsta” – 8 px between the rows and 10 px over the first (the sides stay 16 px: the pools' tab and its hit area are counted on them, T4499). */}
          <div className={cx('flex flex-col', dense ? 'gap-2 px-4 pt-2.5 pb-3' : 'gap-3 p-4')} data-testid="day-column">
            {compact && (
              // Dense: 1 px more under the row, so the reach of its buttons (7 px, `phone.css`) does not lie under that of the card's heading below it.
              <div className={cx('flex flex-wrap items-center', dense ? 'gap-x-2 gap-y-3.5 pb-px' : 'gap-x-3 gap-y-2')} data-testid="day-controls">
                {typeButton}
                {wakeField}
                {wokeButton}
                {dense ? (
                  // The notes stand between the wake and „+ Blok” in the one row; they go under only when they do not fit (their own words wrap, not the row's).
                  // Beside „Wstałem teraz” there is no room: they stand under the row, „+ Blok” keeps its place.
                  <>
                    {!woke && notes}
                    <span className="ml-auto flex">{addBlock}</span>
                    {woke && notes}
                  </>
                ) : (
                  <>
                    <span className="flex-1" />
                    {addBlock}
                    {notes}
                  </>
                )}
              </div>
            )}
            <AllDayLines page="today" />
            {lateWake && lateShown && <LateWakeCard model={model} lw={lateWake} names={names} />}
            {isToday && <MorningPlan model={model} names={names} anchor={morningRef} />}
            {ritual && (
              <div ref={ritualRef} data-prompt-card="true">
                <RitualPanel key={date} model={model} names={names} onClosed={isToday ? undefined : () => openDay(null)} />
              </div>
            )}
            {model.data.unknown && (
              <p className="rounded border border-rose/40 bg-rose-soft px-3 py-2 text-[12.5px]" data-testid="day-unknown">
                Plik tego dnia jest teraz nieczytelny (OneDrive może go jeszcze pobierać) – jego zmian nie widać, a zmiany tego dnia zapiszesz, gdy da się go odczytać.
              </p>
            )}
            {!model.data.complete && !model.data.unknown && <p className="text-[12px] text-rose">Nie wszystkie logi tego dnia dało się teraz odczytać – dzień może być niepełny.</p>}
            <CalendarChips hiddenCount={axisItems.hiddenCount + hiddenEvents} />
            {/* D1030 (T5720): „Teraz · Do końca pracy · Najniższa prognoza” – today, a computer (the phone has its bar at the top). */}
            {isToday && !compact && axis.markers.some((m) => m.now) && (
              <NowStrip view={nowStripOf(model, axis.items, axis.markers.find((m) => m.now)!.at, course, (id) => { const b = plan.find((x) => x.id === id); return b ? blockName(b, names) : '' })} />
            )}
            {/* D1031 (T5710): the bands B+ – the four pools now, after work and at the end of the day, their course on a hover or a tap, the moment of the axis' pointer. */}
            {course && !topAway && <EnergyBands course={course} items={axis.items} rootRef={bandsRef} />}
            {/* The phone (T4760): the budget's line on its own row, the whole width, the buttons under it at the right – beside them it was a narrow column. */}
            {/* D898 („Gęsta”), D978: the budget's short words (`PhoneSummary` – a tap says the whole sentences; one line, two beside „Potwierdź (N)”) and „Potwierdź (N)” in one row;
                the „?” of the legend is the letters G E B C over the lanes (`EnergyLanes legend`) – the legend itself a row under this one. */}
            <div className={cx('relative', compact ? (dense ? 'flex flex-wrap items-start justify-between gap-x-2 gap-y-1' : 'flex flex-col gap-2') : 'flex items-center justify-between gap-3')} data-testid="day-summary-row">
              {compact ? (
                // `min-w-[12rem]`: narrower than that the line would take three lines – the button goes under it instead (a screen of 320 px, a text of 130 %).
                <div className={cx('min-w-0 flex-1', dense && 'min-w-[12rem]')}>
                  <DaySummary model={model} />
                </div>
              ) : (
                <DaySummary model={model} />
              )}
              {compact ? (
                // D655, D664: „Potwierdź minione wg planu (N)” – only while today has blocks of the plan assumed before now.
                confirmable.length > 0 && (
                  <div className={cx('flex shrink-0 items-start', dense ? 'ml-auto' : 'self-end')}>
                    <ConfirmPast model={model} names={names} offered={confirmable} />
                  </div>
                )
              ) : (
                (confirmable.length > 0 || lanesShown) && (
                  // Shrinkable as the legend alone was (its open words wrap to the row – never wider than the page); the button keeps its words.
                  <div className="flex items-start gap-2">
                    {confirmable.length > 0 && <ConfirmPast model={model} names={names} offered={confirmable} />}
                    {/* D563 P10: the legend of the energy folded under „?”; D1032 – only with the lanes it explains. */}
                    {lanesShown && <EnergyLegendHelp reserve={axis.energy!.reserve} />}
                  </div>
                )
              )}
            </div>
            {/* The letters that open it are over the lanes – with the pools away (or the lanes off, D1032) they are gone, so is the legend. */}
            {compact && !poolsAway && lanesShown && <EnergyLegendRow reserve={axis.energy!.reserve} />}
            <GroupLine view="today" />
            {/* D708: „Nachodzi na „X” · Przesuń resztę o N min”, „Bufor po „X” · Wstaw” – only on a click. */}
            <RigidLines model={model} seen={raw} isToday={isToday} ahead={pushes} nameOf={(b) => blockName(b, names)} />
            {group.line}
            {/* The all-day events of the day (D405), over the axis' column – the hours' column on the left stays empty. */}
            <AllDayBar key={date} dates={[date]} page="today" today={today} axisPx={46} endPx={lanesShown ? (poolsAway ? POOLS_GUTTER : lanesWidth) : 0} />
            <Timeline
              items={axisItems.items}
              extent={items}
              onAttachDrop={(id, dt) => {
                const owner = ownerToAdd(model.ctx.plan.find((b) => b.id === id) ?? null, dayPlace)
                if (owner) void attachTransfer(owner, dt)
              }}
              // D501: the window of the cost on a tile – one path with „3 dni” and „Tydzień” (a block of a series not begun asks its scope as
              // the panel does, once a window; a begun block costs so from now on).
              energyTrial={energyTrial}
              // N20's hint of the tile at the cause, N3's proposal in it (T2961): the same proposal and action as the side panel's line.
              reserveAction={(id, cause) => <RegenHereHint model={model} names={names} past={date < today} dayKey={dayKey} id={id} cause={cause} />}
              onCosts={(id, costs, ask) => saveTileCosts({ date, blockId: id, names, ofSeries: plan.find((x) => x.id === id)?.origin === 'series' }, costs, { ask })}
              onNoEnergy={(id, on, ask) => saveTileNoEnergy({ date, blockId: id, names, ofSeries: plan.find((x) => x.id === id)?.origin === 'series' }, on, { ask })}
              // D1055 (T6016): the tile's note of a start by itself – „Nie zaczynaj” as the bar's line, with „Cofnij” (today only: the note is today's).
              onSelfStart={
                isToday
                  ? (id, skipped) => {
                      const b = plan.find((x) => x.id === id)
                      void skipSelfStart(date, id, b ? blockName(b, names) : 'Blok', skipped)
                    }
                  : undefined
              }
              // D640, D649: the source of a block's cost – „Zapisz na stałe w <źródło>” in its window (the nearest by D512; a template – the version of this day, from it on).
              costSource={(id) => tileSource(plan.find((x) => x.id === id), date, today, { templates, routines, rd })}
              // D735 p. 3: „Pokaż na skali” – the block of this day (a block of a series too: its own cost of this day).
              costScale={(id) => {
                const b = plan.find((x) => x.id === id)
                return b ? blockScale({ where: 'day', ref: date, version: null, block: b, named: b, names }) : undefined
              }}
              // D656: the mark „zmieniony” – the tile's cost (a template's block: also its length) is not its source's.
              costChanged={(id) => changedOf.get(id)}
              rename={rename}
              markers={axis.markers}
              energy={axis.energy}
              cutoffs={axis.cutoffs}
              // The draft the plan has already (T6905): its tile is the block's.
              selected={draft ? (storedIn ? draft.id : null) : selected}
              marked={group.marked}
              onContext={group.onContext}
              onSelect={(id, mods) => {
                // D527: Ctrl and Shift only select (the panel stays as it is); a plain click opens the block.
                if (!group.onSelect(id, mods)) return
                // A new block not saved yet is saved first (D461: another block opens in the panel).
                openHere(id)
              }}
              onCreate={create}
              // D496: a bare click on the axis makes no draft – only a drag over it does.
              clickCreates={false}
              // D952, D953 b: „+ Blok 9:15” – the column of hours (both), the phone's tap of an empty place of the axis; not in the pick mode („Zaznacz”).
              offer={group.picking ? undefined : { axis: compact, pick: offerPick, scope: date }}
              // D513: dropped with Ctrl held – a copy at that hour, the original where it is (today and later), pushing apart as a new block.
              onCopy={date >= today ? copyHere : undefined}
              copyDenied={copyDeniedAt}
              // D531: a selected block of two and more drags the group – the same difference for each (with Ctrl – its copy), today and later.
              groupDrag={
                date >= today
                  ? {
                      has: (id) => group.sel.count >= 2 && group.sel.isSelected(id),
                      preview: (_id, minutes, copy) => dragPreview(model, group.sel.selected, minutes, today, { copy, axis: isToday ? 'forecast' : 'plan' }),
                      drop: (_id, minutes, copy) => void dragDayGroup({ view: 'today', keys: group.sel.selected.map((id) => ({ date, id })), delta: { days: 0, minutes }, copy })
                    }
                  : undefined
              }
              // D1117: Shift held – the rest of the day goes with the block (or the selection) by the same minutes, as „Przesuń resztę dnia o…”.
              restDrag={
                date >= today
                  ? {
                      has: (id) => restGrabs(model, restIds(id), today),
                      preview: (id, minutes) => restDragPreview(model, restIds(id), minutes, today, isToday ? 'forecast' : 'plan'),
                      drop: (id, minutes) => {
                        // D706: a block gone by – to now or later only, as its own move.
                        const tile = axis.items.find((i) => i.id === id)
                        if (tile?.ahead && !aheadDropOk(tile.startMin + minutes, ownLogicalMinuteOf(date, Date.now()))) return false
                        void dropRest('today', [{ date, ids: restIds(id) }], minutes)
                      }
                    }
                  : undefined
              }
              // D305: the dragged block's planned start, as an edit of the day – today and later (a day gone is history);
              // D367: with the blocks it pushes apart.
              onMove={
                date >= today
                  ? (id, startMin) => {
                      // D706: a block gone by – to now or later only.
                      if (axis.items.find((i) => i.id === id)?.ahead) return moveAhead(id, startMin)
                      const c = dragChange(model, id, { startMin, endMin: startMin }, null, { startMin, endMin: startMin }, pushes)
                      if (c) void saveMove(c)
                    }
                  : undefined
              }
              // D365: an edge dragged – the length as the field „Długość” saves it (the top edge: its start with it); D367:
              // with the blocks it pushes apart.
              onResize={
                date >= today
                  ? (id, span, edge, shown) => {
                      const item = axis.items.find((i) => i.id === id)
                      const c = movableChange(id, span, edge, shown)
                      if (c) {
                        void saveMove(c, true)
                        return span
                      }
                      // A running block: no change of its plan – the timer moves its end (D365), counted at the drop.
                      if (item?.resize === 'end' && edge === 'end') {
                        const now = resizePreview(model.ctx, model.state, id, span.endMin, Date.now())
                        const to = resizeToSend(now)
                        const asked = resizeAsked(span, now)
                        if (now && to != null && asked) void dropRunning(id, now, to)
                        return asked
                      }
                      return false
                    }
                  : undefined
              }
              resizeNote={resizeNote}
              edgeLimits={edgeLimits}
              // D386: a block of work dragged onto a buffer of decompression – the warning while it is held.
              // D367: while a block is dragged, the blocks it pushes apart at their new places.
              pushPreview={pushes ? (id, span, edge, shown, copy) => pushedSpans(model, copy ? copyChange(id, span.startMin) : movableChange(id, span, edge, shown), isToday ? 'forecast' : 'plan') : undefined}
              // D492: a block dropped onto another one stands beside it (today and later – a day gone is history).
              parallelPreview={pushes ? (id, target) => parallelHint(model, ontoChange(id, target), ontoShown(id), isToday ? 'forecast' : 'plan') : undefined}
              onParallel={
                pushes
                  ? (id, target) => {
                      const c = ontoChange(id, target)
                      if (!c || c === 'same') return false
                      const span = parallelHint(model, c, ontoShown(id), isToday ? 'forecast' : 'plan')?.span
                      void saveParallel(date, raw, plan, c, openId, liesOf(c))
                      return span ?? { startMin: c.block.startMin ?? 0, endMin: (c.block.startMin ?? 0) + c.block.durationMin }
                    }
                  : undefined
              }
              // D720: grabbed by the right half of its tile and dropped onto another block – the two swap places (today and later).
              swapPreview={
                pushes
                  ? (id, target) => {
                      const s = swapOf(id, target)
                      return s ? { text: s.text, span: s.span } : null
                    }
                  : undefined
              }
              onSwap={
                pushes
                  ? (id, target) => {
                      const s = swapOf(id, target)
                      if (!s) return false
                      // D706 (T3454): a begun block gone by among them – what they lie on counted on the day without its run; its run leaves the day after the save.
                      const counted = s.begun ? { ctx: model.ctx, state: withoutRun(model.state, s.begun) } : model
                      void saveSwap(date, raw, plan, s.c, { other: s.other, names: s.names }, openId, liesOf(s.c, counted, [target]), s.begun)
                      return s.span
                    }
                  : undefined
              }
              attached={
                pending
                  ? {
                      id: pending.id,
                      endMin: pending.endMin,
                      seq: pending.seq,
                      node: (
                        <div className="flex items-center gap-2 rounded border border-line bg-panel px-2 py-1 text-[11.5px] text-fg" data-testid="resize-confirm">
                          <span data-testid="resize-confirm-text">{pending.text}</span>
                          <button type="button" className="btn btn-accent" onClick={() => void confirmResize()} data-testid="resize-confirm-yes">
                            Potwierdź
                          </button>
                          <button type="button" className="btn" onClick={() => setPending(null)} data-testid="resize-confirm-no">
                            Anuluj
                          </button>
                        </div>
                      )
                    }
                  : null
              }
              ghost={ghost}
              draft={draftTile(storedIn ? null : draft, names)}
              from={axis.from}
              to={axis.to}
              energyPanel={compact ? (lanes) => (poolsAway ? <PoolsGutter /> : <PoolsPanel>{lanes}</PoolsPanel>) : undefined}
              // D1032: the lanes of 1.24 only with „Pasy energii przy osi” on.
              lanes={lanesOn}
              // D1030: the tile of the block running in front – on the accent's soft ground.
              current={isToday ? blockNow.front : null}
              // D1031 (T5715–T5718): the mouse over the axis, a finger held on a tile – the bands show that moment; the dashed line where it is.
              cursor={course ? { onMove: setAxisCursor, line: (y) => <AxisCursorLine y={y} items={axis.items} /> } : undefined}
              past={pastEdit.axis}
              // D973, D978, D1020: the phone's tiles – the name first, the groups of blocks at once, „teraz” in the hours' column.
              phone={compact}
              // D1020, D1025: what runs now – „trwa” in a group's row, „Na pierwszy plan” for a block running in the background of the group in front.
              runs={compact ? phoneRuns : undefined}
              // D1011 (UX-PC-17): a computer's axis – one stop of Tab, ↑ / ↓ between the blocks.
              arrowKeys={!compact}
            />
            {compact && side}
          </div>
        </div>
        {/* D1036 (T5726): a block held on the phone while the bands are away – the pools at its end in a row over the axis, for the time of the hold. */}
        {compact && course && <HeldPoolsRow course={course} items={axis.items} view={scrollRef} bands={bandsRef} />}
        <CompactPanel compact={compact} open={block != null} onClose={closePanel} footer={sheetFooter} onMore={block && !draft ? () => group.onContext(block.id, { x: 0, y: 0 }) : undefined}>
        {block ? (
          <PanelOverlay on={narrowWindow && !compact}>
          <BlockEditor
            key={block.id}
            day={date}
            sayRefusals
            block={panelBlock!}
            plan={plan}
            // D662 (T3098): a new block and a block of your own are defined here – one of a template, a series or a layer has its length from there.
            lengthByChoice={lengthByChoiceOf(block, draft ? (stored ?? {}) : null, rangedId.current ?? (stored?.date === date && stored.ranged ? stored.block.id : null))}
            names={names}
            computers={view.computers}
            // D1120: a new block – the ones added before are offered under „Nazwa”.
            suggest={draft ? { lengthYours: stored?.ranged === true } : undefined}
            onChange={(patch) => notePanelSave(panelSave, block.id, changeBlock(block, patch, draft != null)) as Promise<SaveAnswer>}
            onEnd={!draft && isAddedPast(block.id) ? (endMin) => void pastEdit.acts.hours(block.id, { endMin }) : undefined}
            // N6 (T2933): a block begun (running, paused, over) has no hint of its length from the history.
            begun={started}
            past={blockPast ? <PastFields past={blockPast} skipped={(m) => skippedHourOf(date, m)} onHours={(h) => void pastEdit.acts.hours(block.id, h)} /> : undefined}
            // D1078: the scope of the series held for the panel – „Zmieniasz: tylko ten dzień · zmień”.
            scopeNote={!draft && block.origin === 'series' ? <PanelScopeLine scope={stepsScope.shown} onChange={() => (stepsScope.of(block.id).current = null)} /> : undefined}
            // D3, D8, D563 P10: what the side panel says of the day stands in the panel of the block, which replaces it – the warnings and a routine waiting.
            dayNotes={<BlockDayNotes model={model} names={names} today={today} onShow={closePanel} openId={block.id} />}
            // D649: a block of a template whose length on this day is not the template's – „Zapisz długość na stałe w szablonie „X””.
            lengthSource={draft || date < today ? undefined : lengthSourceOf(block)}
            // D1119: a block of a template at another hour than the template's – „Zapisz godzinę na stałe w szablonie „X” od …”.
            hourSource={permanentButtons(['hour'])}
            // „Zamknij” leaves a new block – saved as it stands, a bare click of the axis untouched thrown away (D461, T1045); Esc
            // throws away only an untouched one whose save has not started, any other it leaves as „Zamknij” does (T1080).
            onClose={closePanel}
            onEscape={draft ? () => (escapeDraft(firstSave.of(draft.id) != null, touchedNow(draft.id)) === 'discard' ? setDraft(null) : closePanel()) : undefined}
            // D642: its end where the forecast puts it („ok. HH:MM”); its start where the axis draws it (UX1 – the switch to „o godzinie” leaves it there).
            forecastEnd={panelPlace(axis.items, block.id)?.end}
            forecastStart={panelPlace(axis.items, block.id)?.start}
            inSeries={!draft && block.origin === 'series'}
            // D430, D431, D461: „+ Blok” (Ctrl+N, a range on the axis, „Więcej” of „Tydzień”) – the cursor in „Nazwa”, Enter there
            // saves the block with the name just typed (the draft of this render does not have it yet; a name that was changed
            // is committed by the blur and has started the save already). A save running: the cursor stays in the field (T1028).
            newBlock={draft ? { add: (name) => (firstSave.of(draft.id) ? false : void changeBlock(draft, { name }, true)), discards: escapeDraft(firstSave.of(draft.id) != null, stored?.touched ?? false) === 'discard', ...(compact ? { onAdd: () => void addDraft(), onDiscard: discardDraft, saving: adding || firstRunning, dropsUntouched: stored?.plus === true } : {}) } : undefined}
            steps={
              <StepsEditor
                // T6884: a new block shows its own list, the one its changes are laid on; a saved one without a list of its own – its routine's.
                steps={routinesOn ? (routineList?.steps ?? block.steps) : stepsBesideRoutine(block, routines, model.dayFile?.routineSteps)}
                lengthMin={panelBlock!.durationMin}
                ticks={!draft}
                onTick={(id, done) => tickStep(block, id, done)}
                onOp={(op) => changeSteps(block, op, draft != null, routineList != null)}
                removeAsks={() => stepsAskScope({ date, series, scope: stepsScope.of(block.id) }, block, draft != null, routineList != null)}
                // D479; a list „na gorsze dni” the day keeps after the routine lost that version can go back to „zwykła” (T1116); a
                // routine removed – no switch (T1124).
                aside={routinesOn && routineVersionShown(routineList) ? <RoutineVersionPick version={routineList.version} onPick={(v) => void pickRoutineVersion(date, block, v, raw)} /> : undefined}
              />
            }
            place={draft ? undefined : dayPlace}
            repeat={
              draft ? undefined : blockMayRepeat(block) ? (
                <BlockSeries block={block} date={date} today={today} name={blockName(block, names)} onCreated={(id) => (follow.current = { from: block.id, to: seriesBlockId(date, id) })} />
              ) : repeatNote(block) ? (
                <RepeatNote text={repeatNote(block)!} />
              ) : undefined
            }
            actions={
              draft ? undefined : (
                <>
                  {/* D911: „Jak poszło?” of a block that ran and ended (a day not frozen, the energy module on) – a row of its own. */}
                  <BlockFelt model={model} id={block.id} date={date} />
                  {/* D666, D670: „Skończyłem: <nazwa>” of the block in front, „Odbył się wg planu” of one gone by not begun (today only). */}
                  <BlockNowActions now={blockNow} id={block.id} name={blockName(block, names)} date={date} noFinish={mainAction?.kind === 'finish'} />
                  {blockPast && <PastButtons onOff={() => void pastEdit.acts.off(block.id)} onElse={(at) => pastEdit.askInstead(block.id, blockPast, at)} />}
                  {/* D966: on the phone the sheet's footer has „Start” / „Wznów” when the menu would (a paused one the bar would not resume keeps it here). */}
                  {isToday && canStart(model, block.id) && !mainAction && (
                    <button type="button" className="btn btn-accent" onClick={() => void startBlock(model, block)} data-testid="block-timer-start">
                      {started ? RESUME_LABEL : 'Start'}
                    </button>
                  )}
                  {/* D966: on the phone „Przenieś na dzień…” stands in the sheet's footer. */}
                  {!compact && (
                    <button type="button" className="btn" onClick={() => setDialog({ move: block })} data-testid="block-move">
                      Przenieś na…
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn"
                    onClick={() => void removeBlock(block)}
                    data-testid="block-remove"
                  >
                    {cancelWord ? 'Odwołaj na ten dzień' : 'Usuń'}
                  </button>
                  {/* D1119: the same for good – a block of yours into the day's template, the template's block out of it; one with a source of its own – where it is changed. */}
                  {permanentButtons(['add', 'cancel'])}
                  {permanent && <PermanentNote judged={permanent} />}
                </>
              )
            }
          />
          </PanelOverlay>
        ) : compact ? null : sideAway ? (
          <DayRail model={model} routines={isToday} past={date < today} />
        ) : (
          <SideFrame>{side}</SideFrame>
        )}
        </CompactPanel>
      </div>
      {exchange && (
        <ExchangeDialog
          model={model}
          names={names}
          block={exchange.block}
          proposal={exchange.proposal}
          onClose={(added) => {
            setExchange(null)
            if (added) {
              rememberNewBlockCategory(exchange.block.categoryId)
              setDraft(null)
              setSelected(added)
            }
          }}
        />
      )}
      {dialog === 'type' && <TypeChangeDialog model={model} names={names} isToday={isToday} onClose={() => setDialog(null)} />}
      {ofDay.node}
      {dialog && typeof dialog === 'object' && <MoveDialog model={model} block={dialog.move} names={names} today={today} onClose={() => setDialog(null)} />}
      {group.overlay}
      {pastEdit.overlay}
    </div>
  )
}

/**
 * D1010: the block's panel of a computer's narrow window – over the right part of the axis (the row of the axis and the panel is `relative`), with a shadow on its
 * left edge; above the axis' tiles and bars. Closed as the column was (the panel's „Zamknij”, Esc, a click away of a new block). `on` false – the panel as it is:
 * on a computer in the gutter of the panel „Dzień” (UX1.4 – the axis keeps its width), on the phone as the sheet's content.
 */
function PanelOverlay({ on, children }: { on: boolean; children: ReactNode }) {
  const compact = useContext(CompactContext)
  if (!on) return compact ? <>{children}</> : <BlockPanelFrame>{children}</BlockPanelFrame>
  return (
    <div className="absolute inset-y-0 right-0 z-40 flex border-l border-line" data-testid="block-panel-overlay">
      {children}
    </div>
  )
}

interface SheetFooterProps {
  /** The block of the sheet (its id): the hold of its main action is its own (T5307, T5315). */
  block: string
  main: { kind: 'finish' | 'resume' | 'start'; label: string } | null
  seen: readonly unknown[]
  onMain: () => Promise<boolean>
  /** D1101: „Na jutro” – left out when the block cannot go there. */
  onTomorrow?: () => Promise<boolean>
  onMove: () => void
}

/**
 * D966: the phone's sheet footer of a block of the plan – its main action (`main`: the menu's words and conditions, `blockMainAction`) and
 * „Przenieś na dzień…”. T5291: the main action one at a time – a second tap while the timer's click runs does nothing; done (`onMain` true) it
 * holds till the day is read again (`useHeldBusy` – `DayModel.data`, D949, T5224): the button stands on the day as it was until then.
 * T5307, T5315 (review r3, r4): the hold is the block's (`useHeldBusy(seen, block)`) – the sheet of another block (the same read of the day) is free,
 * back on the held one – held still; one footer for every block (no new one per block: the hold would go with it).
 */
export function SheetFooter({ block, main, seen, onMain, onTomorrow, onMove }: SheetFooterProps) {
  const [busy, run] = useHeldBusy(seen, block)
  return (
    <>
      {main && (
        <button
          type="button"
          className="btn btn-accent min-w-0 flex-1 truncate"
          title={main.label}
          disabled={busy}
          onClick={() => void run(onMain)}
          data-testid={main.kind === 'finish' ? 'block-finish' : 'block-timer-start'}
        >
          {main.label}
        </button>
      )}
      {onTomorrow && (
        <button type="button" className={cx('btn shrink-0', !main && 'ml-auto')} disabled={busy} onClick={() => void run(onTomorrow)} data-testid="block-tomorrow">
          {TOMORROW_LABEL}
        </button>
      )}
      {/* Beside „Na jutro” the shorter words: three buttons in a phone's row. */}
      <button type="button" className={cx('btn shrink-0', !main && !onTomorrow && 'ml-auto')} title="Przenieś na dzień…" onClick={onMove} data-testid="block-move">
        {onTomorrow ? 'Inny dzień…' : 'Przenieś na dzień…'}
      </button>
    </>
  )
}

/**
 * The panel beside the axis (TEL3): on a computer as it is; on the phone (`CompactContext`) the block's panel as a sheet from the bottom
 * (TEL4, D813) over the axis – closed by „×”, a drag of its top edge down, a tap on the dark backdrop or Esc; the day's side panel is the
 * folded „Dzień” under the axis (`SidePanel compact`), not here.
 */
export function CompactPanel({
  compact,
  open,
  onClose,
  footer,
  onMore,
  children
}: {
  compact: boolean
  open: boolean
  onClose: () => void | Promise<boolean>
  /** D966: the sheet's footer – the block's main action and „Przenieś na dzień…” (a block of the plan; a draft has its own „Dodaj” / „Odrzuć”). */
  footer?: ReactNode
  /** D966: „⋯” of the sheet's header – the same menu a hold of the tile opens; left out – none. */
  onMore?: () => void
  children: ReactNode
}) {
  if (!compact) return <>{children}</>
  return open ? (
    <BlockSheet onClose={onClose} footer={footer} onMore={onMore}>
      {children}
    </BlockSheet>
  ) : null
}

/**
 * `onClose` may answer later whether the sheet really closed (false – the draft asks or the save was refused: the panel stays, so does the sheet –
 * a dragged one goes back, `useSheetDrag`). The class of the entry's animation stays whole time (put back after a drag it would play again – a blink); the way
 * back is a transition.
 */
function BlockSheet({ onClose, footer, onMore, children }: { onClose: () => void | Promise<boolean>; footer?: ReactNode; onMore?: () => void; children: ReactNode }) {
  const drag = useSheetDrag(onClose)
  // D1007 (UX-TEL-14): a named modal dialog for a screen reader – the focus comes in, circles in it and goes back (`useDialogFocus`).
  const box = useRef<HTMLDivElement>(null)
  useDialogFocus(box)
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end" data-testid="phone-block-sheet">
      {/* D981: the press commits the active field as a closing's (the blur of the press would be before the click) – a refusal in it is said. */}
      {/* T5751: the veil of a sheet – `.scrim` (a tint of the text in the light mode, of the ground in the dark one), no black. */}
      <div className="absolute inset-0 scrim" onPointerDown={() => closingCommit()} onClick={onClose} data-testid="phone-sheet-backdrop" />
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Panel bloku"
        className={cx('relative flex max-h-[90%] flex-col rounded-t-xl border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] outline-none animate-slide-up transition-transform duration-150')}
        style={drag.style}
        {...{ [BARE_DIALOG]: '' }}
        data-phone-sheet=""
      >
        <div className="flex shrink-0 items-center">
          {/* The grip: a drag of it down closes the sheet (a touch of the screen, no scrolling of the page under it). */}
          <div className="flex h-[44px] flex-1 touch-none items-center justify-center" {...drag.grip} data-testid="phone-sheet-grip">
            <span className="h-[5px] w-10 rounded-full bg-line-strong" />
          </div>
          {/* D966: „⋯” – the block's menu (the hold's), at the thumb's corner beside „×”. */}
          {onMore && (
            <button type="button" className="flex h-[44px] w-[52px] shrink-0 items-center justify-center text-[22px] leading-none text-muted" aria-label="Więcej działań" aria-haspopup="menu" onClick={onMore} data-testid="phone-sheet-more">
              ⋯
            </button>
          )}
          <button type="button" className="flex h-[44px] w-[52px] shrink-0 items-center justify-center text-[22px] leading-none text-muted" aria-label="Zamknij" onPointerDown={() => closingCommit()} onClick={onClose} data-testid="phone-sheet-close">
            ×
          </button>
        </div>
        <div className="flex min-h-0 flex-1 [&>aside]:min-h-0 [&>aside]:w-full [&>aside]:border-l-0 [&>aside]:bg-transparent [&_[data-testid=block-editor-close]]:hidden" data-testid="phone-block-panel">
          {children}
        </div>
        {/* D966: the footer stays under the panel's scrolling content – a row of its own, never over its last fields. */}
        {footer && (
          <div className="flex shrink-0 items-center gap-2 border-t border-line px-3 py-2" data-testid="phone-sheet-footer">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}

/** The full heading without its „Dziś, ” (the short form of today keeps „Dziś”): what the short form lacks. */
const fullHeading = (full: string, isToday: boolean): string => (isToday && full.startsWith('Dziś, ') ? full.slice('Dziś, '.length) : full)

/**
 * The day's date in its heading. The phone (D895, T4651): a button – a tap brings today back (the heading has no „Dziś”, D848; the
 * „Dziś” tab tapped again does it too); on today's day it does nothing. D898: 14.5 px, as wide as its text – the room after „›” is the row's
 * (its double tap, D900). A computer: the text, „Dziś” is its own button.
 */
export function DayTitle({ compact, isToday, onToday, shorter, children }: { compact: boolean; isToday: boolean; onToday: () => void; /** D1005: the phone's shorter texts of the heading, the longer first – the first that fits the row is shown (the full `children` is tried first). */ shorter?: readonly string[]; children: ReactNode }) {
  const [level, setLevel] = useState(0)
  const text = useRef<HTMLSpanElement>(null)
  const forms = typeof children === 'string' && shorter?.length ? [children, ...shorter] : null
  const shown = forms ? forms[Math.min(level, forms.length - 1)]! : children
  // D1005: a heading the row cannot hold whole is not cut – the next, shorter form comes (the row's width changing – a „Rozmiar tekstu”, a turn – starts again from the full one).
  useLayoutEffect(() => {
    const el = text.current
    if (!forms || !el) return
    if (el.scrollWidth > el.clientWidth + 1 && level < forms.length - 1) setLevel(level + 1)
  })
  useEffect(() => {
    const row = text.current?.closest<HTMLElement>('[data-testid="day-head"]')
    if (!forms || !row || typeof ResizeObserver === 'undefined') return
    let width = row.clientWidth
    const watch = new ResizeObserver(() => {
      if (row.clientWidth !== width) {
        width = row.clientWidth
        setLevel(0)
      }
    })
    watch.observe(row)
    return () => watch.disconnect()
  }, [forms != null])
  // A new day or another text starts from the full form (not at the mount: that one would undo the first step of the layout effect).
  const full = typeof children === 'string' ? children : ''
  const seen = useRef(full)
  useEffect(() => {
    if (seen.current === full) return
    seen.current = full
    setLevel(0)
  }, [full])
  if (!compact)
    return (
      <span className="min-w-[210px] text-center text-[14px] font-medium" data-testid="day-title">
        {children}
      </span>
    )
  return (
    <button
      type="button"
      className="h-[32px] min-w-0 px-1 text-center text-[14.5px] font-medium disabled:cursor-default"
      disabled={isToday}
      onClick={onToday}
      aria-description={isToday ? undefined : 'Dotknij – wrócisz do dziś'}
      data-testid="day-title"
    >
      {/* Cut inside the button, not by it: its area of 44 pt is a pseudo-element, which its own `overflow: hidden` would clip. */}
      <span ref={text} className="block truncate" data-testid="day-title-text">
        {shown}
      </span>
      {/* A shortened form („6.12”): the name for a screen reader begins with what is seen (the voice control's „dotknij Dziś 6.12”, WCAG 2.5.3) and goes on with what the short form lacks – the full heading
          without its „Dziś, ” („Dziś 6.12, niedziela 06.12.2026”; „6.12, sobota 05.12.2026”). */}
      {forms && shown !== forms[0] && <span className="sr-only">{`, ${fullHeading(forms[0]!, isToday)}`}</span>}
    </button>
  )
}

/** The phone's hints (TEL4): no dragging of a sprawa or a range over the axis there (TEL6) – „+ Blok” and „Zaplanuj”. */
export const COMPACT_AXIS_HINT = 'Nowy blok: „+ Blok” na początku planu dnia.'
/** D1001: the phone's empty „Dziś” says how to add the first block (the tap of the axis' column of hours or „+ Blok”). */
export const COMPACT_EMPTY_DAY_HINT = 'Dotknij kolumny godzin albo „+ Blok”, żeby dodać pierwszy blok.'
export const COMPACT_CASES_HINT = 'Dotknij „Zaplanuj” – sprawa trafi w najbliższe wolne miejsce osi.'

/** The hint under the side panel (D496): a bare click of the axis makes nothing in „Dziś”, a new block is a drag, „+ Blok” or Ctrl+N. */
export const AXIS_HINT = 'Przeciągnij po osi, żeby dodać blok w tych godzinach, albo użyj „+ Blok” (Ctrl+N – w najbliższym wolnym miejscu).'

/** Beside the plan when no block is selected: the warnings, the parked blocks, what the engine says of the day. */
export function SidePanel({ model, names, routines, past, onSelect, onMove, cases, compact = false, today, grabParked, parkedStarted }: { model: DayModel; names: Names; routines: boolean; past: boolean; onSelect: (id: string) => void; onMove: (b: PlanBlock) => void; cases?: ReactNode; compact?: boolean; /** The logical day of the clock (the list's „Zacznij” – today only; none – the clock's now). */ today?: string; /** D1040: the drag of a parked block onto the axis (the computer). */ grabParked?: (id: string, e: GrabEvent) => void; parkedStarted?: { current: boolean } }) {
  const s = model.state
  // The phone's fold „Dzień” (TEL4, D813): closed until you open it.
  const [open, setOpen] = useState(false)
  // The day's key once for both proposals by the warning (T2636).
  const dayKey = useReserveKey(model, past)
  // D1040: the list „Zaparkowane” – begun blocks parked too, not those begun after their park nor those the file took off the day.
  const parked = parkedItems(model.ctx, s)
  const warnings = dayWarningTexts(model, past)
  const body = (
    <>
      {cases}
      <DayNumbers model={model} />
      <DayWarnings warnings={warnings} swap={<CheapestSwapLine model={model} names={names} past={past} dayKey={dayKey} />} regen={<RegenHereLine model={model} names={names} past={past} dayKey={dayKey} />} />
      <ParkedList model={model} names={names} today={today ?? logicalDayOf(Date.now())} onSelect={onSelect} onMove={onMove} {...(grabParked ? { grab: grabParked } : {})} {...(parkedStarted ? { started: parkedStarted } : {})} />
      <p className={cx('text-[11.5px] text-muted')}>{compact ? COMPACT_AXIS_HINT : AXIS_HINT}</p>
    </>
  )
  if (compact)
    return (
      <>
        {/* The cards of the routines begun ask for ticks – they stay in sight, not in the fold. */}
        {routines && <RoutineCards model={model} names={names} />}
        <section className="rounded border border-line bg-panel text-[12.5px]" data-testid="day-side" data-open={open ? 'true' : 'false'}>
          <button type="button" className="flex min-h-[44px] w-full items-center gap-2 px-3 text-left" aria-expanded={open} onClick={() => setOpen(!open)} data-testid="day-fold">
            <span className="w-3 shrink-0 text-muted" aria-hidden>
              {open ? '▾' : '▸'}
            </span>
            <span className="shrink-0 text-[13px] font-medium">Dzień</span>
            <span className="min-w-0 flex-1 truncate text-muted" data-testid="day-fold-summary">
              {foldSummary(warnings.length, parked.length)}
            </span>
          </button>
          {open && (
            <div className="flex flex-col gap-3 border-t border-line p-3" data-testid="day-fold-body">
              {body}
            </div>
          )}
        </section>
        {/* D1001 (r1): the empty day says how to add its first block outside the fold – a closed „Dzień” must not hide it. */}
        {model.ctx.plan.length === 0 && (
          <p className="px-1 text-[11.5px] text-muted" data-testid="empty-day-hint">
            {COMPACT_EMPTY_DAY_HINT}
          </p>
        )}
      </>
    )
  return (
    <aside className={cx('flex shrink-0 flex-col gap-3 overflow-y-auto border-l border-line bg-panel p-3 text-[12.5px]', SIDE_PANEL_WIDTH)} data-testid="day-side">
      {/* D563 P10: the cards of the routines begun (they ask for ticks) – here, not over the axis. */}
      {routines && <RoutineCards model={model} names={names} />}
      {body}
    </aside>
  )
}

/** The phone's „Dzień” fold in one line (TEL4): the warnings of the day, the parked blocks. */
export function foldSummary(warnings: number, parked: number): string {
  const w = warnings === 0 ? 'bez ostrzeżeń' : `${warnings} ${plural(warnings, 'ostrzeżenie', 'ostrzeżenia', 'ostrzeżeń')}`
  return parked > 0 ? `${w} · zaparkowane: ${parked}` : w
}

/** A block of today that may be started now (not running, not ended): also at night, when the bar shows no „Start”. */
function canStart(model: DayModel, id: string): boolean {
  const f = model.state.facts.blocks.get(id)
  return !f || (f.endedAt == null && !f.runs.some((r) => r.to === Number.POSITIVE_INFINITY))
}

/** „Start” / „Wznów” from the block's panel (D714: the menu's „Wznów” the same – `startBlockNow`). */
const startBlock = (model: DayModel, b: PlanBlock): Promise<boolean> => startBlockNow(model.date, b.id)

/** Names of categories for texts (the side panel and dialogs). */
export function catName(names: Names, id: string): string {
  return categoryName(names.rd, id)
}
