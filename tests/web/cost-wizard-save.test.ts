// @vitest-environment jsdom
/**
 * Zapisy konfiguratora kosztów w oknie (D729, D730, D732 p.2; T3482, T3485): szkic, skala i podpowiedź jako pola liściowe `costWizard.*` rd.json
 * (każde pole w całości, reszta rd.json nietknięta), hook odczytu (stała wartość przy tym samym stanie – pułapka selektora), jeden zapis kosztów
 * (zmiana ustawień od daty paska, rekordy rutyn, szkic usunięty i podpowiedź zapisana w tym samym `edit`), linia „Zapisano koszty N wydarzeń · Cofnij”
 * i jej „Cofnij” (tylko to, co stoi jak po zapisie; wariant i rutyna bez własnego kosztu wracają do braku).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, EditEntry, EditOutcome, RdApi } from '@shared/api'
import { setAt } from '@shared/data/merge'
import { DEFAULT_SCALE, wizardItems, wizardSourcesOf, type WizardDraft, type WizardItem } from '@shared/engine/costWizard'
import type { Costs } from '@shared/model/categories'
import { rdFrom } from '@shared/model/rd'
import { routineFrom } from '@shared/model/routines'
import { settingsOn } from '@shared/model/settings'
import { addDays } from '@shared/time/zone'
import { applyWizard, DRAFT_KEPT_TEXT, dropDraft, saveDraft, saveScale, storedFrom, useWizardStored, wizardLineText, type WizardStored } from '@renderer/features/costWizard/costWizardSave'
import { resetSettingsFrom, saveSettingsFrom } from '@renderer/features/settings/settingsStore'
import { fieldText } from '@renderer/lib/recordText'
import { BROKEN_FILE_TEXT, reloadData, useData } from '@renderer/store/data'
import { useGroupLine } from '@renderer/store/groupLine'
import { useUi } from '@renderer/store/ui'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

const TODAY = '2026-12-01'
const TOMORROW = addDays(TODAY, 1)
const NOW = '2026-12-01T21:00:00.000Z'
const c = (head: number, emotions: number, senses: number, body: number): Costs => ({ head, emotions, senses, body })
const noPatterns = (): WizardDraft['patterns'] => ({ head: { light: null, heavy: null, regen: null }, emotions: { light: null, heavy: null, regen: null }, senses: { light: null, heavy: null, regen: null }, body: { light: null, heavy: null, regen: null } })
const draft = (over: Partial<WizardDraft> = {}): WizardDraft => ({ v: 1, begun: NOW, step: 2, scale: DEFAULT_SCALE, patterns: noPatterns(), values: {}, choices: {}, unticked: [], ...over })

/** The folder in memory: rd.json and the routines' records, every edit laid on them (field by field, as the queue does). */
let rdJson: Record<string, unknown>
let routines: Array<Record<string, unknown>>
let sent: EditEntry[][]
let answer: (list: EditEntry[]) => EditOutcome[]
const applied = (list: EditEntry[]): EditOutcome[] => list.map(() => ({ status: 'applied' as const }))

function lay(e: EditEntry): void {
  if (e.rel === 'rd.json') {
    rdJson = e.edits.reduce((r, x) => setAt(r, x.path, x.value) as Record<string, unknown>, rdJson)
    return
  }
  const id = e.rel.replace(/^routines\//, '').replace(/\.json$/, '')
  routines = routines.map((r) => (r.id === id ? (e.edits.reduce<unknown>((x, f) => setAt(x, f.path, f.value), r) as Record<string, unknown>) : r))
}

const view = (): DataView => ({ status: 'open', today: TODAY, folder: 'C:\\Dane', rd: rdJson, templates: [], lectures: [], requests: [], routines, series: [], seriesDays: {}, allDay: [], attachments: [], attachmentsMissing: [], computers: [], questions: [], problems: [] }) as unknown as DataView

/** The items as the screen has them now (the settings in force tomorrow – the bar's default). */
function itemsNow(): WizardItem[] {
  const s = useData.getState()
  return wizardItems(wizardSourcesOf(settingsOn(s.rd.settings, TOMORROW), s.rd, s.routines))
}

/** The last dated change of the settings in rd.json. */
const lastChange = () => (rdJson.settings as Array<{ from: string; at: number | null; made: number; patch: { categories: Record<string, { costs?: Costs; variants?: Array<Record<string, unknown>> }> } }>).at(-1)!
const routineRaw = (id: string) => routines.find((r) => r.id === id)!

beforeEach(async () => {
  rdJson = { schema: 1, settings: [], other: 'zostaje', costWizard: { future: 'pole nowszej wersji' } }
  routines = [
    { id: 'r1', name: 'Poranek', normal: [{ id: 's1', name: 'kawa', min: 10 }], worse: [], extra: 'zostaje' },
    { id: 'r2', name: 'Wieczór', normal: [], worse: [], costs: c(2, 2, 2, 2) }
  ]
  sent = []
  answer = applied
  resetSettingsFrom()
  ;(window as unknown as { rd: Partial<RdApi> }).rd = {
    dataView: () => Promise.resolve(view()),
    edit: (list: EditEntry[]): Promise<EditOutcome[]> => {
      sent.push(list)
      const out = answer(list)
      list.forEach((e, i) => {
        if (out[i]?.status === 'applied') lay(e)
      })
      return Promise.resolve(out)
    },
    logEvents: () => Promise.resolve([])
  }
  useGroupLine.setState({ lines: {} })
  useUi.setState({ page: 'settings', pick: null, toasts: [] })
  await reloadData()
})

describe('szkic, skala i podpowiedź w rd.json (T3482)', () => {
  it('szkic – jedno pole `costWizard.draft` w całości, z bazą; reszta rd.json (też nieznane pola) bez zmian; ten sam szkic – nic', async () => {
    const d1 = draft()
    expect(await saveDraft(d1)).toBe(true)
    expect(sent).toEqual([[{ rel: 'rd.json', edits: [{ path: ['costWizard', 'draft'], base: undefined, value: d1 }] }]])
    const d2 = draft({ step: 3, values: { 'c:inne': { head: 12 } } })
    expect(await saveDraft(d2)).toBe(true)
    expect(sent[1]).toEqual([{ rel: 'rd.json', edits: [{ path: ['costWizard', 'draft'], base: d1, value: d2 }] }])
    expect(await saveDraft(d2)).toBe(true)
    expect(sent).toHaveLength(2)
    expect(rdJson).toMatchObject({ other: 'zostaje', costWizard: { future: 'pole nowszej wersji', draft: d2 } })
  })

  it('skala – `costWizard.scale`; porzucenie szkicu – pole usunięte (baza – szkic)', async () => {
    await saveDraft(draft())
    expect(await saveScale([2, 4, 8, 16, 32, 64])).toBe(true)
    expect(sent[1]).toEqual([{ rel: 'rd.json', edits: [{ path: ['costWizard', 'scale'], base: undefined, value: [2, 4, 8, 16, 32, 64] }] }])
    expect(await dropDraft()).toBe(true)
    expect(sent[2]).toEqual([{ rel: 'rd.json', edits: [{ path: ['costWizard', 'draft'], base: draft(), value: undefined }] }])
    expect(rdJson.costWizard).toEqual({ future: 'pole nowszej wersji', scale: [2, 4, 8, 16, 32, 64] })
  })

  it('T3538: bez widoku folderu – false i dymek (nie po cichu)', async () => {
    useData.setState({ view: null })
    expect(await saveDraft(draft())).toBe(false)
    expect(await saveScale([2, 4, 8, 16, 32, 64])).toBe(false)
    expect(sent).toHaveLength(0)
    expect(useUi.getState().toasts.map((t) => t.text)).toEqual(['Nie da się teraz zapisać szkicu – folder danych niedostępny.', 'Nie da się teraz zapisać skali – folder danych niedostępny.'])
  })

  it('zapis, którego kolejka nie przyjęła (pytanie) – false', async () => {
    answer = (list) => list.map(() => ({ status: 'conflict' as const }))
    expect(await saveDraft(draft())).toBe(false)
  })

  it('odczyt: brak – same null; złe pola – null', () => {
    expect(storedFrom(undefined)).toEqual({ draft: null, scale: null, hint: null })
    expect(storedFrom({ draft: { v: 9 }, scale: [1, 2], hint: 'x' })).toEqual({ draft: null, scale: null, hint: null })
    expect(storedFrom({ scale: [2, 4, 8, 16, 32, 64] })).toEqual({ draft: null, scale: [2, 4, 8, 16, 32, 64], hint: null })
  })
})

describe('useWizardStored – hook okna', () => {
  let root: Root | null = null
  let host: HTMLElement | null = null
  const seen: WizardStored[] = []
  function Probe() {
    seen.push(useWizardStored())
    return null
  }
  afterEach(() => {
    act(() => root?.unmount())
    host?.remove()
    seen.length = 0
  })

  it('ta sama wartość przy tym samym stanie (bez pętli); nowy szkic z innego komputera – nowa; zmiana innego pola – ta sama', async () => {
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    await act(async () => root!.render(createElement(Probe)))
    const first = seen.at(-1)!
    expect(first).toEqual({ draft: null, scale: null, hint: null })
    rdJson = { ...rdJson, costWizard: { draft: draft({ step: 4 }) } }
    await act(async () => reloadData())
    const second = seen.at(-1)!
    expect(second.draft?.step).toBe(4)
    rdJson = { ...rdJson, other: 'zmienione' }
    await act(async () => reloadData())
    expect(seen.at(-1)).toBe(second)
    expect(seen.length).toBeLessThan(10)
  })
})

describe('jeden zapis kosztów i „Cofnij” (D729, T3485)', () => {
  const run = () =>
    draft({
      values: { 'c:inne': { emotions: 8 }, 'v:sprawy/przy-komputerze': { head: 10 }, 'r:r1': { head: -2 }, 'c:analiza': { head: 9 }, 'c:posilek': { body: 4 } },
      unticked: ['c:posilek'],
      patterns: { ...noPatterns(), head: { light: { key: 'c:analiza', word: 1 }, heavy: null, regen: null } }
    })

  it('jedno `edit` kosztów: zmiana ustawień od jutra (podkategoria, lista wariantów), rekord rutyny; po nim szkic usunięty i podpowiedź (T3535); linia „Zapisano koszty 3 wydarzeń”', async () => {
    await saveDraft(run())
    sent.length = 0
    expect(await applyWizard(itemsNow(), run())).toBe(3)
    expect(sent).toHaveLength(2)
    expect(sent[0]!.map((e) => e.rel)).toEqual(['rd.json', 'routines/r1.json'])
    expect(sent[1]).toEqual([{ rel: 'rd.json', edits: [{ path: ['costWizard', 'draft'], base: run(), value: undefined }, { path: ['costWizard', 'hint'], base: undefined, value: expect.objectContaining({ patterns: run().patterns }) }] }])
    const ch = lastChange()
    expect([ch.from, ch.at]).toEqual([TOMORROW, null])
    expect(ch.patch.categories.inne!.costs).toEqual(c(3, 8, 3, 3))
    expect(ch.patch.categories.sprawy!.variants).toEqual([{ id: 'przy-komputerze', name: 'Opłaty, zamówienia, wizyty', place: 'computer', costs: c(10, 3, 3, 3) }])
    expect(Object.keys(ch.patch.categories).sort()).toEqual(['inne', 'sprawy'])
    expect(routineRaw('r1')).toMatchObject({ costs: c(-2, 0, 3, 3), extra: 'zostaje' })
    const cw = rdJson.costWizard as Record<string, unknown>
    expect(cw.draft).toBeUndefined()
    expect(cw.future).toBe('pole nowszej wersji')
    const hint = cw.hint as { saved: string; patterns: unknown; values: unknown }
    expect(Number.isFinite(Date.parse(hint.saved))).toBe(true)
    expect(hint.patterns).toEqual(run().patterns)
    // The places of the rows written (not the unticked one, not those that change nothing).
    expect(hint.values).toEqual({ 'c:inne': { emotions: 8 }, 'v:sprawy/przy-komputerze': { head: 10 }, 'r:r1': { head: -2 } })
    expect(useGroupLine.getState().lines.settings?.text).toBe('Zapisano koszty 3 wydarzeń')
    expect(rdJson.other).toBe('zostaje')
  })

  it('„Cofnij”: wszystko, co stoi jak po zapisie – podkategoria nowym wpisem od tej samej daty, wariant i rutyna z powrotem bez własnego kosztu', async () => {
    await applyWizard(itemsNow(), run())
    const undo = useGroupLine.getState().lines.settings!.undo
    expect(typeof (await undo())).toBe('symbol')
    expect(sent).toHaveLength(3)
    const back = lastChange()
    expect([back.from, back.at]).toEqual([TOMORROW, null])
    expect(back.patch.categories.inne!.costs).toEqual(c(3, 3, 3, 3))
    expect(back.patch.categories.sprawy!.variants).toEqual([{ id: 'przy-komputerze', name: 'Opłaty, zamówienia, wizyty', place: 'computer', costs: null }])
    expect('costs' in routineRaw('r1')).toBe(false)
    expect(routineRaw('r1').extra).toBe('zostaje')
    expect(rdFrom(rdJson).settings.length).toBe(2)
    expect(settingsOn(rdFrom(rdJson).settings, TOMORROW).categories.sprawy!.variants[0]!.costs).toBeUndefined()
  })

  it('„Cofnij”: koszt zmieniony w międzyczasie zostaje, linia to mówi; rutyna z kosztem null wraca do null', async () => {
    routines = routines.map((r) => (r.id === 'r1' ? { ...r, costs: null } : r))
    await reloadData()
    await applyWizard(itemsNow(), run())
    routines = routines.map((r) => (r.id === 'r1' ? { ...r, costs: c(1, 1, 1, 1) } : r))
    rdJson = { ...rdJson, settings: [...(rdJson.settings as unknown[]), { id: 'x', from: TOMORROW, at: null, made: Date.now() + 1000, patch: { categories: { inne: { costs: c(5, 5, 5, 5) } } } }] }
    await reloadData()
    const undo = useGroupLine.getState().lines.settings!.undo
    expect(await undo()).toMatchObject({ text: 'Cofnięto · 2 koszty zmienione w międzyczasie – zostały' })
    expect(routineRaw('r1').costs).toEqual(c(1, 1, 1, 1))
    expect(lastChange().patch.categories.inne).toBeUndefined()
    expect(lastChange().patch.categories.sprawy!.variants![0]!.costs).toBeNull()
  })

  it('tylko pozycje z listy ekranu; „Zostaw” i odznaczone nic nie piszą', async () => {
    const shown = itemsNow().filter((i) => i.key !== 'r:r1')
    const d = { ...run(), choices: { 'c:inne': 'keep' as const } }
    expect(await applyWizard(shown, d)).toBe(1)
    expect(Object.keys(lastChange().patch.categories)).toEqual(['sprawy'])
    expect(sent.map((l) => l.map((e) => e.rel))).toEqual([['rd.json'], ['rd.json']])
    expect('costs' in routineRaw('r1')).toBe(false)
    expect(useGroupLine.getState().lines.settings?.text).toBe('Zapisano koszty 1 wydarzenia')
  })

  it('„Rutyny” schowane (D1130): zapis nie rusza rutyny, a jej liczby z przebiegu (albo z poprzedniej podpowiedzi) czekają w podpowiedzi', async () => {
    const old = { saved: NOW, patterns: noPatterns(), values: { 'r:r1': { head: 7 }, 'r:r2': { body: 5 } } }
    rdJson = { ...rdJson, general: { features: { routines: false } }, costWizard: { ...(rdJson.costWizard as object), hint: old } }
    await reloadData()
    // The screen lists no routine while they are put away (`useWizardItems`).
    expect(await applyWizard(itemsNow().filter((i) => i.kind !== 'routine'), run())).toBe(2)
    expect('costs' in routineRaw('r1')).toBe(false)
    expect((rdJson.costWizard as { hint: { values: unknown } }).hint.values).toEqual({ 'c:inne': { emotions: 8 }, 'v:sprawy/przy-komputerze': { head: 10 }, 'r:r1': { head: -2 }, 'r:r2': { body: 5 } })
  })

  it('nic do zapisu (T3535, zmienia T3497) – 0, komunikat; nic nie idzie: szkic i stara podpowiedź zostają', async () => {
    const old = { saved: NOW, patterns: noPatterns(), values: { 'c:inne': { head: 1 } } }
    rdJson = { ...rdJson, costWizard: { ...(rdJson.costWizard as object), hint: old } }
    await reloadData()
    const d = draft({ values: { 'c:analiza': { head: 9 } } })
    await saveDraft(d)
    sent.length = 0
    expect(await applyWizard(itemsNow(), d)).toBe(0)
    expect(sent).toHaveLength(0)
    expect((rdJson.settings as unknown[]).length).toBe(0)
    expect((rdJson.costWizard as Record<string, unknown>).draft).toEqual(d)
    expect((rdJson.costWizard as Record<string, unknown>).hint).toEqual(old)
    expect(useUi.getState().toasts.map((t) => t.text)).toContain('Nic się nie zmienia – koszty zostały, jakie były.')
    expect(useGroupLine.getState().lines.settings).toBeUndefined()
  })

  it('zmiana ustawień jako pytanie – linia liczy tylko zapisane, mówi o niezapisanych; coś zapisane – szkic usunięty', async () => {
    await saveDraft(run())
    answer = (list) => list.map((e, i) => (i === 0 && e.rel === 'rd.json' && e.edits.some((x) => x.path[0] === 'settings') ? { status: 'conflict' as const } : { status: 'applied' as const }))
    expect(await applyWizard(itemsNow(), run())).toBe(1)
    expect(useGroupLine.getState().lines.settings?.text).toBe('Zapisano koszty 1 wydarzenia · 2 niezapisane')
    expect((rdJson.costWizard as Record<string, unknown>).draft).toBeUndefined()
  })

  it('T3535: wszystkie koszty jako pytanie albo odmowa – szkic nie znika, podpowiedź się nie zapisuje', async () => {
    await saveDraft(run())
    sent.length = 0
    answer = (list) => list.map((e) => (e.rel === 'routines/r1.json' ? { status: 'broken' as const } : e.edits.some((x) => x.path[0] === 'settings') ? { status: 'conflict' as const } : { status: 'applied' as const }))
    expect(await applyWizard(itemsNow(), run())).toBe(0)
    expect(sent).toHaveLength(1)
    expect((rdJson.costWizard as Record<string, unknown>).draft).toEqual(run())
    expect((rdJson.costWizard as Record<string, unknown>).hint).toBeUndefined()
    expect(useGroupLine.getState().lines.settings).toBeUndefined()
  })

  it('T3537 cofnięte (r2): `made` – zegar w turze zapisu, jak każda zmiana ustawień; późniejsza zwykła zmiana z tą samą datą „od” leży na wierzchu, mimo zmiany drugiego komputera z zegarem 2 dni z przodu', async () => {
    const t0 = Date.now()
    const clock = vi.spyOn(Date, 'now').mockReturnValue(t0)
    try {
      rdJson = { ...rdJson, settings: [{ id: 'z', from: TOMORROW, at: null, made: t0 + 2 * 86_400_000, patch: { categories: { analiza: { costs: c(4, 4, 4, 4) } } } }] }
      await reloadData()
      expect(await applyWizard(itemsNow(), draft({ values: { 'c:inne': { emotions: 8 } } }))).toBe(1)
      expect(lastChange().made).toBe(t0)
      clock.mockReturnValue(t0 + 1000)
      expect(await saveSettingsFrom({ categories: { inne: { costs: c(6, 6, 6, 6) } } }, { from: TOMORROW, at: null })).toBe(true)
      expect(settingsOn(rdFrom(rdJson).settings, TOMORROW).categories.inne!.costs).toEqual(c(6, 6, 6, 6))
    } finally {
      clock.mockRestore()
    }
  })

  it('T3537 cofnięte (r2): „Cofnij” konfiguratora – `made` z zegara w jego turze, nie po zmianie drugiego komputera z zegarem z przodu', async () => {
    const t0 = Date.now()
    const clock = vi.spyOn(Date, 'now').mockReturnValue(t0)
    try {
      rdJson = { ...rdJson, settings: [{ id: 'z', from: TOMORROW, at: null, made: t0 + 2 * 86_400_000, patch: { categories: { analiza: { costs: c(4, 4, 4, 4) } } } }] }
      await reloadData()
      await applyWizard(itemsNow(), draft({ values: { 'c:inne': { emotions: 8 } } }))
      clock.mockReturnValue(t0 + 1000)
      await useGroupLine.getState().lines.settings!.undo()
      expect(lastChange().made).toBe(t0 + 1000)
      expect(lastChange().patch.categories.inne!.costs).toEqual(c(3, 3, 3, 3))
    } finally {
      clock.mockRestore()
    }
  })

  it('r3: „Cofnij” – `made` nigdy pod zmianą, którą cofa (zegar cofnięty po zapisie, ta sama milisekunda)', async () => {
    const t0 = Date.now()
    const clock = vi.spyOn(Date, 'now').mockReturnValue(t0)
    try {
      await applyWizard(itemsNow(), draft({ values: { 'c:inne': { emotions: 8 } } }))
      expect(lastChange().made).toBe(t0)
      // The clock went back (a correction of the system's time).
      clock.mockReturnValue(t0 - 60_000)
      await useGroupLine.getState().lines.settings!.undo()
      expect(lastChange().made).toBe(t0 + 1)
      expect(settingsOn(rdFrom(rdJson).settings, TOMORROW).categories.inne!.costs).toEqual(c(3, 3, 3, 3))
    } finally {
      clock.mockRestore()
    }
  })

  it('T3554: zapis przykryty przez późniejszą zmianę (ta sama data „od”, zegar 2 dni z przodu) – liczy się jak zapisany, linia to mówi, „Cofnij” przywraca i jego; podpowiedź bez niego', async () => {
    const t0 = Date.now()
    rdJson = { ...rdJson, settings: [{ id: 'z', from: TOMORROW, at: null, made: t0 + 2 * 86_400_000, patch: { categories: { inne: { costs: c(4, 4, 4, 4) } } } }] }
    await reloadData()
    await saveDraft(draft())
    expect(await applyWizard(itemsNow(), draft({ values: { 'c:inne': { emotions: 8 }, 'r:r1': { head: -2 } } }))).toBe(2)
    expect(settingsOn(rdFrom(rdJson).settings, TOMORROW).categories.inne!.costs).toEqual(c(4, 4, 4, 4))
    expect(useGroupLine.getState().lines.settings?.text).toBe('Zapisano koszty 2 wydarzeń · 1 przykryte przez późniejszą zmianę')
    const cw = rdJson.costWizard as { draft?: unknown; hint: { values: unknown } }
    expect(cw.draft).toBeUndefined()
    expect(cw.hint.values).toEqual({ 'r:r1': { head: -2 } })
    const changes = (rdJson.settings as unknown[]).length
    expect(typeof (await useGroupLine.getState().lines.settings!.undo())).toBe('symbol')
    // Both back: the routine, and the configurator's layer of the covered subcategory (a change of its own, its cost before).
    expect((rdJson.settings as unknown[]).length).toBe(changes + 1)
    expect(lastChange().patch.categories.inne!.costs).toEqual(c(4, 4, 4, 4))
    expect('costs' in routineRaw('r1')).toBe(false)
  })

  it('T3550: widok po zapisie nieodczytany (nie ma w nim tej zmiany) – nic nie jest „przykryte” na zapas', async () => {
    const rd = (window as unknown as { rd: Partial<RdApi> }).rd
    const plain = rd.edit!
    rd.edit = async (list) => {
      const out = await plain(list)
      rd.dataView = () => Promise.reject(new Error('main process busy'))
      return out
    }
    expect(await applyWizard(itemsNow(), draft({ values: { 'c:inne': { emotions: 8 } } }))).toBe(1)
    expect(useGroupLine.getState().lines.settings?.text).toBe('Zapisano koszty 1 wydarzenia')
  })

  it('T3554: wszystko przykryte – też linia z „Cofnij”, bez osobnego dymku; szkic usunięty', async () => {
    const t0 = Date.now()
    rdJson = { ...rdJson, settings: [{ id: 'z', from: TOMORROW, at: null, made: t0 + 2 * 86_400_000, patch: { categories: { inne: { costs: c(4, 4, 4, 4) } } } }] }
    await reloadData()
    const d = draft({ values: { 'c:inne': { emotions: 8 } } })
    await saveDraft(d)
    expect(await applyWizard(itemsNow(), d)).toBe(1)
    expect(useGroupLine.getState().lines.settings?.text).toBe('Zapisano koszty 1 wydarzenia · 1 przykryte przez późniejszą zmianę')
    expect(useUi.getState().toasts).toEqual([])
    expect((rdJson.costWizard as Record<string, unknown>).draft).toBeUndefined()
  })

  it('T3547 (r3): koszty zapisane, szkic nie – jeden dymek: pytanie kolejki nie mówi osobno; uszkodzony plik – tylko jego powód', async () => {
    await saveDraft(run())
    answer = (list) => list.map((e) => (e.edits.some((x) => x.path[0] === 'costWizard') ? { status: 'conflict' as const } : { status: 'applied' as const }))
    expect(await applyWizard(itemsNow(), run())).toBe(3)
    expect(useUi.getState().toasts.map((t) => t.text)).toEqual([DRAFT_KEPT_TEXT])
    expect(DRAFT_KEPT_TEXT).toBe('Koszty zapisane. Szkic i podpowiedź tego przebiegu nie zapisały się – w Ustawieniach „Konfigurator kosztów” → „Zacznij od nowa” usunie szkic.')
    expect(useGroupLine.getState().lines.settings?.text).toBe('Zapisano koszty 3 wydarzeń')
    useUi.setState({ toasts: [] })
    answer = (list) => list.map((e) => (e.edits.some((x) => x.path[0] === 'costWizard') ? { status: 'broken' as const } : { status: 'applied' as const }))
    await applyWizard(itemsNow(), draft({ values: { 'c:projekty': { head: 1 } } }))
    expect(useUi.getState().toasts.map((t) => t.text)).toEqual([BROKEN_FILE_TEXT])
  })

  it('T3547 (r4): szkic i podpowiedź nie wysłane (odmowa przed kolejką) – też dymek o szkicu', async () => {
    const rd = (window as unknown as { rd: Partial<RdApi> }).rd
    const plain = rd.edit!
    rd.edit = (list) => (list.some((e) => e.edits.some((x) => x.path[0] === 'costWizard')) ? Promise.reject(new Error('kolejka niedostępna')) : plain(list))
    expect(await applyWizard(itemsNow(), run())).toBe(3)
    expect(useUi.getState().toasts.map((t) => t.text)).toContain(DRAFT_KEPT_TEXT)
  })

  it('odmiana linii (jak `costsCount`)', () => {
    expect([1, 2, 5, 12, 22, 101].map((n) => wizardLineText(n))).toEqual([
      'Zapisano koszty 1 wydarzenia',
      'Zapisano koszty 2 wydarzeń',
      'Zapisano koszty 5 wydarzeń',
      'Zapisano koszty 12 wydarzeń',
      'Zapisano koszty 22 wydarzeń',
      'Zapisano koszty 101 wydarzeń'
    ])
    expect(wizardLineText(3, 1)).toBe('Zapisano koszty 3 wydarzeń · 1 niezapisane')
  })

  it('routineFrom: rutyna bez pola kosztu po „Cofnij” czyta się jak przed zapisem', async () => {
    await applyWizard(itemsNow(), run())
    await useGroupLine.getState().lines.settings!.undo()
    expect(routineFrom(routineRaw('r1'))!.costs).toBeNull()
  })
})

describe('pytanie i historia mówią o polach konfiguratora po ludzku (T3501)', () => {
  it('„konfigurator kosztów: szkic / skala / podpowiedź”; inne pole – jak dotąd', () => {
    const n = { rd: rdFrom(undefined) }
    expect(fieldText('rd.json', ['costWizard', 'draft'], n)).toBe('konfigurator kosztów: szkic')
    expect(fieldText('rd.json', ['costWizard', 'scale'], n)).toBe('konfigurator kosztów: skala')
    expect(fieldText('rd.json', ['costWizard', 'hint'], n)).toBe('konfigurator kosztów: podpowiedź')
    expect(fieldText('rd.json', ['costWizard', 'draft', 'values', 'c:inne', 'head'], n)).toBe('konfigurator kosztów: szkic')
    expect(fieldText('rd.json', ['costWizard'], n)).toBe('konfigurator kosztów')
    expect(fieldText('rd.json', ['nowsze', 'pole'], n)).toBe('inne ustawienie')
  })
})
