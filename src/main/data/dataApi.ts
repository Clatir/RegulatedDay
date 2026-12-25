/**
 * The window's calls that only read and write the data folder (TEL3, T4160): what the main window asks of `DataHub`, with
 * the checks of what a window sends – the same for the computer's IPC (`registerIpc` in `main/index.ts`) and for the
 * phone's `window.rd` (`mobile/host/host.ts`), which runs this code over the mirror of OneDrive. No Electron here: a call
 * that needs a dialog, a window, the bar or the shell of Windows stays in `index.ts` (the phone answers those itself).
 */
import type { LoggedPools } from '@shared/model/categories'
import type { Answer, CloseHow } from '@shared/model/events'
import type { CloseOptions, RitualValue } from '@shared/engine/ritual'
import { ROUTINE_VERSIONS, MAX_STEPS } from '@shared/model/routines'
import type { EditEntry, EventIn, RdApi, TimerIn } from '@shared/api'
import { lateWakeShownFrom, lateWakeUndoFrom } from '@shared/engine/lateWakeApply'
import { pastActFrom, pastUndoFrom } from '@shared/engine/pastFix'
import { wokeNowUndoFrom } from '@shared/engine/wokeNow'
import type { DataHub } from './hub'

/** The channels of `RdApi` answered by `dataApi` – each a plain call of the data folder. */
export const DATA_CHANNELS = [
  'dataView',
  'dayData',
  'dayFiles',
  'dayDatesFrom',
  'edit',
  'logEvents',
  'resolve',
  'monthEvents',
  'requestCounters',
  'timer',
  'answer',
  'ritual',
  'ritualAnswer',
  'closeDay',
  'undoClose',
  'checkin',
  'undoCheckin',
  'groupLog',
  'undoGroupLog',
  'confirmPast',
  'undoConfirmPast',
  'restStarts',
  'undoRestStarts',
  'wokeNow',
  'undoWokeNow',
  'lateWake',
  'undoLateWake',
  'pastChange',
  'undoPastChange',
  'undoTypeChange',
  'applyTemplateDays',
  'judgeTemplateUndo',
  'undoTemplateDays',
  'dayRuns',
  'unclosedDays',
  'computerList',
  'zjazdySave',
  'zjazdyUndo',
  'backups',
  'backupContents',
  'restoreRecords',
  'moveTo',
  'game',
  'celebrated',
  'sideB',
  'calibration',
  'stats',
  'durationHistory',
  'searchDays',
  'pastBlocks',
  'pastTasks',
  'seriesCreate',
  'seriesChange',
  'seriesRemove',
  'seriesEnd',
  'seriesAnswer',
  'seriesUndo',
  'attachFiles',
  'attachCommit',
  'attachCopy',
  'addLink',
  'openAttachment',
  'openAttachments',
  'showAttachment',
  'quickUndo',
  'quickToday',
  'quickCategories',
  'quickPeople',
  'casesRitual',
  'caseDays',
  'weekView',
  'daysView',
  'monthView',
  'goals',
  'setGoals',
  'historyList',
  'historyVersions',
  'historyRestore',
  'historyRemoved'
] as const satisfies ReadonlyArray<keyof RdApi>

export type DataChannel = (typeof DATA_CHANNELS)[number]

/** The data calls of `window.rd`: each takes what a window sends (checked here) and answers as `RdApi` says. */
export type DataApi = Pick<RdApi, DataChannel>

export interface DataApiDeps {
  /** The data hub; throws while the app still starts (the window shows the error and reads again). */
  hub: () => DataHub
  log: (level: 'info' | 'warn' | 'error', msg: string, e?: unknown) => void
}

/** The actions of the timer a window may click (`undoClick` is the main process's own – never from a window). */
export const TIMER_ACTIONS: ReadonlySet<string> = new Set(['start', 'startNew', 'pause', 'next', 'extend', 'workEnd', 'finish', 'cancel', 'park', 'confirm', 'undo', 'undoApproval', 'cutOff', 'back', 'fewer', 'better', 'drink', 'restart', 'mark', 'unmark', 'requestNow', 'requestEnd', 'requestAfter', 'routineDone', 'routineUndo', 'removeBegun', 'undoRemove', 'resize', 'front', 'stepsFinish', 'undoStepsFinish', 'finishAt', 'undoFinishAt', 'unrun', 'rerun', 'unpark', 'undoParked'])

/** A value of a ritual's answer from a window: an instant, a person (≤ 64 characters), a stretch [from, to) – else none. */
export function ritualValue(v: unknown): RitualValue {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.length <= 64) return v
  if (v && typeof v === 'object') {
    const s = v as { from?: unknown; to?: unknown }
    if (typeof s.from === 'number' && typeof s.to === 'number' && Number.isFinite(s.from) && Number.isFinite(s.to)) return { from: s.from, to: s.to }
  }
  return null
}

/** A click of the timer from a window, only with the fields an action takes (anything else is dropped). */
export function timerIn(c: TimerIn): TimerIn {
  if (!c || typeof c !== 'object' || !TIMER_ACTIONS.has(String(c.a))) throw new Error('nieznane działanie timera')
  const str = (v: unknown) => (typeof v === 'string' && v.length <= 64 ? v : undefined)
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
  return {
    a: String(c.a),
    day: str(c.day),
    block: str(c.block),
    minutes: num(c.minutes),
    done: typeof c.done === 'boolean' ? c.done : undefined,
    confirm: c.confirm === true,
    categoryId: str(c.categoryId),
    durationMin: num(c.durationMin),
    variantId: str(c.variantId) ?? null,
    target: str(c.target),
    question: str(c.question),
    answer: str(c.answer),
    request: str(c.request),
    person: str(c.person) ?? null,
    urgent: c.urgent === true,
    estimateMin: num(c.estimateMin) ?? null,
    from: num(c.from),
    to: num(c.to),
    // A routine ticked off in „Dziś” (D328): its version and at most 40 step ids.
    version: ROUTINE_VERSIONS.find((v) => v === c.version),
    steps: Array.isArray(c.steps) ? c.steps.map(str).filter((s): s is string => !!s).slice(0, MAX_STEPS) : undefined,
    // D1040 (T5941, T5945): the drop of a block of the list „Zaparkowane” on the axis (its place – an instant) and the „Cofnij” of an action of the list – the ids
    // that action's write answered (the engine undoes only events of the list's own kinds, `parkedUndoEvents`).
    place: num(c.place),
    ids: c.a === 'undoParked' ? strings(c.ids).filter((s) => s.length <= 128).slice(0, MAX_STEPS) : undefined
  }
}

/** The ids a window sends (of events, of blocks): only strings – a repeat is the engine's to drop (`groupLogDrafts`, `closeUndoEvents`). */
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
/** D1097, D1106: what a window's close takes with it – the ids of blocks and a plain yes; anything else – the close alone. */
const closeOptions = (v: unknown): CloseOptions => {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  const byPlan = strings(o.byPlan)
  const u = o.until && typeof o.until === 'object' ? (o.until as Record<string, unknown>) : null
  const until = u && (u.choice === 'workedUntil' || u.choice === 'projectUntil') && typeof u.at === 'number' && Number.isFinite(u.at) ? { choice: u.choice as 'workedUntil' | 'projectUntil', at: u.at } : null
  const end = o.end === null || (typeof o.end === 'number' && Number.isInteger(o.end)) ? { end: o.end as number | null } : {}
  return { ...(byPlan.length ? { byPlan } : {}), ...(o.endWork === true ? { endWork: true } : {}), ...(until ? { until } : {}), ...end }
}
/** D1108: the answers of a check-in from a window – two (0, 1, 2) of each pool; null – anything else (nothing written). */
export function checkinAnswers(v: unknown): LoggedPools<[Answer, Answer]> | null {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  const pair = (x: unknown): [Answer, Answer] | null => (Array.isArray(x) && x.length === 2 && x.every((a) => a === 0 || a === 1 || a === 2) ? [x[0] as Answer, x[1] as Answer] : null)
  const [head, emotions, senses, body] = [pair(o.head), pair(o.emotions), pair(o.senses), pair(o.body)]
  return head && emotions && senses && body ? { head, emotions, senses, body } : null
}
const plain = (v: unknown): Array<Record<string, unknown>> => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : [])
const entryAt = (v: unknown): number | null => (Number.isInteger(v) && (v as number) >= 0 ? (v as number) : null)
const pendingOf = (a: Record<string, unknown>) => (typeof a.pending === 'string' ? { pending: a.pending } : {})
const choiceOf = (v: unknown) => {
  const c = v && typeof v === 'object' ? (v as Record<string, unknown>) : null
  return c && (c.hours === 'plan' || c.hours === 'now') && (c.past === 'done' || c.past === 'skip') ? { hours: c.hours as 'plan' | 'now', past: c.past as 'done' | 'skip' } : null
}
const entries = (v: unknown): EditEntry[] => (Array.isArray(v) ? (v as EditEntry[]) : [])

/** The data calls of the window over `deps.hub()`; nothing of them knows the caller (a window of a computer, the phone's web view). */
export function dataApi(deps: DataApiDeps): DataApi {
  const hub = deps.hub
  const log = deps.log
  return {
    dataView: () => hub().view(),
    dayData: (date: unknown, retry?: unknown) => {
      // 1.43.0: the window tries a failed read of a day again (the failure itself is in the caller's log); only the try's number, no data.
      if (typeof retry === 'number' && retry > 0) log('info', `okno: odczyt dnia ponowiony po błędzie (próba ${Math.min(9, Math.floor(retry)) + 1})`)
      return hub().day(String(date))
    },
    dayFiles: (dates: unknown) => hub().dayFiles(Array.isArray(dates) ? dates.map(String) : []),
    dayDatesFrom: (from: unknown) => hub().dayDatesFrom(String(from)),
    edit: (list: unknown) => hub().edit(entries(list)),
    logEvents: (events: unknown) => hub().events(Array.isArray(events) ? (events as EventIn[]) : []),
    resolve: (id: unknown, choice: unknown) => hub().resolve(String(id), choice === 'theirs' ? 'theirs' : 'mine'),
    monthEvents: (month: unknown, kinds: unknown) => hub().monthEvents(String(month), Array.isArray(kinds) ? kinds.map(String) : []),
    requestCounters: () => hub().requestCounters(),
    timer: (click: unknown) => hub().timer(timerIn(click as TimerIn)),
    answer: (id: unknown, answer: unknown, value?: unknown) => hub().answer(String(id), String(answer), typeof value === 'number' && Number.isFinite(value) ? value : null),
    // The closing ritual (D318): a day's rows, an answer to one, the close; the morning's days to close.
    ritual: (day: unknown) => hub().ritual(String(day)),
    ritualAnswer: (day: unknown, row: unknown, choice: unknown, value?: unknown, item?: unknown) => hub().ritualAnswer(String(day), String(row), String(choice), ritualValue(value), typeof item === 'string' ? item : null),
    closeDay: (day: unknown, how: unknown, options?: unknown) => hub().closeDay(String(day), String(how) as CloseHow, closeOptions(options)),
    undoClose: (day: unknown, ids: unknown) => hub().undoClose(String(day), strings(ids)),
    // D1108: the check-in of the morning plan's „Zatwierdź” and its „Cofnij”.
    checkin: async (day: unknown, answers: unknown) => {
      const a = checkinAnswers(answers)
      return a ? hub().checkin(String(day), a) : { ok: false, why: 'niepełne odpowiedzi check-inu', written: [] }
    },
    undoCheckin: (day: unknown, ids: unknown) => hub().undoBarCheckin(String(day), strings(ids)),
    // D528, D529: „Odwołaj” / „Zaparkuj” of a group of blocks and its „Cofnij”.
    groupLog: async (day: unknown, kind: unknown, ids: unknown) =>
      kind === 'park' || kind === 'cancel' ? hub().groupLog(String(day), kind, strings(ids)) : { ok: false, why: 'nieznana zmiana', confirm: null, written: [], taken: [], skipped: [] },
    undoGroupLog: (day: unknown, ids: unknown) => hub().undoGroupLog(String(day), strings(ids)),
    // D655: „Potwierdź minione wg planu” and its „Cofnij”.
    confirmPast: (day: unknown, ids: unknown) => hub().confirmPast(String(day), strings(ids)),
    undoConfirmPast: (day: unknown, ids: unknown) => hub().undoConfirmPast(String(day), strings(ids)),
    // D1082: the starts by themselves „Przesuń resztę dnia o…” takes back, and its „Cofnij”.
    restStarts: (day: unknown, ids: unknown) => hub().restStarts(String(day), strings(ids)),
    wokeNow: (day: unknown) => hub().wokeNow(String(day)),
    undoWokeNow: (undo: unknown) => hub().undoWokeNow(wokeNowUndoFrom(undo)),
    lateWake: (day: unknown, shown: unknown) => hub().lateWake(String(day), lateWakeShownFrom(shown)),
    undoLateWake: (undo: unknown) => hub().undoLateWake(lateWakeUndoFrom(undo)),
    pastChange: (day: unknown, act: unknown) => hub().pastChange(String(day), pastActFrom(act)),
    undoPastChange: (undo: unknown) => hub().undoPastChange(pastUndoFrom(undo)),
    undoRestStarts: (day: unknown, ids: unknown, keep: unknown) => hub().undoRestStarts(String(day), strings(ids), strings(keep)),
    undoTypeChange: (day: unknown, ids: unknown) => hub().undoTypeChange(String(day), strings(ids)),
    // D547, D550: „Zastosuj szablon” – the days' files and the facts of its blocks gone by in one step, and its „Cofnij”.
    applyTemplateDays: (list: unknown, asks: unknown) =>
      hub().applyTemplateDays(
        entries(list),
        plain(asks).flatMap((a) => (entryAt(a.entry) == null ? [] : [{ day: String(a.day), ids: strings(a.ids), entry: entryAt(a.entry)!, ...(typeof a.template === 'string' ? { template: a.template } : {}), ...(choiceOf(a.choice) ? { choice: choiceOf(a.choice)! } : {}) }]))
      ),
    judgeTemplateUndo: (asks: unknown) => hub().judgeTemplateUndo(plain(asks).map((a) => ({ day: String(a.day), written: strings(a.written), ...pendingOf(a) }))),
    undoTemplateDays: (list: unknown, asks: unknown, kept: unknown) =>
      hub().undoTemplateDays(
        entries(list),
        plain(asks).map((a) => ({ day: String(a.day), written: strings(a.written), entry: entryAt(a.entry), ...pendingOf(a) })),
        plain(kept).map((k) => ({ day: String(k.day), blocks: strings(k.blocks) }))
      ),
    dayRuns: (day: unknown) => hub().dayRuns(String(day)),
    unclosedDays: () => hub().unclosedDays(),
    computerList: () => hub().computerList(),
    // „Zapisz” / „Cofnij” of the import of „zjazdy” (D357): the log gets only counts – never the subjects nor the lecturers.
    zjazdySave: async (days: unknown) => {
      const out = await hub().zjazdySave(Array.isArray(days) ? days : [])
      log('info', `import zjazdów: zapisane ${out.saved.length} dni, z pytaniem ${out.questions.length}, pominięte ${out.skipped.length}`)
      return out
    },
    zjazdyUndo: async (undo: unknown) => {
      const out = await hub().zjazdyUndo(Array.isArray(undo) ? undo : [])
      log('info', `import zjazdów cofnięty: ${out.saved.length} dni, z pytaniem ${out.questions.length}, pominięte ${out.skipped.length}`)
      return out
    },
    backups: () => hub().backups(),
    backupContents: (path: unknown) => hub().backupContents(String(path)),
    restoreRecords: (path: unknown, rels: unknown) => hub().restoreRecords(String(path), Array.isArray(rels) ? rels.map(String) : []),
    moveTo: (dir: unknown) => hub().moveTo(String(dir)),
    game: () => hub().game(),
    celebrated: (keys: unknown) => hub().celebrated(Array.isArray(keys) ? keys.map(String) : []),
    sideB: () => hub().sideB(),
    // 1.46.0: `{ felt: true }` from the dialog „Na skali” – anything else from the window is the plain calibration.
    calibration: (o?: unknown) => hub().calibration({ felt: !!o && typeof o === 'object' && (o as { felt?: unknown }).felt === true }),
    stats: (period: unknown) => hub().stats(period === '3m' || period === 'all' ? period : '4w'),
    durationHistory: () => hub().durationHistory(),
    searchDays: () => hub().searchDays(),
    pastBlocks: () => hub().pastBlocks(),
    pastTasks: () => hub().pastTasks(),
    seriesCreate: (input: unknown) => hub().seriesCreate(input),
    seriesChange: (target: unknown, scope: unknown, patch: unknown) => hub().seriesChange(target, scope, patch),
    seriesRemove: (target: unknown, scope: unknown) => hub().seriesRemove(target, scope),
    seriesEnd: (seriesId: unknown, last: unknown) => hub().seriesEnd(seriesId, last),
    seriesAnswer: (date: unknown, blockId: unknown, keep: unknown) => hub().seriesAnswer(date, blockId, keep),
    seriesUndo: (undo: unknown) => hub().seriesUndo(undo),
    // Attachments of blocks (D410): the window names an attachment by its id – a path or an address to open never comes from it.
    attachFiles: (owner: unknown, paths: unknown) => hub().prepareFiles(owner, paths),
    attachCommit: (ids: unknown) => hub().commitFiles(ids),
    attachCopy: (owner: unknown, ids: unknown) => hub().prepareCopies(owner, ids),
    addLink: (owner: unknown, url: unknown) => hub().addLink(owner, url),
    openAttachment: (id: unknown) => hub().openAttachment(id),
    openAttachments: (ids: unknown) => hub().openAttachments(ids),
    showAttachment: (id: unknown) => hub().showAttachment(id),
    quickUndo: (batch: unknown) => hub().quickUndo(batch),
    quickToday: async () => hub().quickClock(),
    quickCategories: () => hub().quickCategories(),
    quickPeople: () => hub().quickPeople(),
    casesRitual: (day: unknown) => hub().casesRitual(String(day)),
    caseDays: (dates: unknown) => hub().caseDays(Array.isArray(dates) ? dates.map(String) : []),
    // „Tydzień” and the month's goals (D356).
    weekView: (date: unknown) => hub().weekView(String(date)),
    daysView: (dates: unknown, opts?: unknown) => hub().daysView(dates, opts),
    monthView: (month: unknown) => hub().monthView(month),
    goals: (month: unknown) => hub().goals(String(month)),
    setGoals: (month: unknown, patch: unknown) => hub().setGoals(month, patch),
    historyList: () => hub().historyList(),
    historyVersions: (kind: unknown, id: unknown) => hub().historyVersions(String(kind), String(id)),
    historyRestore: (kind: unknown, id: unknown, file: unknown) => hub().historyRestore(String(kind), String(id), String(file)),
    historyRemoved: () => hub().historyRemoved()
  }
}
