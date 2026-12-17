// @vitest-environment jsdom
/**
 * D1073 (A8) – the review of the calibration: „Zatwierdź wszystkie (N)” on top (from two proposals still waiting; after an answer „Zatwierdź pozostałe (M)”),
 * the line „Zatwierdzono N propozycji · Cofnij”. The bulk click writes what each single „Zatwierdź” writes (the same functions), and „Cofnij” takes
 * back only what the click approved and is still as it left it. Files in memory: rd.json and the templates, written through the queue's `edit`.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CalibrationScreen, DataView, EditEntry, RawRecord } from '@shared/api'
import type { Costs } from '@shared/model/categories'
import type { CostProposal, TimeProposal } from '@shared/engine/calibration'
import { setAt } from '@shared/data/merge'
import { templateJson } from '@shared/model/defaults'
import { planBlock, templateFrom, type Template } from '@shared/model/plan'
import { calibrationReviewFrom, proposalKey, rdFrom } from '@shared/model/rd'
import { settingsOn } from '@shared/model/settings'
import { bulkApproveLabel, bulkApprovedText, CalibrationReview } from '@renderer/features/calibration/CalibrationReview'
import { resetUndoStack, useUndoStack } from '@renderer/lib/undoStack'
import { isSaved, trySaveRd, useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'
import { undoLast, undoSettled } from '@renderer/store/undo'
import { withSettingsChange } from '@renderer/features/settings/settingsStore'

vi.mock('@renderer/features/settings/settingsStore', async (orig) => {
  const real = await orig<typeof import('@renderer/features/settings/settingsStore')>()
  const data = await import('@renderer/store/data')
  return {
    ...real,
    // As the real one without the day's snapshot (it reads the whole day): the entry is written in the turn of the save, from rd.json as it is then.
    saveSettingsFrom: vi.fn(async (patch: unknown, f: { from: string; at: number | null }) => {
      let changed = false
      const out = await data.trySaveRd((raw) => {
        const p = typeof patch === 'function' ? (patch as (r: RawRecord) => Record<string, unknown> | null)(raw) : (patch as Record<string, unknown>)
        if (!p) return raw
        changed = true
        return real.withSettingsChange(raw, p, f.from, f.at)
      })
      return changed && data.isSaved(out)
    })
  }
})

const TODAY = '2026-11-18'
const C = (head: number, emotions: number, senses: number, body: number) => ({ head, emotions, senses, body })
const tpl = (id: string, block: string, cat: string, min: number): Template => ({
  id,
  name: `Szablon ${id}`,
  dayType: 'zwykly',
  weekdays: [],
  archived: false,
  versions: [{ from: '2026-09-01', blocks: [planBlock({ id: block, categoryId: cat, startMin: 600, durationMin: min })], budgetMin: null, maxMin: null }]
})
const T1 = tpl('t1', 'a', 'analiza', 60)
const T2 = tpl('t2', 'b', 'nauka', 30)
const timeA: TimeProposal = { category: 'analiza', samples: 8, multiplier: 1.25, blocks: [{ template: 't1', block: 'a', fromMin: 60, toMin: 75 }] }
const timeN: TimeProposal = { category: 'nauka', samples: 6, multiplier: 1.5, blocks: [{ template: 't2', block: 'b', fromMin: 30, toMin: 45 }] }
const costA: CostProposal = { category: 'analiza', variant: null, days: 6, hours: 9, from: C(9, 3, 3, 0), to: C(10, 3, 3, 0) }
const costV: CostProposal = { category: 'nauka', variant: 'sluchanie', days: 6, hours: 9, from: C(6, 0, 0, 0), to: C(7, 0, 0, 0) }
const KEYS = { timeA: proposalKey('time', 'analiza'), timeN: proposalKey('time', 'nauka'), costA: proposalKey('cost', 'analiza', null), costV: proposalKey('cost', 'nauka', 'sluchanie') }

let files: Map<string, RawRecord>
/** What the queue answers for the next edit (the key is the file's name), instead of „applied” – nothing written then. */
let refuse: Set<string>
const screen = (more: Partial<CalibrationScreen> = {}): CalibrationScreen => ({ period: null, time: [timeA, timeN], costs: [costA, costV], felt: {}, prompt: 'morning', deferrals: 0, reviewed: null, applied: [], ...more })

function applyEdit(e: EditEntry): void {
  if (e.remove) return void files.delete(e.rel)
  let rec = (e.create ? { schema: 1 } : { ...files.get(e.rel)! }) as unknown
  for (const x of e.edits) rec = setAt(rec, x.path, x.value)
  files.set(e.rel, rec as RawRecord)
}
const dataView = (): DataView =>
  ({
    status: 'open',
    today: TODAY,
    folder: 'A',
    problems: [],
    rd: files.get('rd.json') ?? null,
    templates: [...files].filter(([k]) => k.startsWith('templates/')).map(([, v]) => v),
    lectures: [],
    requests: [],
    routines: [],
    series: [],
    seriesDays: {},
    allDay: []
  }) as unknown as DataView

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
let root: Root | null = null
let host: HTMLElement | null = null
const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
const fresh = async (screenNow: CalibrationScreen = screen(), templates: Template[] = [T1, T2]) => {
  files = new Map<string, RawRecord>([['rd.json', { schema: 1 }], ...templates.map((t): [string, RawRecord] => [`templates/${t.id}.json`, templateJson(t, null)])])
  refuse = new Set()
  ;(window as unknown as { rd: unknown }).rd = {
    edit: async (list: EditEntry[]) =>
      list.map((e) => {
        if (refuse.has(e.rel)) return { status: 'conflict' }
        applyEdit(e)
        return { status: 'applied' }
      }),
    logEvents: async () => undefined,
    dataView: async () => dataView(),
    onData: () => () => undefined
  }
  resetUndoStack()
  useUi.setState({ toasts: [] })
  const { reloadData } = await import('@renderer/store/data')
  await reloadData(true)
  act(() => {
    root?.unmount()
    host?.remove()
  })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CalibrationReview, { todayType: 'zwykly', initial: screenNow, onClose: () => undefined })))
  await flush()
}
afterEach(async () => {
  await undoSettled()
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  useData.setState({ view: null })
})
beforeEach(() => {
  vi.useRealTimers()
})

const el = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = async (id: string) => {
  await act(async () => void el(id)!.click())
  await flush()
  await act(async () => void (await undoSettled()))
}
const rdNow = () => rdFrom(files.get('rd.json') ?? undefined)
const costOf = (category: string, variant: string | null = null) => {
  const cat = settingsOn(rdNow().settings, TODAY, Date.now()).categories[category]!
  return variant ? cat.variants.find((v) => v.id === variant)!.costs : cat.costs
}
const lengthOf = (rel: string) => templateFrom(files.get(rel)!)!.versions.map((v) => [v.from, v.blocks[0]!.durationMin])
const appliedNow = () => calibrationReviewFrom(files.get('rd.json')?.calibrationReview).applied.slice().sort()
/** The state of files that matters: templates' versions, the costs now, the approved keys. */
const snapshot = () => ({ t1: lengthOf('templates/t1.json'), t2: lengthOf('templates/t2.json'), costA: costOf('analiza'), costV: costOf('nauka', 'sluchanie'), applied: appliedNow() })

describe('D1073: „Zatwierdź wszystkie (N)” w przeglądzie kalibracji', () => {
  it('napis: od dwóch czekających; po odpowiedzi „pozostałe”; jedna – bez przycisku hurtem', () => {
    expect(bulkApproveLabel(0, false)).toBeNull()
    expect(bulkApproveLabel(1, false)).toBeNull()
    expect(bulkApproveLabel(1, true)).toBeNull()
    expect(bulkApproveLabel(12, false)).toBe('Zatwierdź wszystkie (12)')
    expect(bulkApproveLabel(10, true)).toBe('Zatwierdź pozostałe (10)')
    expect(bulkApprovedText(12)).toBe('Zatwierdzono 12 propozycji')
    expect(bulkApprovedText(3)).toBe('Zatwierdzono 3 propozycje')
    expect(bulkApprovedText(1)).toBe('Zatwierdzono 1 propozycję')
  })

  it('cztery propozycje: „Zatwierdź wszystkie (4)”; po pominięciu jednej „Zatwierdź pozostałe (3)”, po dwóch – 2, po trzech – bez przycisku', async () => {
    await fresh()
    expect(el('calibration-approve-all')!.textContent).toBe('Zatwierdź wszystkie (4)')
    await click(`calibration-${KEYS.timeA}-skip`)
    expect(el('calibration-approve-all')!.textContent).toBe('Zatwierdź pozostałe (3)')
    await click(`calibration-${KEYS.timeN}-skip`)
    expect(el('calibration-approve-all')!.textContent).toBe('Zatwierdź pozostałe (2)')
    await click(`calibration-${KEYS.costA}-skip`)
    expect(el('calibration-approve-all')).toBeNull()
  })

  it('jedna propozycja albo żadna – bez przycisku; zatwierdzona wcześniej (applied) liczy się jako rozstrzygnięta', async () => {
    await fresh(screen({ time: [timeA], costs: [] }))
    expect(el('calibration-approve-all')).toBeNull()
    await fresh(screen({ time: [], costs: [] }))
    expect(el('calibration-approve-all')).toBeNull()
    await fresh(screen({ applied: [KEYS.timeA] }))
    expect(el('calibration-approve-all')!.textContent).toBe('Zatwierdź pozostałe (3)')
  })

  it('propozycja bez kategorii (już jej nie ma) nie wlicza się do N i nie jest zatwierdzana', async () => {
    const gone: CostProposal = { ...costA, category: 'nie-ma' }
    await fresh(screen({ costs: [gone], time: [timeA, timeN] }))
    expect(el('calibration-approve-all')!.textContent).toBe('Zatwierdź wszystkie (2)')
  })

  it('zapis hurtem = suma pojedynczych (te same szablony, te same koszty, te same klucze w przeglądzie)', async () => {
    await fresh()
    for (const k of Object.values(KEYS)) await click(`calibration-${k}-approve`)
    const single = snapshot()
    expect(single.applied).toEqual(Object.values(KEYS).sort())
    await fresh()
    await click('calibration-approve-all')
    expect(snapshot()).toEqual(single)
    expect(single.t1).toEqual([['2026-09-01', 60], [TODAY, 75]])
    expect(single.costA).toEqual(C(10, 3, 3, 0))
    expect(single.costV).toEqual(C(7, 0, 0, 0))
  })

  it('po kliknięciu: linia „Zatwierdzono 4 propozycje · Cofnij”, wiersze „zatwierdzone – od dziś”, przycisk hurtem znika', async () => {
    await fresh()
    await click('calibration-approve-all')
    expect(el('calibration-bulk-line')!.textContent).toBe('Zatwierdzono 4 propozycjeCofnij')
    for (const k of Object.values(KEYS)) expect(el(`calibration-${k}-state`)!.textContent).toBe('zatwierdzone – od dziś')
    expect(el('calibration-approve-all')).toBeNull()
    expect(useUndoStack.getState().done).toHaveLength(1)
  })

  it('„Pomiń” jednej, potem „Zatwierdź pozostałe (3)”: pominięta zostaje nietknięta', async () => {
    await fresh()
    await click(`calibration-${KEYS.timeN}-skip`)
    await click('calibration-approve-all')
    expect(el('calibration-bulk-line')!.textContent).toContain('Zatwierdzono 3 propozycje')
    expect(el(`calibration-${KEYS.timeN}-state`)!.textContent).toBe('pominięte')
    expect(lengthOf('templates/t2.json')).toEqual([['2026-09-01', 30]])
    expect(appliedNow()).toEqual([KEYS.costA, KEYS.costV, KEYS.timeA].sort())
  })

  it('„Cofnij” przywraca szablony, koszty i listę zatwierdzonych; propozycje wracają z „Zatwierdź” i „Pomiń”', async () => {
    await fresh()
    const before = snapshot()
    await click('calibration-approve-all')
    await click('calibration-bulk-undo')
    expect(snapshot()).toEqual(before)
    expect(el('calibration-bulk-line')).toBeNull()
    for (const k of Object.values(KEYS)) expect(el(`calibration-${k}-approve`)).not.toBeNull()
    expect(el('calibration-approve-all')!.textContent).toBe('Zatwierdź wszystkie (4)')
  })

  it('Ctrl+Z robi to samo co „Cofnij” linii (wspólny stos okna)', async () => {
    await fresh()
    const before = snapshot()
    await click('calibration-approve-all')
    await act(async () => void undoLast())
    await act(async () => void (await undoSettled()))
    await flush()
    expect(snapshot()).toEqual(before)
    expect(el('calibration-bulk-line')).toBeNull()
  })

  it('„Cofnij” cofa tylko to, co zatwierdził ten klik: wcześniej zatwierdzona pojedynczo zostaje', async () => {
    await fresh()
    await click(`calibration-${KEYS.costA}-approve`)
    await click('calibration-approve-all')
    expect(el('calibration-bulk-line')!.textContent).toContain('Zatwierdzono 3 propozycje')
    await click('calibration-bulk-undo')
    expect(appliedNow()).toEqual([KEYS.costA])
    expect(costOf('analiza')).toEqual(C(10, 3, 3, 0))
    expect(lengthOf('templates/t1.json')).toEqual([['2026-09-01', 60]])
    expect(costOf('nauka', 'sluchanie')).toEqual(C(6, 0, 0, 0))
  })

  it('„Cofnij”: szablon zmieniony od zatwierdzenia i koszt zmieniony od zatwierdzenia zostają zatwierdzone (reszta wraca), z komunikatem', async () => {
    await fresh()
    await click('calibration-approve-all')
    // The template t1 edited since (another version) and the cost of analiza set again by hand.
    const t = templateFrom(files.get('templates/t1.json')!)!
    files.set('templates/t1.json', templateJson({ ...t, versions: [...t.versions, { ...t.versions[1]!, from: '2026-11-20' }] }, files.get('templates/t1.json')!))
    // The hand change 5 ms after the approval; the undo runs after it by the clock it reads (not by how fast the test is – T6091).
    const changedAt = Date.now() + 5
    await act(async () => void (await trySaveRd((raw) => withSettingsChange(raw, { categories: { analiza: { costs: C(12, 3, 3, 0) } } }, TODAY, changedAt, Date.now()))))
    const { reloadData } = await import('@renderer/store/data')
    await reloadData(true)
    const clock = vi.spyOn(Date, 'now').mockReturnValue(changedAt + 1)
    try {
      await click('calibration-bulk-undo')
    } finally {
      clock.mockRestore()
    }
    expect(appliedNow()).toEqual([KEYS.costA, KEYS.timeA].sort())
    expect(costOf('analiza')).toEqual(C(12, 3, 3, 0))
    expect(lengthOf('templates/t2.json')).toEqual([['2026-09-01', 30]])
    expect(costOf('nauka', 'sluchanie')).toEqual(C(6, 0, 0, 0))
    expect(useUi.getState().toasts.map((t) => t.text).join('|')).toContain('Cofnięto 2 z 4')
  })

  it('odmowa przy drugiej: pierwsza zostaje zatwierdzona, reszta czeka, komunikat „Zatwierdzono 1 z 4”; „Cofnij” cofa tylko tę jedną', async () => {
    await fresh()
    refuse.add('templates/t2.json')
    await click('calibration-approve-all')
    expect(el('calibration-bulk-line')!.textContent).toBe('Zatwierdzono 1 propozycjęCofnij')
    expect(appliedNow()).toEqual([KEYS.timeA])
    expect(el(`calibration-${KEYS.timeN}-approve`)).not.toBeNull()
    expect(useUi.getState().toasts.some((t) => t.text.includes('Zatwierdzono 1 z 4'))).toBe(true)
    await click('calibration-bulk-undo')
    expect(appliedNow()).toEqual([])
    expect(lengthOf('templates/t1.json')).toEqual([['2026-09-01', 60]])
  })

  it('zapis rd.json nie jest ruszany poza propozycjami: reszta rd.json zostaje (np. ustawienia)', async () => {
    await fresh()
    await act(async () => void (await trySaveRd((raw) => ({ ...raw, marker: 'x' }))))
    await click('calibration-approve-all')
    expect(files.get('rd.json')!.marker).toBe('x')
    expect(isSaved([{ status: 'applied' } as never])).toBe(true)
  })

  it('dwie propozycje czasu w TYM SAMYM szablonie jednego hurtu: „Cofnij” cofa obie łańcuchem, bez „zmieniona od tego czasu”', async () => {
    const two: Template = { ...T1, versions: [{ ...T1.versions[0]!, blocks: [planBlock({ id: 'a', categoryId: 'analiza', startMin: 600, durationMin: 60 }), planBlock({ id: 'b', categoryId: 'nauka', startMin: 720, durationMin: 30 })] }] }
    const both: [TimeProposal, TimeProposal] = [timeA, { ...timeN, blocks: [{ template: 't1', block: 'b', fromMin: 30, toMin: 45 }] }]
    await fresh(screen({ time: both, costs: [] }), [two])
    const before = files.get('templates/t1.json')
    await click('calibration-approve-all')
    const lengths = () => templateFrom(files.get('templates/t1.json')!)!.versions.map((v) => [v.from, v.blocks.map((b) => b.durationMin)])
    expect(lengths()).toEqual([['2026-09-01', [60, 30]], [TODAY, [75, 45]]])
    await click('calibration-bulk-undo')
    expect(lengths()).toEqual([['2026-09-01', [60, 30]]])
    expect(templateFrom(files.get('templates/t1.json')!)).toEqual(templateFrom(before!))
    expect(appliedNow()).toEqual([])
    expect(useUi.getState().toasts.map((t) => t.text).join('|')).not.toContain('zmienion')
  })

  it('koszty dwóch wariantów jednej kategorii w jednym hurcie: „Cofnij” przywraca oba stare, nie zostawia nowego pierwszego', async () => {
    const regen = settingsOn(rdFrom({}).settings, TODAY).categories.dojazd!
    const [v1, v2] = regen.variants
    const p = (variant: string, from: Costs): CostProposal => ({ category: 'dojazd', variant, days: 6, hours: 9, from, to: C(from.head + 1, from.emotions, from.senses, from.body) })
    const p1 = p(v1!.id, v1!.costs!)
    const p2 = p(v2!.id, v2!.costs!)
    await fresh(screen({ time: [], costs: [p1, p2] }))
    const variantCosts = () => Object.fromEntries(settingsOn(rdNow().settings, TODAY, Number.MAX_SAFE_INTEGER).categories.dojazd!.variants.map((v) => [v.id, v.costs]))
    const was = variantCosts()
    await click('calibration-approve-all')
    expect(variantCosts()).toEqual({ [v1!.id]: p1.to, [v2!.id]: p2.to })
    await click('calibration-bulk-undo')
    expect(variantCosts()).toEqual(was)
    expect(appliedNow()).toEqual([])
    expect(useUi.getState().toasts.map((t) => t.text).join('|')).not.toContain('Cofnięto')
  })

  it('„Cofnij” po czasie: między zatwierdzeniem a cofnięciem też liczą się stare koszty (jak „Cofnij” jednego kosztu) – T6170', async () => {
    await fresh()
    const was = { a: costOf('analiza'), v: costOf('nauka', 'sluchanie') }
    await click('calibration-approve-all')
    const approvedAt = Math.max(...rdNow().settings.map((c) => c.at ?? 0))
    // The undo 10 minutes later (the line stands 15 min).
    const clock = vi.spyOn(Date, 'now').mockReturnValue(approvedAt + 10 * 60_000)
    try {
      await click('calibration-bulk-undo')
    } finally {
      clock.mockRestore()
    }
    const between = settingsOn(rdNow().settings, TODAY, approvedAt + 60_000).categories
    expect(between.analiza!.costs).toEqual(was.a)
    expect(between.nauka!.variants.find((x) => x.id === 'sluchanie')!.costs).toEqual(was.v)
    expect(appliedNow()).toEqual([])
  })

  it('„Cofnij” po zmianie innego wariantu tej kategorii (lista zapisana w całości): koszt wraca także po tej zmianie – T6170', async () => {
    const regen = settingsOn(rdFrom({}).settings, TODAY).categories.dojazd!
    const [v1, v2] = regen.variants
    const p1: CostProposal = { category: 'dojazd', variant: v1!.id, days: 6, hours: 9, from: v1!.costs!, to: C(v1!.costs!.head + 1, v1!.costs!.emotions, v1!.costs!.senses, v1!.costs!.body) }
    await fresh(screen({ time: [], costs: [p1, { ...p1, category: 'analiza', variant: null, from: C(10, 2, 2, 0), to: C(11, 2, 2, 0) }] }))
    await click('calibration-approve-all')
    // By hand, later: v2's cost – the patch writes the whole list, with v1 as the approval left it.
    const changedAt = Math.max(...rdNow().settings.map((c) => c.at ?? 0)) + 60_000
    const list = settingsOn(rdNow().settings, TODAY, Number.MAX_SAFE_INTEGER).categories.dojazd!.variants.map((x) => (x.id === v2!.id ? { ...x, costs: C(9, 9, 9, 0) } : x))
    await act(async () => void (await trySaveRd((raw) => withSettingsChange(raw, { categories: { dojazd: { variants: list } } }, TODAY, changedAt, changedAt))))
    const { reloadData } = await import('@renderer/store/data')
    await reloadData(true)
    const clock = vi.spyOn(Date, 'now').mockReturnValue(changedAt + 60_000)
    try {
      await click('calibration-bulk-undo')
    } finally {
      clock.mockRestore()
    }
    const late = settingsOn(rdNow().settings, TODAY, Number.MAX_SAFE_INTEGER).categories.dojazd!.variants
    expect(late.find((x) => x.id === v1!.id)!.costs).toEqual(v1!.costs)
    expect(late.find((x) => x.id === v2!.id)!.costs).toEqual(C(9, 9, 9, 0))
    expect(appliedNow()).toEqual([])
  })
})
