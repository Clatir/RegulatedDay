/**
 * Stan roboczy szkicu konfiguratora w pamięci okna (T3480, T3482): zapis `saveDraft` po zmianie kroku i po 1,5 s bez ruchu, „Przerwij – szkic
 * zostaje” zapisuje i zamyka, zapis kosztów (`finishWizard`) niczego już nie zapisuje; trwający zapis szkicu kończy się przed zapisem kosztów.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WizardDraft } from '@shared/engine/costWizard'

const saved: WizardDraft[] = []
let release: (() => void) | null = null
let hold = false
vi.mock('@renderer/features/costWizard/costWizardSave', () => ({
  saveDraft: async (d: WizardDraft): Promise<boolean> => {
    saved.push(d)
    if (hold) await new Promise<void>((r) => (release = r))
    return true
  }
}))

const { DRAFT_SAVE_MS, changeDraft, finishWizard, freezeDraft, goToStep, openWizard, pauseWizard, settleDraft, useWizard } = await import('@renderer/features/costWizard/wizardStore')

const NONE = { light: null, heavy: null, regen: null }
const draft = (over: Partial<WizardDraft> = {}): WizardDraft => ({
  v: 1,
  begun: '2026-11-12T09:00:00.000Z',
  step: 0,
  scale: [3, 6, 10, 15, 25, 40],
  patterns: { head: NONE, emotions: NONE, senses: NONE, body: NONE },
  values: {},
  choices: {},
  unticked: [],
  ...over
})

beforeEach(() => {
  vi.useFakeTimers()
  saved.length = 0
  hold = false
  release = null
  finishWizard()
})
afterEach(() => {
  finishWizard()
  vi.useRealTimers()
})

describe('szkic w pamięci okna', () => {
  it('otwarcie nic nie zapisuje; zmiana zapisuje po 1,5 s bez ruchu – raz, ostatnią wersję', async () => {
    openWizard(draft())
    expect(useWizard.getState().open).toBe(true)
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS * 2)
    expect(saved).toHaveLength(0)
    changeDraft((d) => ({ ...d, values: { a: { head: 5 } } }))
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS - 100)
    changeDraft((d) => ({ ...d, values: { a: { head: 6 } } }))
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS - 100)
    expect(saved).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(200)
    expect(saved).toHaveLength(1)
    expect(saved[0]!.values).toEqual({ a: { head: 6 } })
  })

  it('zmiana bez zmiany szkicu nie rusza zapisu', async () => {
    openWizard(draft())
    changeDraft((d) => d)
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS * 2)
    expect(saved).toHaveLength(0)
  })

  it('zmiana kroku zapisuje od razu, bez czekania na 1,5 s', async () => {
    openWizard(draft())
    goToStep(2)
    await vi.advanceTimersByTimeAsync(0)
    expect(saved).toHaveLength(1)
    expect(saved[0]!.step).toBe(2)
    expect(useWizard.getState().draft!.step).toBe(2)
    // Ten sam krok – nic nowego.
    goToStep(2)
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS * 2)
    expect(saved).toHaveLength(1)
  })

  it('„Przerwij”: zapisuje to, co czeka, i zamyka okno', async () => {
    openWizard(draft())
    changeDraft((d) => ({ ...d, unticked: ['x'] }))
    await pauseWizard()
    expect(saved).toHaveLength(1)
    expect(saved[0]!.unticked).toEqual(['x'])
    expect(useWizard.getState()).toMatchObject({ open: false, draft: null })
    // Zamknięte okno nie zapisuje już nic po czasie.
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS * 2)
    expect(saved).toHaveLength(1)
  })

  it('„Przerwij” na szkicu bez zmian też go zapisuje (szkic zostaje)', async () => {
    openWizard(draft({ step: 3 }))
    await pauseWizard()
    expect(saved.map((d) => d.step)).toEqual([3])
  })

  it('zapis kosztów (finishWizard): czekający zapis szkicu przepada, okno zamknięte', async () => {
    openWizard(draft())
    changeDraft((d) => ({ ...d, unticked: ['x'] }))
    finishWizard()
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS * 2)
    expect(saved).toHaveLength(0)
    expect(useWizard.getState()).toMatchObject({ open: false, draft: null })
  })

  it('settleDraft: zatrzymuje czekający zapis i czeka na trwający – szkic nie wróci po zapisie kosztów', async () => {
    openWizard(draft())
    hold = true
    goToStep(1)
    await vi.advanceTimersByTimeAsync(0)
    expect(saved).toHaveLength(1)
    changeDraft((d) => ({ ...d, unticked: ['y'] }))
    let settled = false
    const p = settleDraft().then(() => (settled = true))
    await vi.advanceTimersByTimeAsync(0)
    expect(settled).toBe(false)
    release!()
    await p
    expect(settled).toBe(true)
    // Czekający zapis zmiany zniknął – po czasie nic nie dopisuje szkicu.
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS * 2)
    expect(saved).toHaveLength(1)
  })

  it('zapis kosztów w toku (freezeDraft): zmiana odpowiedzi nie zapisuje szkicu, po udanym zapisie nic nie wraca do pliku', async () => {
    openWizard(draft({ step: 5 }))
    changeDraft((d) => ({ ...d, unticked: ['x'] }))
    freezeDraft(true)
    // Oczekujący zapis zniknął, a zmiana w trakcie zapisu kosztów (odznaczenie wiersza) go nie wznawia.
    changeDraft((d) => ({ ...d, unticked: ['x', 'y'] }))
    goToStep(4)
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS * 3)
    expect(saved).toHaveLength(0)
    // „Przerwij” i Esc w tym czasie nic nie robią – okno zamknie zapis kosztów.
    await pauseWizard()
    expect(useWizard.getState().open).toBe(true)
    finishWizard()
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS * 3)
    expect(saved).toHaveLength(0)
  })

  it('zapis kosztów się nie udał (freezeDraft(false)): szkic zapisany jak jest, po 1,5 s', async () => {
    openWizard(draft({ step: 5 }))
    freezeDraft(true)
    changeDraft((d) => ({ ...d, unticked: ['z'] }))
    freezeDraft(false)
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS - 100)
    expect(saved).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(200)
    expect(saved.map((d) => d.unticked)).toEqual([['z']])
  })

  it('otwarcie nowego okna zdejmuje blokadę zapisu', async () => {
    openWizard(draft())
    freezeDraft(true)
    finishWizard()
    openWizard(draft())
    changeDraft((d) => ({ ...d, unticked: ['q'] }))
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS + 100)
    expect(saved).toHaveLength(1)
  })
})
