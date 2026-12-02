/**
 * The working state of the configurator in the window's memory (T3480, T3482): the draft being filled in, open or not. Saved as it goes – at once
 * on a change of the step, on „Przerwij”, on Esc, when the window loses the focus or is hidden (`flushDraft`: leaving by the icon starts with a click
 * outside it); after a change of an answer 1,5 s after the first change following a quiet 15 s (`DRAFT_SAVE_MS`), the next ones gathered into one
 * save 15 s after the last one that went out (`DRAFT_SAVE_GAP_MS`, T3533, T3546 – rd.json is a file in a synced folder, not written at every key). A save
 * that failed (its toast said why) is tried again after 1,5 s, 15 s and 60 s (`RETRY_MS`, T3551 – counted until a save succeeds, changes do not start it over) and then
 * left: the next change or `flushDraft` makes one more try, no retries follow it.
 * The save of the costs (`saveCosts`) closes the window with nothing more to write (the draft is gone from the file).
 * The timer and the listeners of the window's focus live here, not in a screen: leaving the page of the settings with the window open does not lose the answers.
 */
import { create } from 'zustand'
import { DEFAULT_SCALE, newDraft, type WizardDraft, type WizardItem, type WizardStep } from '@shared/engine/costWizard'
import { applyWizard, dropDraft, saveDraft, type WizardStored } from './costWizardSave'

export const DRAFT_SAVE_MS = 1500
/** The least time between two saves of the draft while the answers go on (a step change, „Przerwij”, losing the focus and closing always save at once). */
export const DRAFT_SAVE_GAP_MS = 15_000
/** The waits before the retries of a draft that was not saved: three, counted until a save succeeds; then none follows a failure (T3551). */
export const RETRY_MS: readonly number[] = [1500, 15_000, 60_000]

interface WizardState {
  open: boolean
  draft: WizardDraft | null
}

export const useWizard = create<WizardState>(() => ({ open: false, draft: null }))

let timer: ReturnType<typeof setTimeout> | null = null
/** The save running now – the save of the costs waits for it (a draft written after it would bring the draft back). */
let running: Promise<unknown> | null = null

/** The save of the costs runs (`freezeDraft`): the draft is not written – a draft written meanwhile would be there again after the costs removed it. */
let frozen = false
/** The clock of the gap between saves (monotonic – a change of the system's time does not move it). */
const clock = (): number => performance.now()
/** When the last save of the draft went out (the gap of 15 s counts from it, whatever came of it) – none in this window yet. */
let lastWrite: number | null = null
/** The number of the last save that went out – only the newest one decides about `dirty` and the retry. */
let writeSeq = 0
/** How many saves in a row failed (0 after a good one, a change or a flush). */
let failures = 0
/** The draft stands changed since the save that went out last. */
let dirty = false
/** Who waits for the end of the save of the costs (`pauseWizard` in the middle of it). */
let thaw: Array<() => void> = []
/** The one pause under way (several Esc or „Przerwij” in the middle of a save are one). */
let pausing: Promise<void> | null = null
/** The step was changed while the costs were being saved: the draft goes out at once when the save ends without writing (not after the gap). */
let stepPending = false

function stopTimer(): void {
  if (timer != null) clearTimeout(timer)
  timer = null
}

function arm(wait: number): void {
  timer = setTimeout(() => {
    timer = null
    const d = useWizard.getState().draft
    if (d) void write(d)
  }, wait)
}

/** A save is due: 1,5 s from now, not before 15 s passed since the last one; one already waiting takes in the later changes (it writes the draft as it is then). */
function schedule(): void {
  if (frozen || timer != null) return
  arm(lastWrite == null ? DRAFT_SAVE_MS : Math.max(DRAFT_SAVE_MS, lastWrite + DRAFT_SAVE_GAP_MS - clock()))
}

function write(d: WizardDraft): Promise<boolean> {
  // The save of the costs runs: nothing is written, but what stands is remembered – it is saved when the costs did not write (`freezeDraft(false)`).
  if (frozen) {
    dirty = true
    return Promise.resolve(false)
  }
  dirty = false
  lastWrite = clock()
  const seq = ++writeSeq
  const p: Promise<boolean> = saveDraft(d)
    .catch(() => false)
    .then((ok) => {
      if (running === p) running = null
      if (seq !== writeSeq) return ok
      if (ok) failures = 0
      else {
        // Not saved (the toast said why): tried again after 1,5 s, 15 s, 60 s – while the window is open and nothing else is waiting; then it waits for a change.
        dirty = true
        failures++
        if (!frozen && timer == null && useWizard.getState().open && failures <= RETRY_MS.length) arm(RETRY_MS[failures - 1]!)
      }
      return ok
    })
  running = p
  return p
}

/** The window opens on a draft (a new one, or the one saved). */
export function openWizard(draft: WizardDraft): void {
  frozen = false
  lastWrite = null
  dirty = false
  failures = 0
  stepPending = false
  stopTimer()
  listen(true)
  useWizard.setState({ open: true, draft })
}

/** An answer changes the draft: the new one stands now, the save follows (`schedule`: 1,5 s after the first change after a quiet 15 s, else 15 s after the last save). */
export function changeDraft(fn: (d: WizardDraft) => WizardDraft): void {
  const { draft } = useWizard.getState()
  if (!draft) return
  const next = fn(draft)
  if (next === draft) return
  dirty = true
  useWizard.setState({ draft: next })
  schedule()
}

/** The window lost the focus or was hidden: what is not saved yet is saved at once (the next click may be on the icon that leaves the program). */
export function flushDraft(): void {
  const { draft } = useWizard.getState()
  if (!draft || frozen || !dirty) return
  stopTimer()
  void write(draft)
}

/**
 * Around the save of the costs: while it runs (`on`) nothing of the draft is written and the waiting save is dropped; when it did not succeed (`off`)
 * the draft is saved again as it is (the answers changed meanwhile). A successful one ends in `finishWizard`, which lifts it too.
 */
export function freezeDraft(on: boolean): void {
  frozen = on
  stopTimer()
  if (!on) {
    const paused = thaw.length > 0
    for (const r of thaw.splice(0)) r()
    const { draft } = useWizard.getState()
    // A pause waiting for the end writes the draft itself; else a step changed meanwhile goes out at once, an answer after the gap.
    if (draft && dirty && !paused) {
      if (stepPending) {
        stopTimer()
        void write(draft)
      } else schedule()
    }
    stepPending = false
  }
}

/** The window's focus and visibility, watched while the window is open (it lives on when the page of the settings is left): losing either saves the draft at once (T3546, T3551). */
const onBlur = (): void => flushDraft()
const onVisibility = (): void => {
  if (document.visibilityState === 'hidden') flushDraft()
}
let listening = false
function listen(on: boolean): void {
  if (on === listening || typeof window === 'undefined') return
  listening = on
  const toggle = on ? 'addEventListener' : 'removeEventListener'
  window[toggle]('blur', onBlur)
  document[toggle]('visibilitychange', onVisibility)
}

/** To another step: saved at once. */
export function goToStep(step: WizardStep): void {
  const { draft } = useWizard.getState()
  if (!draft || draft.step === step) return
  const next = { ...draft, step }
  useWizard.setState({ draft: next })
  stopTimer()
  // In the middle of the save of the costs the step is remembered: after it, it is saved at once (`freezeDraft(false)`), like any change of the step.
  if (frozen) stepPending = true
  void write(next)
}

/** The draft as it is saved now: the waiting save dropped, the running one finished – before the save of the costs. */
export async function settleDraft(): Promise<void> {
  stopTimer()
  await running
}

/**
 * „Przerwij – szkic zostaje”: the draft saved, the window closed (a save that failed said why in a toast – the window closes all the same, nothing blocks, D72).
 * In the middle of the save of the costs it waits for its end: then – the window still open (the save did not write) – the draft is saved and
 * the window closed; closed by the save – nothing more to do. Whoever asked (Esc, a command of Ctrl K) is not lost meanwhile.
 */
export function pauseWizard(): Promise<void> {
  const run = async (): Promise<void> => {
    if (frozen) await new Promise<void>((r) => thaw.push(r))
    const { draft } = useWizard.getState()
    if (!draft) return
    stopTimer()
    await write(draft)
    // A change came while it was written (an answer clicked meanwhile): the newest draft goes out too, then the window closes.
    const latest = useWizard.getState().draft
    if (latest && latest !== draft) await write(latest)
    finishWizard()
  }
  // One pause for all the asks meanwhile (Esc pressed again, „Przerwij”, a command of Ctrl K): one save of the draft.
  pausing ??= run().finally(() => {
    pausing = null
  })
  return pausing
}

/** The window closed with nothing to write (the costs were saved, or the window left). */
export function finishWizard(): void {
  frozen = false
  lastWrite = null
  dirty = false
  failures = 0
  stepPending = false
  stopTimer()
  listen(false)
  useWizard.setState({ open: false, draft: null })
  for (const r of thaw.splice(0)) r()
}

/** A new run (T3486): the saved draft, if any, dropped first (its question was answered), the scale remembered and the hint of the last run in the new one. */
export async function startWizard(stored: WizardStored): Promise<boolean> {
  if (stored.draft && !(await dropDraft())) return false
  openWizard(newDraft(stored.scale ?? DEFAULT_SCALE, stored.hint, new Date().toISOString()))
  return true
}

/** The saved draft taken up where it was left. */
export function resumeWizard(stored: WizardStored): void {
  if (stored.draft) openWizard(stored.draft)
}

/**
 * „Zapisz N wydarzeń”: the one save of the costs. While it runs no draft is written (`freezeDraft`; the running write finishes first); written –
 * the window closes (the draft is gone from the file, nothing writes it back); nothing written (0 – „Nic się nie zmienia”) or not sent (null) –
 * the window stays with its draft, which is saved again as it stands. Returns whether the costs were written.
 */
export async function saveCosts(items: readonly WizardItem[]): Promise<boolean> {
  freezeDraft(true)
  let done = false
  try {
    await settleDraft()
    const latest = useWizard.getState().draft
    if (!latest) return false
    const n = await applyWizard(items, latest)
    done = n != null && n > 0
    return done
  } finally {
    if (done) finishWizard()
    else freezeDraft(false)
  }
}
