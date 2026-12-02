/**
 * Stan roboczy szkicu konfiguratora w pamięci okna (T3480, T3482): zapis `saveDraft` po zmianie kroku i po 1,5 s bez ruchu, „Przerwij – szkic
 * zostaje” zapisuje i zamyka, zapis kosztów (`finishWizard`) niczego już nie zapisuje; trwający zapis szkicu kończy się przed zapisem kosztów.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WizardDraft } from '@shared/engine/costWizard'

const saved: WizardDraft[] = []
let release: (() => void) | null = null
let hold = false
let saveOk = true
let applyResult: number | null = 3
let applyGate: Promise<void> | null = null
const applied: WizardDraft[] = []
vi.mock('@renderer/features/costWizard/costWizardSave', () => ({
  applyWizard: async (_items: unknown, d: WizardDraft): Promise<number | null> => {
    applied.push(d)
    if (applyGate) await applyGate
    return applyResult
  },
  saveDraft: async (d: WizardDraft): Promise<boolean> => {
    saved.push(d)
    if (hold) await new Promise<void>((r) => (release = r))
    return saveOk
  }
}))

const { DRAFT_SAVE_GAP_MS, DRAFT_SAVE_MS, RETRY_MS, changeDraft, finishWizard, flushDraft, freezeDraft, goToStep, openWizard, pauseWizard, saveCosts, settleDraft, useWizard } = await import('@renderer/features/costWizard/wizardStore')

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
  saveOk = true
  release = null
  applyResult = 3
  applyGate = null
  applied.length = 0
  finishWizard()
})
afterEach(() => {
  finishWizard()
  vi.useRealTimers()
})

describe('szkic w pamięci okna', () => {
  it('otwarcie nic nie zapisuje; pierwsza zmiana po ciszy zapisuje po 1,5 s – raz, szkic taki, jaki jest wtedy (T3533)', async () => {
    openWizard(draft())
    expect(useWizard.getState().open).toBe(true)
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS * 2)
    expect(saved).toHaveLength(0)
    changeDraft((d) => ({ ...d, values: { a: { head: 5 } } }))
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS - 100)
    changeDraft((d) => ({ ...d, values: { a: { head: 6 } } }))
    // Kolejna zmiana nie przesuwa zapisu (to nie jest czekanie na ciszę).
    expect(saved).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(200)
    expect(saved).toHaveLength(1)
    expect(saved[0]!.values).toEqual({ a: { head: 6 } })
  })

  it('zapis szkicu najwyżej raz na 15 s w trakcie pracy: kolejne zmiany zbiera jeden zapis 15 s po poprzednim, po ciszy znów po 1,5 s (T3533, T3546)', async () => {
    expect(DRAFT_SAVE_GAP_MS).toBe(15_000)
    openWizard(draft())
    changeDraft((d) => ({ ...d, values: { a: { head: 1 } } }))
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS)
    expect(saved).toHaveLength(1)
    // Zmiany co 2 s przez 10 s: żadna nie zapisuje.
    for (let i = 2; i <= 6; i++) {
      changeDraft((d) => ({ ...d, values: { a: { head: i } } }))
      await vi.advanceTimersByTimeAsync(2000)
    }
    expect(saved).toHaveLength(1)
    // 15 s od poprzedniego zapisu: jeden zapis z ostatnią wersją.
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_GAP_MS - 5 * 2000)
    expect(saved).toHaveLength(2)
    expect(saved[1]!.values).toEqual({ a: { head: 6 } })
    // Po ciszy dłuższej niż 15 s pierwsza zmiana znów zapisuje się po 1,5 s.
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_GAP_MS)
    changeDraft((d) => ({ ...d, values: { a: { head: 8 } } }))
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS)
    expect(saved).toHaveLength(3)
  })

  it('zapis, który się nie udał: ponowienia po 1,5 s, 15 s i 60 s, potem szkic czeka na zmianę albo flushDraft (T3551)', async () => {
    expect(RETRY_MS).toEqual([1500, 15_000, 60_000])
    openWizard(draft())
    saveOk = false
    changeDraft((d) => ({ ...d, values: { a: { head: 1 } } }))
    await vi.advanceTimersByTimeAsync(1500)
    expect(saved).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1500)
    expect(saved).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(14_900)
    expect(saved).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(200)
    expect(saved).toHaveLength(3)
    await vi.advanceTimersByTimeAsync(59_800)
    expect(saved).toHaveLength(3)
    await vi.advanceTimersByTimeAsync(300)
    expect(saved).toHaveLength(4)
    // Po trzecim ponowieniu koniec: nic nie zapisuje się samo, choćby minęło dużo czasu.
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_GAP_MS * 40)
    expect(saved).toHaveLength(4)
    // Następna zmiana albo wyjście z okna zaczyna od nowa.
    saveOk = true
    changeDraft((d) => ({ ...d, values: { a: { head: 2 } } }))
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS)
    expect(saved).toHaveLength(5)
    expect(saved[4]!.values).toEqual({ a: { head: 2 } })
  })

  it('po wyczerpaniu ponowień flushDraft robi jeszcze jedną próbę, bez kolejnych ponowień (T3551)', async () => {
    openWizard(draft())
    saveOk = false
    changeDraft((d) => ({ ...d, values: { a: { head: 1 } } }))
    await vi.advanceTimersByTimeAsync(1500 + 1500 + 15_000 + 60_000 + 100)
    expect(saved).toHaveLength(4)
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_GAP_MS * 10)
    expect(saved).toHaveLength(4)
    flushDraft()
    await vi.advanceTimersByTimeAsync(0)
    expect(saved).toHaveLength(5)
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_GAP_MS * 10)
    expect(saved).toHaveLength(5)
  })

  it('odstęp 15 s liczy się od zapisu w toku, nie od udanego (T3551)', async () => {
    openWizard(draft())
    hold = true
    changeDraft((d) => ({ ...d, values: { a: { head: 1 } } }))
    await vi.advanceTimersByTimeAsync(1500)
    expect(saved).toHaveLength(1)
    // Zapis trwa: kolejna zmiana nie wypuszcza drugiego wcześniej niż 15 s od jego początku.
    await vi.advanceTimersByTimeAsync(1500)
    changeDraft((d) => ({ ...d, values: { a: { head: 2 } } }))
    hold = false
    release!()
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_GAP_MS - DRAFT_SAVE_MS - 100)
    expect(saved).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(200)
    expect(saved).toHaveLength(2)
  })

  it('porażka starszego zapisu przy nowszym udanym nic nie rusza: bez ponowienia (T3551)', async () => {
    openWizard(draft())
    hold = true
    goToStep(1)
    await vi.advanceTimersByTimeAsync(0)
    expect(saved).toHaveLength(1)
    // Nowszy zapis przechodzi, starszy kończy się porażką dopiero potem.
    hold = false
    goToStep(2)
    await vi.advanceTimersByTimeAsync(0)
    expect(saved).toHaveLength(2)
    saveOk = false
    release!()
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_GAP_MS * 5)
    expect(saved).toHaveLength(2)
  })

  it('zmiana kroku w trakcie zapisu kosztów, który nic nie zapisał: szkic z nowym krokiem zapisany po jego końcu (T3551)', async () => {
    openWizard(draft({ step: 5 }))
    applyResult = 0
    let open!: () => void
    applyGate = new Promise<void>((r) => (open = r))
    const p = saveCosts([])
    await vi.advanceTimersByTimeAsync(0)
    goToStep(4)
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_GAP_MS)
    expect(saved).toHaveLength(0)
    open()
    expect(await p).toBe(false)
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS)
    expect(saved.map((d) => d.step)).toEqual([4])
    expect(useWizard.getState().open).toBe(true)
  })

  it('kilka „Przerwij” i Esc w trakcie zapisu kosztów to jedna pauza: jeden zapis szkicu po odmrożeniu (T3551)', async () => {
    openWizard(draft({ step: 5 }))
    freezeDraft(true)
    const first = pauseWizard()
    const second = pauseWizard()
    expect(second).toBe(first)
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_GAP_MS)
    freezeDraft(false)
    await Promise.all([first, second, pauseWizard()])
    expect(saved).toHaveLength(1)
    expect(useWizard.getState().open).toBe(false)
  })

  it('ponowienia 1,5 → 15 → 60 s liczą się do udanego zapisu, także przy ciągłych zmianach – zmiana ich nie zaczyna od nowa (T3551)', async () => {
    openWizard(draft())
    saveOk = false
    changeDraft((d) => ({ ...d, values: { a: { head: 0 } } }))
    // Zmiany co sekundę przez cały czas ponawiania.
    for (let t = 1000, i = 1; t <= 17_000; t += 1000, i++) {
      await vi.advanceTimersByTimeAsync(1000)
      changeDraft((d) => ({ ...d, values: { a: { head: i } } }))
    }
    // t = 17 s: próby o 1,5 s i 3 s (pierwsze ponowienie po 1,5 s), trzecia dopiero o 18 s (15 s po drugiej).
    expect(saved).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(1100)
    expect(saved).toHaveLength(3)
    changeDraft((d) => ({ ...d, values: { a: { head: 99 } } }))
    await vi.advanceTimersByTimeAsync(59_000)
    expect(saved).toHaveLength(3)
    await vi.advanceTimersByTimeAsync(1100)
    expect(saved).toHaveLength(4)
    // Po trzecim ponowieniu – koniec ponawiania, choćby zmiany szły dalej: próba co odstęp, bez serii ponowień.
    changeDraft((d) => ({ ...d, values: { a: { head: 100 } } }))
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_GAP_MS)
    expect(saved).toHaveLength(5)
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_GAP_MS * 4)
    expect(saved).toHaveLength(5)
  })

  it('zmiana kroku w trakcie zapisu kosztów po jego końcu bez zapisu idzie od razu, nie po odstępie (T3551)', async () => {
    openWizard(draft({ step: 5 }))
    // Zapis szkicu przed chwilą: odstęp 15 s jeszcze trwa.
    changeDraft((d) => ({ ...d, values: { a: { head: 1 } } }))
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS)
    expect(saved).toHaveLength(1)
    applyResult = 0
    let open!: () => void
    applyGate = new Promise<void>((r) => (open = r))
    const p = saveCosts([])
    await vi.advanceTimersByTimeAsync(0)
    goToStep(4)
    open()
    expect(await p).toBe(false)
    await vi.advanceTimersByTimeAsync(0)
    expect(saved.map((d) => d.step)).toEqual([5, 4])
    // Odpowiedź w trakcie zapisu idzie dopiero po odstępie.
    saved.length = 0
    applyGate = new Promise<void>((r) => (open = r))
    const q = saveCosts([])
    await vi.advanceTimersByTimeAsync(0)
    changeDraft((d) => ({ ...d, unticked: ['k'] }))
    open()
    await q
    await vi.advanceTimersByTimeAsync(0)
    expect(saved).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_GAP_MS)
    expect(saved.map((d) => d.unticked)).toEqual([['k']])
  })

  it('„Przerwij” w trakcie zapisu szkicu: odpowiedź z tego czasu też idzie, dopiero potem okno się zamyka (T3551)', async () => {
    openWizard(draft())
    changeDraft((d) => ({ ...d, unticked: ['a'] }))
    hold = true
    const paused = pauseWizard()
    await vi.advanceTimersByTimeAsync(0)
    expect(saved).toHaveLength(1)
    changeDraft((d) => ({ ...d, unticked: ['a', 'b'] }))
    hold = false
    release!()
    await paused
    expect(saved.map((d) => d.unticked)).toEqual([['a'], ['a', 'b']])
    expect(useWizard.getState().open).toBe(false)
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_GAP_MS * 2)
    expect(saved).toHaveLength(2)
  })

  it('okno traci fokus albo znika (flushDraft): niezapisane zmiany od razu, bez zmian – nic, w trakcie zapisu kosztów – nic (T3546)', async () => {
    openWizard(draft())
    flushDraft()
    await vi.advanceTimersByTimeAsync(0)
    expect(saved).toHaveLength(0)
    changeDraft((d) => ({ ...d, values: { a: { head: 1 } } }))
    // Zmiana w odstępie od poprzedniego zapisu też idzie od razu.
    flushDraft()
    await vi.advanceTimersByTimeAsync(0)
    expect(saved).toHaveLength(1)
    flushDraft()
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_GAP_MS * 2)
    expect(saved).toHaveLength(1)
    changeDraft((d) => ({ ...d, values: { a: { head: 2 } } }))
    freezeDraft(true)
    flushDraft()
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_GAP_MS * 2)
    expect(saved).toHaveLength(1)
  })

  it('zmiana kroku i „Przerwij” zapisują od razu, także w minucie po zapisie', async () => {
    openWizard(draft())
    changeDraft((d) => ({ ...d, values: { a: { head: 1 } } }))
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS)
    expect(saved).toHaveLength(1)
    changeDraft((d) => ({ ...d, values: { a: { head: 2 } } }))
    goToStep(3)
    await vi.advanceTimersByTimeAsync(0)
    expect(saved).toHaveLength(2)
    expect(saved[1]!.step).toBe(3)
    changeDraft((d) => ({ ...d, values: { a: { head: 3 } } }))
    await pauseWizard()
    expect(saved).toHaveLength(3)
    expect(saved[2]!.values).toEqual({ a: { head: 3 } })
    expect(useWizard.getState().open).toBe(false)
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
    // „Przerwij” i Esc w tym czasie czekają na koniec zapisu kosztów; zamknięte przez niego – nic więcej nie zapisują.
    let paused = false
    const waiting = pauseWizard().then(() => (paused = true))
    await vi.advanceTimersByTimeAsync(0)
    expect(paused).toBe(false)
    expect(useWizard.getState().open).toBe(true)
    finishWizard()
    await waiting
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

  it('saveCosts: zapisane – okno zamknięte, szkic nie wraca; zmiany z czasu zapisu nic nie dopisują', async () => {
    openWizard(draft({ step: 5 }))
    hold = false
    const p = saveCosts([])
    changeDraft((d) => ({ ...d, unticked: ['x'] }))
    expect(await p).toBe(true)
    expect(applied).toHaveLength(1)
    expect(useWizard.getState()).toMatchObject({ open: false, draft: null })
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_GAP_MS * 2)
    expect(saved).toHaveLength(0)
  })

  it('saveCosts: „Nic się nie zmienia” (0) albo nic nie wysłano (null) – okno i szkic zostają, szkic zapisuje się jak stoi', async () => {
    for (const result of [0, null]) {
      saved.length = 0
      applyResult = result
      openWizard(draft({ step: 5 }))
      const p = saveCosts([])
      changeDraft((d) => ({ ...d, unticked: ['y'] }))
      expect(await p).toBe(false)
      expect(useWizard.getState().open).toBe(true)
      expect(useWizard.getState().draft!.unticked).toEqual(['y'])
      await vi.advanceTimersByTimeAsync(DRAFT_SAVE_MS)
      expect(saved.map((d) => d.unticked)).toEqual([['y']])
      finishWizard()
    }
  })

  it('„Przerwij” w trakcie zapisu kosztów, który nic nie zapisał: po jego końcu szkic zapisany i okno zamknięte – prośba nie przepada (T3551)', async () => {
    openWizard(draft({ step: 5 }))
    freezeDraft(true)
    changeDraft((d) => ({ ...d, unticked: ['w'] }))
    let paused = false
    const waiting = pauseWizard().then(() => (paused = true))
    await vi.advanceTimersByTimeAsync(DRAFT_SAVE_GAP_MS)
    expect(paused).toBe(false)
    expect(saved).toHaveLength(0)
    freezeDraft(false)
    await waiting
    expect(saved.map((d) => d.unticked)).toEqual([['w']])
    expect(useWizard.getState()).toMatchObject({ open: false, draft: null })
  })
})
