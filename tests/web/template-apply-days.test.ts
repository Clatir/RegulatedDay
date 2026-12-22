/**
 * „Zastosuj do… → Dziś” w oknie (D546, D547, D550, bez DOM): z blokami minionymi do zaliczenia zmiana plików dni i ich fakty idą JEDNYM
 * krokiem procesu głównego (`applyTemplateDays`, nie `edit`); linia liczy to, co przyjął – reszta „bez zaliczenia” z powodem, dzień zamknięty
 * „punkty przeliczono”; odmowa kroku – nic nie zapisane. „Cofnij”: najpierw ocena (`judgeTemplateUndo` – odmowa: nic, linia zostaje), potem
 * pliki i fakty jednym krokiem (`undoTemplateDays`), blok zmieniony od tego czasu zostaje. „Nie dodawaj minionych” – zwykła zmiana.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DataView, DayData, EditEntry, RawRecord, RdApi, TemplateApplyResult, TemplateUndoJudged } from '@shared/api'
import { setAt } from '@shared/data/merge'
import { templateBlockId } from '@shared/engine/createDay'
import type { DayRun } from '@shared/engine/templateApply'
import { dayFileFrom, planBlock, type Template } from '@shared/model/plan'
import { placeLogical } from '@shared/time/day'
import { applyToDays, keepBlocks } from '@renderer/features/templates/applyDays'
import { sessionBlockId } from '@shared/engine/createDay'
import { useData } from '@renderer/store/data'
import { UndoNotDone, useGroupLine } from '@renderer/store/groupLine'
import { useUi } from '@renderer/store/ui'

// Thursday at 10:00 – the window's clock and the day's „now”. The default day has sessions 08:00–11:00 and 14:00–17:00.
const THU = '2026-11-19'
const AT = placeLogical(THU, 10 * 60)

const empty: Template = { id: 'zwykly', name: 'Zwykły', dayType: 'zwykly', weekdays: [], archived: false, versions: [{ from: '2026-01-01', budgetMin: null, maxMin: null, blocks: [] }] }
const training: Template = {
  id: 'trening',
  name: 'Trening',
  dayType: 'zwykly',
  // Wednesday's own – never the template of the Thursday of the test.
  weekdays: [3],
  archived: false,
  versions: [
    {
      from: '2026-01-01',
      budgetMin: null,
      maxMin: null,
      blocks: [
        planBlock({ id: 'rano', categoryId: 'sport', startMin: 6 * 60, durationMin: 60, origin: 'template' }),
        planBlock({ id: 'po', categoryId: 'journaling', anchor: 'rano', durationMin: 15, origin: 'template' }),
        planBlock({ id: 'wieczor', categoryId: 'nauka', startMin: 21 * 60, durationMin: 60, origin: 'template' })
      ]
    }
  ]
}
const id = (b: string) => templateBlockId(THU, 'trening', b)
const dateOf = (rel: string) => /(\d{4}-\d{2}-\d{2})\.json$/.exec(rel)![1]!
const WRITTEN = ['pca-1', 'pca-2', 'pca-3', 'pca-4']

const data = useData.getState()
afterEach(() => {
  delete (globalThis as { window?: unknown }).window
  useData.setState(data, true)
  useUi.setState({ toasts: [] })
  useGroupLine.setState({ lines: {} })
})

type Facts = TemplateApplyResult['facts'][number]
function stub(o: { facts?: Partial<Facts>; apply?: Error; judged?: TemplateUndoJudged; withdrawn?: string; pending?: boolean; undoAsked?: boolean; stayed?: string[]; runs?: DayRun[] } = {}) {
  const files: Record<string, RawRecord | null> = {}
  const lay = (entries: EditEntry[]) =>
    entries.map((e) => {
      const date = dateOf(e.rel)
      files[date] = e.remove ? null : e.edits.reduce<RawRecord>((r, f) => setAt(r, f.path, f.value) as RawRecord, e.create ? {} : (files[date] ?? {}))
      return { status: 'applied' as const }
    })
  const rd: Partial<RdApi> = {
    dayFiles: async (dates) => Object.fromEntries(dates.map((d) => [d, files[d] ?? null])),
    dayData: async (date) => ({ date, dayFile: files[date] ?? null, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false }) as DayData,
    edit: vi.fn(async (entries: EditEntry[]) => lay(entries)),
    applyTemplateDays: vi.fn(async (entries: EditEntry[]) => {
      if (o.apply) throw o.apply
      if (o.withdrawn) return { outcomes: entries.map(() => ({ status: 'withdrawn' as const, why: o.withdrawn })), facts: [{ day: THU, written: [], taken: [], skipped: [], closed: false, regradeFailed: null }] }
      // Waiting for the folder: this computer sees the change already (its queue), the folder does not.
      if (o.pending) return { outcomes: lay(entries).map(() => ({ status: 'waiting' as const, why: 'plik zajęty' })), facts: [{ day: THU, written: [], taken: [], skipped: [], closed: false, regradeFailed: null, pending: 'pca-q1' }] }
      return { outcomes: lay(entries), facts: [{ day: THU, written: WRITTEN, taken: [id('rano'), id('po')], skipped: [], closed: false, regradeFailed: null, ...o.facts }] }
    }),
    judgeTemplateUndo: vi.fn(async () => o.judged ?? { ok: true as const, kept: [{ day: THU, blocks: [] }] }),
    undoTemplateDays: vi.fn(async (entries: EditEntry[]) =>
      o.undoAsked
        ? { ok: true as const, outcomes: entries.map(() => ({ status: 'withdrawn' as const, why: 'changed' })), undone: [], notUndone: [THU], closed: [], regradeLater: [], regradeFailed: [] }
        : { ok: true as const, outcomes: lay(entries), undone: [{ day: THU, blocks: [], stayed: o.stayed ?? [] }], notUndone: [], closed: [], regradeLater: [], regradeFailed: [] }
    ),
    dayRuns: vi.fn(async () => o.runs ?? []),
    dataView: async () => ({ today: THU }) as DataView
  }
  ;(globalThis as unknown as { window: { rd: Partial<RdApi> } }).window = { rd }
  useData.setState({ view: { today: THU } as DataView, templates: [empty, training] })
  return { files, rd }
}
const inPlan = (files: Record<string, RawRecord | null>) => {
  const f = dayFileFrom(files[THU] ?? {}, THU)
  return f.blocks.map((b) => b.id).filter((x) => !f.cancelled.includes(x))
}
const line = () => useGroupLine.getState().lines.template!

describe('„Zastosuj” dziś – plik i fakty jednym krokiem (D547)', () => {
  it('„Dodaj jako zrealizowane”: jedno `applyTemplateDays` z blokami do zaliczenia, bez osobnego `edit`; „Cofnij” – ocena, potem pliki i fakty razem', async () => {
    const s = stub()
    expect(await applyToDays(training, [THU], 'fill', { hours: 'plan', past: 'done' }, AT)).toBe(true)
    expect(s.rd.edit).not.toHaveBeenCalled()
    expect(s.rd.applyTemplateDays).toHaveBeenCalledWith([expect.objectContaining({ rel: expect.stringContaining(THU) })], [{ day: THU, ids: [id('rano'), id('po')], entry: 0, template: 'trening', choice: { hours: 'plan', past: 'done' } }])
    expect(inPlan(s.files).sort()).toEqual([id('po'), id('rano'), id('wieczor')].sort())
    expect(line().text).toBe('„Trening” – 1 dzień: dodano 3 bloki (w tym 2 zrealizowane)')
    await line().undo()
    expect(s.rd.judgeTemplateUndo).toHaveBeenCalledWith([{ day: THU, written: WRITTEN }])
    expect(s.rd.undoTemplateDays).toHaveBeenCalledWith([expect.objectContaining({ rel: expect.stringContaining(THU) })], [{ day: THU, written: WRITTEN, entry: 0 }], [{ day: THU, blocks: [] }])
    expect(inPlan(s.files)).toEqual([])
  })

  it('proces główny przyjął mniej: w linii „bez zaliczenia” z powodem; dzień zamknięty – „punkty przeliczono”', async () => {
    stub({ facts: { taken: [id('rano')], skipped: [{ id: id('po'), why: 'ran' }], closed: true } })
    await applyToDays(training, [THU], 'fill', { hours: 'plan', past: 'done' }, AT)
    expect(line().text).toBe('„Trening” – 1 dzień: dodano 3 bloki (w tym 1 zrealizowany) · 1 bez zaliczenia (w tym czasie coś trwało) · 1 dzień był zamknięty – punkty przeliczono')
  })

  it('odmowa kroku – nic nie zapisane, okno zostaje', async () => {
    const s = stub({ apply: new Error('nie wszystkie logi dnia 2026-11-19 są teraz czytelne – spróbuj za chwilę') })
    expect(await applyToDays(training, [THU], 'fill', { hours: 'plan', past: 'done' }, AT)).toBe(false)
    expect(inPlan(s.files)).toEqual([])
    expect(useUi.getState().toasts.map((t) => t.text).join(' ')).toContain('nie wszystkie logi dnia')
  })

  it('N23 (T2849): „Cofnij” w dwóch próbach – pierwsza cofa dzień, ale proces główny mówi „nie cofnięto” (`notUndone`), druga nic nie zapisuje – „Cofnięto” stosu z obu', async () => {
    const s = stub()
    await applyToDays(training, [THU], 'fill', { hours: 'plan', past: 'done' }, AT)
    const orig = s.rd.undoTemplateDays!
    s.rd.undoTemplateDays = vi.fn(async (...a: Parameters<NonNullable<RdApi['undoTemplateDays']>>) => ({ ...(await orig(...a)), notUndone: [THU] })) as RdApi['undoTemplateDays']
    await expect(line().undo()).rejects.toBeInstanceOf(UndoNotDone)
    s.rd.undoTemplateDays = orig
    // The day stands as the first try left it (taken back): nothing to write – „changed since”, said; the first try took a day back.
    const second = (await line().undo()) as { text?: string; done?: unknown }
    expect(second.text).toBe('1 dzień zmieniony od tego czasu – został')
    expect(typeof second.done).toBe('symbol')
  })

  it('„Cofnij” odmówione przy ocenie – nic nie cofnięte, linia zostaje', async () => {
    const s = stub({ judged: { ok: false, why: 'tych zdarzeń nie ma już w logu dnia' } })
    await applyToDays(training, [THU], 'fill', { hours: 'plan', past: 'done' }, AT)
    await expect(line().undo()).rejects.toBeInstanceOf(UndoNotDone)
    expect(s.rd.undoTemplateDays).not.toHaveBeenCalled()
    expect(inPlan(s.files)).toHaveLength(3)
  })

  it('„Cofnij” z blokiem zmienionym od tego czasu: ten blok zostaje w pliku, reszta wraca; komunikat o nim', async () => {
    const s = stub({ judged: { ok: true, kept: [{ day: THU, blocks: [id('rano')] }] } })
    await applyToDays(training, [THU], 'fill', { hours: 'plan', past: 'done' }, AT)
    // Taken back by the main process: the words with `UNDO_DONE` (N23, T2839).
    expect(await line().undo()).toMatchObject({ text: '1 blok zmieniony od tego czasu – został' })
    expect(s.rd.undoTemplateDays).toHaveBeenCalledWith(expect.any(Array), [{ day: THU, written: WRITTEN, entry: 0 }], [{ day: THU, blocks: [id('rano')] }])
    expect(inPlan(s.files)).toEqual([id('rano')])
  })

  it('„Nie dodawaj minionych”: zwykła zmiana bez faktów, minione policzone w linii', async () => {
    const s = stub()
    expect(await applyToDays(training, [THU], 'fill', { hours: 'plan', past: 'skip' }, AT)).toBe(true)
    expect(inPlan(s.files)).toEqual([id('wieczor')])
    expect(s.rd.applyTemplateDays).not.toHaveBeenCalled()
    expect(s.rd.edit).toHaveBeenCalledTimes(1)
    expect(line().text).toBe('„Trening” – 1 dzień: dodano 1 blok · pominięto 2 (minione)')
  })
})

describe('runda 2 (T1950–T1955)', () => {
  it('dzień, którego zmiany kolejka nie przyjęła (zmiana na innym komputerze): nic w planie, okno zostaje, powód w tekście', async () => {
    const s = stub({ withdrawn: 'changed' })
    expect(await applyToDays(training, [THU], 'fill', { hours: 'plan', past: 'done' }, AT)).toBe(false)
    expect(inPlan(s.files)).toEqual([])
    expect(useGroupLine.getState().lines.template).toBeUndefined()
    expect(useUi.getState().toasts.map((t) => t.text)).toContain('Nic nie zapisano · 19.11.2026: nie zapisano (zmieniony na innym komputerze) – zastosuj jeszcze raz')
  })

  it('plik uszkodzony: tekst o przywróceniu z Historii', async () => {
    stub({ withdrawn: 'broken' })
    await applyToDays(training, [THU], 'fill', { hours: 'plan', past: 'done' }, AT)
    expect(useUi.getState().toasts.map((t) => t.text).join(' ')).toContain('19.11.2026: nie zapisano – Plik jest uszkodzony')
  })

  it('D552: dzień czeka na folder – linia mówi, że zaliczenia dopiszą się po zapisie; „Cofnij” wycofuje czekający wpis', async () => {
    const s = stub({ pending: true })
    expect(await applyToDays(training, [THU], 'fill', { hours: 'plan', past: 'done' }, AT)).toBe(true)
    expect(line().text).toBe('„Trening” – 1 dzień: dodano 3 bloki · 1 dzień czeka na folder – zaliczenia dopiszą się po zapisie')
    await line().undo()
    expect(s.rd.undoTemplateDays).toHaveBeenCalledWith(expect.any(Array), [{ day: THU, written: [], entry: 0, pending: 'pca-q1' }], [{ day: THU, blocks: [] }])
  })

  it('„Cofnij”: blok, który po odwrotności został w planie (zmiana z innego komputera), liczony jako „został”', async () => {
    stub({ stayed: [id('rano')] })
    await applyToDays(training, [THU], 'fill', { hours: 'plan', past: 'done' }, AT)
    // Taken back by the main process: the words with `UNDO_DONE` (N23, T2839).
    expect(await line().undo()).toMatchObject({ text: '1 blok zmieniony od tego czasu – został' })
  })

  it('„Cofnij”, którego dzień proces główny nie cofnął (zmiana z innego komputera): linia zostaje, kolejne „Cofnij” próbuje tego dnia', async () => {
    const s = stub({ undoAsked: true })
    await applyToDays(training, [THU], 'fill', { hours: 'plan', past: 'done' }, AT)
    await expect(line().undo()).rejects.toBeInstanceOf(UndoNotDone)
    expect(useUi.getState().toasts.map((t) => t.text).join(' ')).toContain('nie cofnięto')
    await expect(line().undo()).rejects.toBeInstanceOf(UndoNotDone)
    expect(s.rd.undoTemplateDays).toHaveBeenCalledTimes(2)
  })

  it('„coś trwało” w oknie z dnia, jaki widzi pasek (`dayRuns` – z końcami zamknięcia aplikacji), jak w kroku procesu głównego', async () => {
    // `dayRuns` answers indexes of the day's grid (review r3): 06:30–06:50 of a day of 24 h.
    const s = stub({ runs: [{ block: 'x', start: 6 * 60 + 30 - 240, end: 6 * 60 + 50 - 240 }] })
    await applyToDays(training, [THU], 'fill', { hours: 'plan', past: 'done' }, AT)
    expect(s.rd.dayRuns).toHaveBeenCalledWith(THU)
    expect(inPlan(s.files)).toEqual([id('wieczor')])
    expect(line().text).toBe('„Trening” – 1 dzień: dodano 1 blok · pominięto 2 (w tym czasie coś trwało)')
  })

  it('keepBlocks: blok zostaje nieodwołany także przy liście odwołań; odpowiedź sesji – jak w pliku teraz („nie” nie wraca)', () => {
    const ny = sessionBlockId(THU, 'ny')
    const now: RawRecord = { schema: 1, date: THU, cancelled: [], sessions: {} }
    const inverse: EditEntry = { rel: `days/2026/${THU}.json`, edits: [{ path: ['cancelled'], base: [], value: ['x'] }, { path: ['sessions', 'ny'], base: undefined, value: 'no' }] }
    const e = keepBlocks(inverse, now, ['x', ny], THU)
    const after = (e?.edits ?? []).reduce<RawRecord>((r, f) => setAt(r, f.path, f.value) as RawRecord, { ...now })
    const f = dayFileFrom(after, THU)
    expect(f.cancelled).not.toContain('x')
    expect(f.sessions?.ny).toBeUndefined()
  })
})
