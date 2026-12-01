/**
 * The working state of the configurator in the window's memory (T3480, T3482): the draft being filled in, open or not. Saved as it goes –
 * on a change of the step at once, after a change of an answer 1,5 s after the last one (`DRAFT_SAVE_MS`); „Przerwij – szkic zostaje” saves
 * what waits and closes; the save of the costs (`finishWizard`) closes with nothing more to write (the draft is gone from the file).
 * The timer lives here, not in a screen: leaving the page of the settings with the window open does not lose the answers.
 */
import { create } from 'zustand'
import { DEFAULT_SCALE, newDraft, type WizardDraft, type WizardStep } from '@shared/engine/costWizard'
import { dropDraft, saveDraft, type WizardStored } from './costWizardSave'

export const DRAFT_SAVE_MS = 1500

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

function stopTimer(): void {
  if (timer != null) clearTimeout(timer)
  timer = null
}

function write(d: WizardDraft): Promise<boolean> {
  if (frozen) return Promise.resolve(false)
  const p = saveDraft(d).finally(() => {
    if (running === p) running = null
  })
  running = p
  return p
}

/** The window opens on a draft (a new one, or the one saved). */
export function openWizard(draft: WizardDraft): void {
  frozen = false
  stopTimer()
  useWizard.setState({ open: true, draft })
}

/** An answer changes the draft: the new one stands now, the save follows 1,5 s after the last change. */
export function changeDraft(fn: (d: WizardDraft) => WizardDraft): void {
  const { draft } = useWizard.getState()
  if (!draft) return
  const next = fn(draft)
  if (next === draft) return
  useWizard.setState({ draft: next })
  schedule()
}

function schedule(): void {
  stopTimer()
  if (frozen) return
  timer = setTimeout(() => {
    timer = null
    const d = useWizard.getState().draft
    if (d) void write(d)
  }, DRAFT_SAVE_MS)
}

/**
 * Around the save of the costs: while it runs (`on`) nothing of the draft is written and the waiting save is dropped; when it did not succeed (`off`)
 * the draft is saved again as it is (the answers changed meanwhile). A successful one ends in `finishWizard`, which lifts it too.
 */
export function freezeDraft(on: boolean): void {
  frozen = on
  stopTimer()
  if (!on && useWizard.getState().draft) schedule()
}

/** To another step: saved at once. */
export function goToStep(step: WizardStep): void {
  const { draft } = useWizard.getState()
  if (!draft || draft.step === step) return
  const next = { ...draft, step }
  useWizard.setState({ draft: next })
  stopTimer()
  void write(next)
}

/** The draft as it is saved now: the waiting save dropped, the running one finished – before the save of the costs. */
export async function settleDraft(): Promise<void> {
  stopTimer()
  await running
}

/** „Przerwij – szkic zostaje”: the draft saved, the window closed (a save that failed said why in a toast – the window closes all the same, nothing blocks, D72). */
export async function pauseWizard(): Promise<void> {
  // The costs are being saved: the window closes by itself when it is done (and stays, with its draft, when it is not).
  if (frozen) return
  const { draft } = useWizard.getState()
  stopTimer()
  if (draft) await write(draft)
  finishWizard()
}

/** The window closed with nothing to write (the costs were saved, or the window left). */
export function finishWizard(): void {
  frozen = false
  stopTimer()
  useWizard.setState({ open: false, draft: null })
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
