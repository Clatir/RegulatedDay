// @vitest-environment jsdom
/**
 * The list „Kroki” of a block that takes its steps from a routine, over a real folder (D473, D1130): a new block shows and changes its own list – what you type into
 * its draft is what is saved (T6884) – and with „Rutyny” put away a step added in „Szablony”, to a series or to a new block never takes the routine's steps off the
 * days to come (T6885): the list written has them, only your steps are seen, and with the last of yours gone the block follows its routine again.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { newSeries } from '@shared/engine/series'
import { templateJson } from '@shared/model/defaults'
import { planBlock, templateFrom, templateVersionOn } from '@shared/model/plan'
import { DEFAULT_SPECIAL, seriesFrom, seriesJson, type SeriesBlock } from '@shared/model/series'
import { SeriesEditor } from '@renderer/features/series/SeriesEditor'
import { setFeature } from '@renderer/features/settings/settingsStore'
import { TemplatesPage } from '@renderer/features/templates/TemplatesPage'
import { TodayPage } from '@renderer/features/today/TodayPage'
import { useData } from '@renderer/store/data'
import { setBlockDraft, useUi } from '@renderer/store/ui'
import { openMorning, until, type Morning } from './morningFolder'

let m: Morning | null = null
afterEach(async () => {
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
    expect(steps()).toEqual([])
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
