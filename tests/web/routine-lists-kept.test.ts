// @vitest-environment jsdom
/**
 * The list „Kroki” of a block that takes its steps from a routine, over a real folder (D473, D1130): a new block shows and changes its own list – what you type into
 * its draft is what is saved (T6884) – and with „Rutyny” put away a step added in „Szablony”, to a series or to a new block never takes the routine's steps off the
 * days to come (T6885): the list written has them and only your steps are seen. The list never loses a step you do not remove (T6894): with the last of yours gone the block
 * follows its routine again only when what is left is the very list of the routine as it is now; one you changed, of a routine changed or gone since, of another version of
 * the series stays – and a day never follows again. A routine, or the settings, that cannot be read now is never „none” (T6892): nothing is written, and it is said why.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { paths } from '@shared/data/paths'
import { newSeries } from '@shared/engine/series'
import { templateJson } from '@shared/model/defaults'
import { planBlock, templateFrom, templateVersionOn } from '@shared/model/plan'
import { ROUTINE_BROKEN_TEXT, ROUTINE_UNREAD_TEXT, SETTINGS_UNREAD_TEXT, stepsBesideRoutine } from '@shared/model/routineSteps'
import { DEFAULT_SPECIAL, seriesFrom, seriesJson, type SeriesBlock } from '@shared/model/series'
import { addStepOp, stepsFrom, type Step, type StepOp } from '@shared/model/steps'
import { addDays } from '@shared/time/zone'
import { SeriesEditor } from '@renderer/features/series/SeriesEditor'
import { setFeature } from '@renderer/features/settings/settingsStore'
import { TemplatesPage } from '@renderer/features/templates/TemplatesPage'
import { TodayPage } from '@renderer/features/today/TodayPage'
import { saveBlockSteps } from '@renderer/features/steps/blockSteps'
import { isSaved, rawRecord, reloadData, tryRemoveRecord, updateRecord, useData } from '@renderer/store/data'
import { changeBlockSteps, changeSeriesListSteps, changeTemplateSteps } from '@renderer/store/steps'
import { setBlockDraft, useUi } from '@renderer/store/ui'
import { openMorning, toasts, until, type Morning } from './morningFolder'

/** The disk under the real hub (its types belong to the node project). */
const FSIO = '../../src/main/data/fsio'
const { nodeFs } = (await import(/* @vite-ignore */ FSIO)) as { nodeFs: { read: (abs: string) => Promise<unknown>; list: (abs: string) => Promise<unknown> } }

let m: Morning | null = null
afterEach(async () => {
  vi.restoreAllMocks()
  await m?.close()
  m = null
  document.body.innerHTML = ''
})

const ROUTINE = { schema: 1, id: 'r1', name: 'Poranna', normal: [{ id: 'woda', name: 'woda', min: 2 }, { id: 'kot', name: 'kot', min: 8 }], worse: [], archived: false }
const TEMPLATE = 'probny'
const put = (dir: string, rel: string, value: unknown) => (mkdirSync(dirname(join(dir, rel)), { recursive: true }), writeFileSync(join(dir, rel), JSON.stringify(value)))
const read = (rel: string) => JSON.parse(readFileSync(join(m!.dir, rel), 'utf8')) as Record<string, unknown>
const show = (away: boolean) => ({ sessions: false, days: false, due: false, prepare: (dir: string) => files(dir, away) })
function files(dir: string, away: boolean): void {
  put(dir, paths.record('routine', 'r1'), ROUTINE)
  const rd = JSON.parse(readFileSync(join(dir, 'rd.json'), 'utf8')) as Record<string, unknown>
  put(dir, 'rd.json', { ...rd, general: { ...(rd.general as object | undefined), features: { routines: !away } } })
  const block = planBlock({ id: 'poranek', categoryId: 'rutyny', startMin: 9 * 60, durationMin: 30, origin: 'template', routine: 'r1' })!
  put(dir, paths.record('template', TEMPLATE), { schema: 1, ...templateJson({ id: TEMPLATE, name: 'Próbny', dayType: 'zwykly', weekdays: [], archived: false, versions: [{ from: '2026-01-01', blocks: [block], budgetMin: null, maxMin: null }] }, {}) })
  const of: SeriesBlock = { categoryId: 'rutyny', variantId: null, startMin: 20 * 60, durationMin: 30, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name: null, routine: 'r1', steps: [] }
  put(dir, paths.record('series', 's1'), seriesJson(newSeries('s1', of, '2026-01-05', { kind: 'daily' }, DEFAULT_SPECIAL, { until: null, count: null })))
}

const q = (id: string) => document.querySelector<HTMLElement>(`#strona [data-testid="${id}"]`)
const steps = () => [...document.querySelectorAll<HTMLElement>('#strona [data-testid="step"]')].map((s) => s.querySelector<HTMLInputElement>('[data-testid="step-title"]')!.value)
const type = (input: HTMLInputElement | HTMLSelectElement, value: string, kind: 'input' | 'change') => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event(kind, { bubbles: true }))
}
const key = (el: HTMLElement, k: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
const addStep = async (title: string) => {
  await until(() => q('step-add') != null, 'panel z listą kroków')
  type(q('step-add') as HTMLInputElement, title, 'input')
  await until(() => (q('step-add') as HTMLInputElement).value === '' || (key(q('step-add')!, 'Enter'), false), `pole przyjęło „${title}”`)
}
const removeStep = async (title: string) => {
  const row = [...document.querySelectorAll<HTMLElement>('#strona [data-testid="step"]')].find((s) => s.querySelector<HTMLInputElement>('[data-testid="step-title"]')!.value === title)!
  // The phone shows the tools of the step touched.
  const remove = () => row.querySelector<HTMLElement>('[data-testid="step-remove"]')
  row.click()
  await until(() => remove() != null, 'narzędzia kroku')
  remove()!.click()
}
const titles = (list: unknown) => (list as Array<{ title: string }> | undefined)?.map((s) => s.title) ?? []

describe('nowy blok z rutyną: „Kroki” to jego własna lista (T6884)', () => {
  /** The phone's „+ Blok”: the block waits in its draft till „Dodaj” (D845), so its list is changed there. Each test has a block of its own: the window remembers the first save of each. */
  const draft = async (away: boolean, id: string) => {
    m = await openMorning({ ...show(away), compact: true, extra: () => createElement('div', { id: 'strona' }, createElement(TodayPage)) })
    await until(() => m!.model != null, 'dzień policzony')
    setBlockDraft(m.today, planBlock({ id, categoryId: 'rutyny', startMin: 15 * 60, durationMin: 30, origin: 'user', routine: 'r1' })!, true, false, true)
    await until(() => q('block-draft-add') != null, 'panel nowego bloku')
  }
  const saved = (id: string) => (m!.day(m!.today).blocks as Array<{ id: string; steps?: unknown }> | undefined)?.find((b) => b.id === id)
  it('widać kroki, które się dopisuje, i każdą ich zmianę; zapisuje się to, co widać', async () => {
    await draft(false, 'widoczne')
    expect(steps()).toEqual([])
    await addStep('leki')
    await until(() => steps().length > 0, 'krok na liście')
    expect(steps()).toEqual(['leki'])
    await addStep('spacer')
    await until(() => steps().length > 1, 'drugi krok na liście')
    await removeStep('leki')
    await until(() => steps().length === 1, 'krok usunięty')
    expect(steps()).toEqual(['spacer'])
    q('block-draft-add')!.click()
    await until(() => saved('widoczne') != null, 'blok w pliku dnia')
    expect(titles(saved('widoczne')!.steps)).toEqual(['spacer'])
  }, 60_000)

  it('„Rutyny” schowane: widać własny krok, a kroki rutyny zostają w zapisie', async () => {
    await draft(true, 'schowane')
    expect(steps()).toEqual([])
    await addStep('leki')
    await until(() => steps().length > 0, 'krok na liście')
    expect(steps()).toEqual(['leki'])
    q('block-draft-add')!.click()
    await until(() => saved('schowane') != null, 'blok w pliku dnia')
    expect(titles(saved('schowane')!.steps)).toEqual(['woda', 'kot', 'leki'])
  }, 60_000)
})

describe('„Rutyny” schowane: krok w szablonie i w serii nie zabiera kroków rutyny z następnych dni (T6885)', () => {
  const template = () => templateFrom(read(paths.record('template', TEMPLATE)))!
  const inTemplate = () => titles(templateVersionOn(template(), '2027-01-01')!.blocks.find((b) => b.id === 'poranek')!.steps)
  const series = () => seriesFrom(read(paths.record('series', 's1')))!
  const inSeries = () => titles(series().versions.at(-1)!.block.steps)

  it('„Szablony”: zapisana lista ma kroki rutyny i dopisany; po usunięciu swojego blok znowu idzie za rutyną', async () => {
    m = await openMorning({ ...show(true), extra: () => createElement('div', { id: 'strona' }, createElement(TemplatesPage)) })
    useUi.setState({ page: 'templates', pick: { kind: 'template', id: TEMPLATE } as never })
    await until(() => q('block-poranek') != null, 'blok na osi szablonu')
    q('block-poranek')!.click()
    await addStep('leki')
    await until(() => steps().length > 0 && inTemplate().length > 0, 'zapis szablonu')
    expect(steps()).toEqual(['leki'])
    expect(inTemplate()).toEqual(['woda', 'kot', 'leki'])
    // The routine back: all of it is there.
    await setFeature('routines', true)
    await until(() => steps().length === 3, 'kroki rutyny po włączeniu')
    await setFeature('routines', false)
    await until(() => steps().length === 1, '„Rutyny” znowu schowane')
    await removeStep('leki')
    await until(() => inTemplate().length !== 3, 'zapis bez kroku')
    expect(inTemplate()).toEqual([])
    await until(() => steps().length === 0, 'lista bez kroków')
  }, 60_000)

  it('seria („Cała seria”): tak samo; z widocznymi „Rutynami” – tylko to, co widać', async () => {
    const Editor = () => {
      const s = useData((d) => d.series.find((x) => x.id === 's1'))
      return createElement('div', { id: 'strona' }, s ? createElement(SeriesEditor, { series: s, today: m!.today, onClosed: () => undefined }) : null)
    }
    m = await openMorning({ ...show(true), extra: () => createElement(Editor) })
    await addStep('leki')
    await until(() => steps().length > 0 && inSeries().length > 0, 'zapis serii')
    expect(steps()).toEqual(['leki'])
    expect(inSeries()).toEqual(['woda', 'kot', 'leki'])
    // The days gone by keep their version: a new one from today.
    expect(series().versions.map((v) => titles(v.block.steps))).toEqual([[], ['woda', 'kot', 'leki']])
    await removeStep('leki')
    await until(() => inSeries().length !== 3, 'zapis bez kroku')
    expect(inSeries()).toEqual([])
    await setFeature('routines', true)
    await until(() => useData.getState().rd.general.features.routines, '„Rutyny” widoczne')
    await addStep('leki')
    await until(() => inSeries().length > 0, 'zapis przy widocznych')
    expect(inSeries()).toEqual(['leki'])
  }, 60_000)
})

describe('rutyny albo ustawień nie da się teraz odczytać: krok nie zabiera kroków rutyny (T6892)', () => {
  const R1 = paths.record('routine', 'r1')
  /** A file (or the listing of a folder) held by OneDrive from the start till `free`. */
  const held = (rel: string, how: 'read' | 'list' = 'read') => {
    let on = true
    const prepare = (dir: string) => {
      const real = nodeFs[how].bind(nodeFs)
      vi.spyOn(nodeFs, how).mockImplementation((abs) => (on && abs === join(dir, rel) ? Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' })) : real(abs)))
    }
    return { prepare, free: () => void (on = false) }
  }
  /** One not come from OneDrive yet: no file, nothing that says it was removed. */
  const notCome = () => ({ prepare: (dir: string) => rmSync(join(dir, R1)), free: () => put(m!.dir, R1, ROUTINE) })
  const damaged = () => ({ prepare: (dir: string) => writeFileSync(join(dir, R1), '{"id": "r1", "nor'), free: () => put(m!.dir, R1, ROUTINE) })

  const inTemplate = () => titles(templateVersionOn(templateFrom(read(paths.record('template', TEMPLATE)))!, '2027-01-01')!.blocks.find((b) => b.id === 'poranek')!.steps)
  const inSeries = () => titles(seriesFrom(read(paths.record('series', 's1')))!.versions.at(-1)!.block.steps)
  const own = (id: string) => planBlock({ id, categoryId: 'rutyny', startMin: 15 * 60, durationMin: 30, origin: 'user', routine: 'r1' })!
  const onDay = (id: string) => titles((m!.day(m!.today).blocks as Array<{ id: string; steps?: unknown }> | undefined)?.find((b) => b.id === id)?.steps)
  /** The draft of a new block, as the panel keeps it: what it would be saved with. */
  let drafted: string[] | null = null
  const names = () => ({ rd: useData.getState().rd, settings: {}, routines: useData.getState().routines, requests: [] }) as never
  const draft = (op: StepOp) => saveBlockSteps({ date: m!.today, today: m!.today, raw: null, series: [], names: names(), patchDraft: (x) => void (drafted = x.map((s) => s.title)), scope: { current: null } }, own('szkic'), op, true)
  const places: Array<[string, () => Promise<unknown>, () => string[]]> = [
    ['szablon', () => changeTemplateSteps(TEMPLATE, m!.today, 'poranek', addStepOp('leki')), inTemplate],
    ['seria', () => changeSeriesListSteps('s1', addStepOp('leki'), ''), inSeries],
    ['szkic nowego bloku', () => draft(addStepOp('leki')), () => drafted ?? []],
    ['blok dnia', () => changeBlockSteps(m!.today, own('dzis'), addStepOp('leki')), () => onDay('dzis')]
  ]
  const open = async (away: boolean, prepare: (dir: string) => void, compact = false) => {
    drafted = null
    m = await openMorning({ ...show(away), compact, prepare: (dir) => (files(dir, away), prepare(dir)) })
    await until(() => useData.getState().view?.status === 'open', 'folder otwarty')
  }

  for (const [what, input, why, compact] of [
    ['pliku rutyny nie da się odczytać', () => held(R1), ROUTINE_UNREAD_TEXT, false],
    ['plik rutyny nie przyszedł jeszcze z OneDrive', notCome, ROUTINE_UNREAD_TEXT, false],
    ['plik rutyny nie przyszedł jeszcze – telefon', notCome, ROUTINE_UNREAD_TEXT, true],
    ['listy rutyn nie da się odczytać', () => held('routines', 'list'), ROUTINE_UNREAD_TEXT, false],
    ['plik rutyny jest uszkodzony', damaged, ROUTINE_BROKEN_TEXT, false],
    ['ustawień nie da się odczytać', () => held('rd.json'), SETTINGS_UNREAD_TEXT, false]
  ] as const) {
    it(`${what}: szablon, seria, szkic i dzień bez zapisu, z powodem; po odczycie – kroki rutyny i Twój`, async () => {
      const x = input()
      await open(true, x.prepare, compact)
      for (const [place, add, now] of places) {
        useUi.setState({ toasts: [] })
        await add()
        expect(now(), place).toEqual([])
        // The series is made by the main process, which makes no change at all without a whole folder of routines (its own words).
        expect(toasts(), place).toEqual([place === 'seria' && what.startsWith('listy') ? 'Części danych nie da się teraz odczytać – nic nie zostało zapisane, spróbuj za chwilę.' : why])
      }
      x.free()
      await until(() => (void reloadData(true), useData.getState().routines.length === 1 && useData.getState().view?.rd != null), 'odczyt')
      for (const [place, add, now] of places) {
        await add()
        await until(() => now().length > 0, `zapis: ${place}`)
        expect(now(), place).toEqual(['woda', 'kot', 'leki'])
      }
    }, 60_000)
  }

  it('widoczne „Rutyny”: blok dnia i wystąpienie serii z kroków rutyny – też bez zapisu (lista byłaby bez nich); własna lista szablonu – jak zwykle', async () => {
    const x = notCome()
    await open(false, x.prepare)
    await changeBlockSteps(m!.today, own('dzis'), addStepOp('leki'))
    expect(toasts().at(-1)).toContain(ROUTINE_UNREAD_TEXT)
    expect(onDay('dzis')).toEqual([])
    // The occurrence: said before its scope is asked – „Cała seria” would take the routine's steps off every day.
    useUi.setState({ toasts: [] })
    const series = useData.getState().series
    await until(() => m!.model != null, 'dzień policzony')
    const occurrence = m!.model!.ctx.plan.find((b) => b.origin === 'series')!
    expect(occurrence.routine).toBe('r1')
    expect(await saveBlockSteps({ date: m!.today, today: m!.today, raw: null, series, names: names(), patchDraft: () => undefined, scope: { current: null } }, occurrence, addStepOp('leki'), false)).toBe(false)
    expect(toasts()).toEqual([ROUTINE_UNREAD_TEXT])
    expect(inSeries()).toEqual([])
    await changeTemplateSteps(TEMPLATE, m!.today, 'poranek', addStepOp('leki'))
    expect(inTemplate()).toEqual(['leki'])
  }, 60_000)

  it('rutyna usunięta (i dawno usunięta – po historii): bloku nic nie trzyma, zapisuje się sam krok; usunięcie cofnięte – znowu z jej krokami', async () => {
    await open(true, () => undefined)
    const was = rawRecord(R1)
    expect((await tryRemoveRecord(R1)).saved).toBe(true)
    await until(() => useData.getState().routines.length === 0, 'rutyna usunięta')
    expect(useData.getState().gone).toEqual(new Set([R1]))
    for (const [place, add, now] of places) {
      await add()
      await until(() => now().length > 0, `zapis: ${place}`)
      expect(now(), place).toEqual(['leki'])
    }
    put(m!.dir, R1, was)
    await until(() => (void reloadData(true), useData.getState().routines.length === 1), 'rutyna wróciła')
    expect(useData.getState().gone).toEqual(new Set())
  }, 60_000)
})

describe('lista bloku nigdy nie traci kroków, których nie usuwasz (T6893, T6894)', () => {
  const step = (id: string, name = id) => ({ id, name, min: 2 })
  /** The routine changed in „Rutyny” (shown for a moment, put away again). */
  const routine = async (normal: Array<{ id: string; name: string }>) => {
    expect(isSaved(await updateRecord(paths.record('routine', 'r1'), (raw) => ({ ...raw, normal })))).toBe(true)
    await until(() => JSON.stringify(useData.getState().routines[0]?.normal.map((s) => s.name)) === JSON.stringify(normal.map((s) => s.name)), 'rutyna po zmianie')
  }
  const block = () => templateVersionOn(templateFrom(read(paths.record('template', TEMPLATE)))!, '2027-01-01')!.blocks.find((b) => b.id === 'poranek')!
  const openTemplate = async () => {
    m = await openMorning({ ...show(true), extra: () => createElement('div', { id: 'strona' }, createElement(TemplatesPage)) })
    useUi.setState({ page: 'templates', pick: { kind: 'template', id: TEMPLATE } as never })
    await until(() => q('block-poranek') != null, 'blok na osi szablonu')
    q('block-poranek')!.click()
    await addStep('leki')
    await until(() => steps().length > 0 && block().steps.length === 3, 'zapis szablonu')
  }

  it('„Szablony”: listę rutyny zmieniłeś w bloku przy widocznych „Rutynach” (krok usunięty, drugi przemianowany) – po usunięciu dopisanego przy schowanych zostaje', async () => {
    await openTemplate()
    await setFeature('routines', true)
    await until(() => steps().length === 3, 'kroki rutyny po włączeniu')
    await removeStep('woda')
    await until(() => block().steps.length === 2 && steps().length === 2, 'bez „woda”')
    const from = Object.keys(read(paths.record('template', TEMPLATE)).versions as object).sort().at(-1)!
    expect((await changeTemplateSteps(TEMPLATE, from, 'poranek', { op: 'rename', id: 'kot', title: 'kot i pies' })).saved).toBe(true)
    await setFeature('routines', false)
    await until(() => steps().length === 1, '„Rutyny” znowu schowane')
    await removeStep('leki')
    await until(() => block().steps.length < 2, 'zapis bez kroku')
    expect(titles(block().steps)).toEqual(['kot i pies'])
    await until(() => steps().length === 0, 'przy schowanych „Rutynach” go nie widać')
    await setFeature('routines', true)
    await until(() => steps().length === 1, 'krok po włączeniu')
    expect(steps()).toEqual(['kot i pies'])
  }, 60_000)

  it('„Cała seria”: usunięty krok ma tylko wersja od dziś – wraca do rutyny ona, a późniejsze zostają jak były: z własną listą rutyny i ta, która idzie za rutyną', async () => {
    m = await openMorning(show(true))
    const S1 = paths.record('series', 's1')
    const s = seriesFrom(read(S1))!
    const its = (kot: string) => stepsFrom([{ id: 'woda', title: 'woda', order: 0, min: 2, fromRoutine: true }, { id: 'kot', title: kot, order: 1, min: 8, fromRoutine: true }])
    const version = (from: string, steps: Step[]) => ({ ...s.versions[0]!, from, block: { ...s.versions[0]!.block, steps } })
    const [yours, follows] = [addDays(m.today, 30), addDays(m.today, 60)]
    const versions = [version(s.versions[0]!.from, [...its('kot'), { id: 'leki', title: 'leki', order: 2, done: false }]), version(yours, its('kot inaczej')), version(follows, [])]
    expect(isSaved(await updateRecord(S1, () => seriesJson({ ...s, versions })))).toBe(true)
    await until(() => (void reloadData(true), useData.getState().series[0]?.versions.length === 3), 'seria w oknie')
    await changeSeriesListSteps('s1', { op: 'remove', id: 'leki' }, '')
    expect(seriesFrom(read(S1))!.versions.slice(1).map((v) => [v.from, titles(v.block.steps)])).toEqual([[m.today, []], [yours, ['woda', 'kot inaczej']], [follows, []]])
  }, 60_000)

  it('rutyna zmieniona, odkąd jej kroki są w liście: po usunięciu ostatniego Twojego zostaje dawna lista – w szablonie, w serii i w dniu; nic nie ginie', async () => {
    await openTemplate()
    await changeSeriesListSteps('s1', addStepOp('leki'), '')
    const mine = planBlock({ id: 'moj', categoryId: 'rutyny', startMin: 15 * 60, durationMin: 30, origin: 'user', routine: 'r1' })!
    await changeBlockSteps(m!.today, mine, addStepOp('leki'))
    const day = () => (m!.day(m!.today).blocks as Array<{ id: string; steps?: Array<{ id: string; title: string }> }>).find((b) => b.id === 'moj')!
    const series = () => seriesFrom(read(paths.record('series', 's1')))!.versions.at(-1)!.block.steps
    await routine([step('woda'), step('kot', 'kot i pies'), step('spacer')])
    expect(steps()).toEqual(['leki'])
    await removeStep('leki')
    await until(() => block().steps.length !== 3, 'zapis bez kroku')
    await changeSeriesListSteps('s1', { op: 'remove', id: series().at(-1)!.id }, '')
    await changeBlockSteps(m!.today, mine, { op: 'remove', id: day().steps!.at(-1)!.id })
    expect({ szablon: titles(block().steps), seria: titles(series()), dzień: titles(day().steps) }).toEqual({ szablon: ['woda', 'kot'], seria: ['woda', 'kot'], dzień: ['woda', 'kot'] })
    await until(() => steps().length === 0, 'przy schowanych „Rutynach” ich nie widać')
  }, 60_000)

  it('krok usunięty z rutyny i przemianowany w niej: stara kopia nie staje się Twoim krokiem, a Twój zostaje', async () => {
    await openTemplate()
    await routine([step('kot', 'kot i pies')])
    expect(steps()).toEqual(['leki'])
    await addStep('spacer')
    await until(() => block().steps.length === 4 && steps().length === 2, 'drugi krok')
    expect(steps()).toEqual(['leki', 'spacer'])
    // „Rutyny” back: the block's own list whole, as it was written – nothing of it was lost.
    expect(titles(block().steps)).toEqual(['woda', 'kot', 'leki', 'spacer'])
    await removeStep('leki')
    await until(() => block().steps.length === 3 && steps().length === 1, 'bez pierwszego')
    expect(steps()).toEqual(['spacer'])
  }, 60_000)

  it('blok dnia: po usunięciu ostatniego Twojego kroku lista rutyny zostaje w bloku – kopia tylko tego dnia', async () => {
    m = await openMorning(show(true))
    const mine = planBlock({ id: 'dzien', categoryId: 'rutyny', startMin: 15 * 60, durationMin: 30, origin: 'user', routine: 'r1' })!
    await changeBlockSteps(m.today, mine, addStepOp('leki'))
    const day = () => (m!.day(m!.today).blocks as Array<{ id: string; steps?: Array<{ id: string; title: string }> }>).find((b) => b.id === 'dzien')!
    await changeBlockSteps(m.today, mine, { op: 'remove', id: day().steps!.at(-1)!.id })
    expect(titles(day().steps)).toEqual(['woda', 'kot'])
  }, 60_000)

  it('rutyna usunięta: po usunięciu ostatniego Twojego kroku kroki z niej zostają w bloku – w szablonie, w serii i w dniu; po włączeniu „Rutyn” widać je wszystkie', async () => {
    await openTemplate()
    await changeSeriesListSteps('s1', addStepOp('leki'), '')
    const mine = planBlock({ id: 'bezrutyny', categoryId: 'rutyny', startMin: 15 * 60, durationMin: 30, origin: 'user', routine: 'r1' })!
    await changeBlockSteps(m!.today, mine, addStepOp('leki'))
    const day = () => (m!.day(m!.today).blocks as Array<{ id: string; steps?: Array<{ id: string; title: string }> }>).find((b) => b.id === 'bezrutyny')!
    const series = () => seriesFrom(read(paths.record('series', 's1')))!.versions.at(-1)!.block.steps
    expect((await tryRemoveRecord(paths.record('routine', 'r1'))).saved).toBe(true)
    await until(() => useData.getState().routines.length === 0, 'rutyna usunięta')
    expect(steps()).toEqual(['leki'])
    await removeStep('leki')
    await until(() => block().steps.length !== 3, 'zapis bez kroku')
    await changeSeriesListSteps('s1', { op: 'remove', id: series().at(-1)!.id }, '')
    await changeBlockSteps(m!.today, mine, { op: 'remove', id: day().steps!.at(-1)!.id })
    expect({ szablon: titles(block().steps), seria: titles(series()), dzień: titles(day().steps) }).toEqual({ szablon: ['woda', 'kot'], seria: ['woda', 'kot'], dzień: ['woda', 'kot'] })
    await until(() => steps().length === 0, 'przy schowanych „Rutynach” ich nie widać')
    await setFeature('routines', true)
    await until(() => steps().length === 2, 'kroki po włączeniu')
    expect(steps()).toEqual(['woda', 'kot'])
  }, 60_000)

  it('znak „z rutyny” zostaje w pliku przez odczyt i zmianę tytułu; starsza lista bez niego – po krokach rutyny, jak dotąd', async () => {
    await openTemplate()
    const raw = (read(paths.record('template', TEMPLATE)).versions as Record<string, { blocks: Array<{ id: string; steps?: unknown[] }> }>)
    const list = Object.values(raw).at(-1)!.blocks.find((b) => b.id === 'poranek')!.steps as Array<{ id: string; fromRoutine?: boolean }>
    expect(list.map((s) => s.fromRoutine ?? false)).toEqual([true, true, false])
    const r = await changeTemplateSteps(TEMPLATE, Object.keys(raw).sort().at(-1)!, 'poranek', { op: 'rename', id: 'kot', title: 'kot i pies' })
    expect(r.saved).toBe(true)
    expect(block().steps.map((s) => [s.title, s.fromRoutine === true])).toEqual([['woda', true], ['kot i pies', true], ['leki', false]])
    expect(stepsBesideRoutine({ routine: 'r1', steps: block().steps.map(({ fromRoutine: _f, ...s }) => s) }, useData.getState().routines).map((s) => s.title)).toEqual(['leki'])
  }, 60_000)
})
