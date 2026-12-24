// @vitest-environment jsdom
/**
 * D1130: „Rutyny” put away over a real folder – the window writes what it would write with them shown, so everything is there again once they come back:
 * a step added in the panel „Kroki” of „Dziś” (a routine's block of the day and one of a series, which asks no scope), the last own step ticked off (the
 * block ends, the routine is not saved), „Gorszy dzień”. And the page itself: „Kroki”, „⋯” of the day, no word of the routine.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { paths } from '@shared/data/paths'
import { newSeries, seriesBlockId } from '@shared/engine/series'
import { DEFAULT_SPECIAL, seriesJson, type SeriesBlock } from '@shared/model/series'
import { acceptWorseDay } from '@renderer/features/today/worseDayActions'
import { askScope } from '@renderer/features/series/scopeAsk'
import { TodayPage } from '@renderer/features/today/TodayPage'
import { setFeature } from '@renderer/features/settings/settingsStore'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'
import { openMorning, until, type Morning } from './morningFolder'

vi.mock('@renderer/features/series/scopeAsk', async (orig) => ({ ...(await orig<typeof import('@renderer/features/series/scopeAsk')>()), askScope: vi.fn(async () => 'all') }))

let m: Morning | null = null
afterEach(async () => {
  await m?.close()
  m = null
  vi.mocked(askScope).mockClear()
  document.body.innerHTML = ''
})

const ROUTINE = { schema: 1, id: 'r1', name: 'Poranna', normal: [{ id: 'woda', name: 'woda', min: 2 }, { id: 'kot', name: 'kot', min: 8 }], worse: [{ id: 'mniej', name: 'tylko woda', min: 2 }], archived: false }
const BLOCK = { id: 'rut', categoryId: 'rutyny', startMin: 7 * 60, durationMin: 30, fixed: false, origin: 'user', routine: 'r1' }
/** … still ahead at the morning's hour (8:00). */
const LATER = { ...BLOCK, startMin: 9 * 60 }
const put = (dir: string, rel: string, value: unknown) => (mkdirSync(dirname(join(dir, rel)), { recursive: true }), writeFileSync(join(dir, rel), JSON.stringify(value)))
const read = (dir: string, rel: string) => JSON.parse(readFileSync(join(dir, rel), 'utf8')) as Record<string, unknown>

/** „Dziś” over the folder with the routine and its block, „Rutyny” put away as the settings leave it. */
async function today(more: (dir: string, day: string) => void = () => undefined, blocks: Record<string, unknown>[] = [BLOCK]): Promise<Morning> {
  m = await openMorning({
    sessions: false,
    days: false,
    due: false,
    blocks,
    extra: () => createElement('div', { id: 'dzis' }, createElement(TodayPage)),
    prepare: (dir, seed) => {
      put(dir, paths.record('routine', 'r1'), ROUTINE)
      const rd = read(dir, 'rd.json')
      put(dir, 'rd.json', { ...rd, general: { ...(rd.general as object | undefined), features: { routines: false } } })
      more(dir, seed.today)
    }
  })
  return m
}
const q = (id: string) => document.querySelector<HTMLElement>(`#dzis [data-testid="${id}"]`) ?? document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
/** The list „Kroki” of the open panel („woda ✓”). */
const steps = () => [...document.querySelectorAll<HTMLElement>('#dzis [data-testid="step"]')].map((s) => `${s.querySelector<HTMLInputElement>('[data-testid="step-title"]')!.value}${s.querySelector<HTMLInputElement>('[data-testid="step-tick"]')?.checked ? ' ✓' : ''}`)
const openPanel = async (id: string) => {
  await until(() => q(`block-${id}`) != null, 'kafelek bloku')
  useUi.setState({ pick: { kind: 'block', id, date: m!.today } as never })
  await until(() => q('step-add') != null, 'panel bloku')
}
const addStep = async (title: string) => {
  const input = q('step-add') as HTMLInputElement
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, title)
  input.dispatchEvent(new Event('input', { bubbles: true }))
  // Enter till the field takes it (it is cleared at once): the render of what was typed, the save of the step before may still run.
  await until(() => (q('step-add') as HTMLInputElement).value === '' || (input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })), false), `pole przyjęło „${title}”`)
  await until(() => steps().some((s) => s.startsWith(title)), `krok „${title}” na liście (${steps().join(', ')})`)
}
const blockOf = (id: string) => (m!.day(m!.today).blocks as Array<{ id: string; steps?: Array<{ title: string }> }> | undefined)?.find((b) => b.id === id)

describe('„Rutyny” schowane: panel „Kroki” w „Dziś”', () => {
  it('dopisek do bloku rutyny: widać tylko jego; po włączeniu wracają kroki rutyny z odhaczeniem i dopisek', async () => {
    await today((dir, day) => {
      // „woda” odhaczona, zanim „Rutyny” zniknęły (zapis `tickEdits`).
      const f = read(dir, paths.day(day))
      put(dir, paths.day(day), { ...f, stepsDone: { rut: { woda: true } }, routineSteps: { rut: { routine: 'r1', version: 'normal', steps: ROUTINE.normal.map((s, order) => ({ id: s.id, title: s.name, order, min: s.min })) } } })
    })
    await openPanel('rut')
    expect(steps()).toEqual([])
    expect(q('block-rut')!.textContent).not.toContain('✓ 1/2')
    await addStep('leki')
    expect(steps()).toEqual(['leki'])
    await until(() => blockOf('rut')?.steps?.length === 3, 'zapis listy w pliku dnia')
    expect(askScope).not.toHaveBeenCalled()
    await setFeature('routines', true)
    await until(() => steps().length === 3, 'kroki rutyny po włączeniu')
    expect(steps()).toEqual(['woda ✓', 'kot', 'leki'])
  }, 60_000)

  it('blok serii: bez pytania o zakres – także przy drugiej zmianie; seria zostaje bez własnych kroków', async () => {
    const block: SeriesBlock = { categoryId: 'rutyny', variantId: null, startMin: 7 * 60, durationMin: 30, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name: null, routine: 'r1', steps: [] }
    await today((dir, day) => put(dir, paths.record('series', 's1'), seriesJson(newSeries('s1', block, day, { kind: 'daily' }, DEFAULT_SPECIAL, { until: null, count: null }))), [])
    const id = seriesBlockId(m!.today, 's1')
    await openPanel(id)
    await addStep('leki')
    await until(() => blockOf(id)?.steps?.length === 3, 'zapis pierwszego kroku')
    await addStep('spacer')
    expect(askScope).not.toHaveBeenCalled()
    await until(() => blockOf(id)?.steps?.length === 4, 'zapis listy w pliku dnia')
    expect(steps()).toEqual(['leki', 'spacer'])
    expect(JSON.stringify(read(m!.dir, paths.record('series', 's1')))).not.toContain('leki')
  }, 60_000)

  it('ostatni własny krok odhaczony: blok się kończy, rutyna nie jest zapisana jako odhaczona', async () => {
    await today()
    await m!.rd.timer!({ a: 'start', block: 'rut' } as never)
    await openPanel('rut')
    await addStep('leki')
    await until(() => blockOf('rut')?.steps?.length === 3, 'zapis listy w pliku dnia')
    ;(q('step-tick') as HTMLInputElement).click()
    await until(() => m!.events(m!.today, 'block.end').length === 1, 'koniec bloku')
    // The message comes after the end is in the log – with it the whole tick is done.
    await until(() => useUi.getState().toasts.some((t) => t.text === 'Skończono: Poranna'), 'dymek o końcu')
    expect(m!.events(m!.today, 'routine.done')).toEqual([])
  }, 60_000)

  it('„⋯” dnia bez „Zapisz jako rutynę…”; po włączeniu wraca', async () => {
    await today()
    await until(() => q('day-menu') != null, 'menu dnia')
    const entries = async () => {
      q('day-menu')!.click()
      await until(() => q('day-save-template') != null, 'pozycje menu dnia')
      const there = q('day-save-routine') != null
      q('day-menu')!.click()
      await until(() => q('day-save-template') == null, 'menu dnia zamknięte')
      return there
    }
    expect(await entries()).toBe(false)
    await setFeature('routines', true)
    await until(() => useData.getState().rd.general.features.routines, '„Rutyny” włączone')
    expect(await entries()).toBe(true)
  }, 60_000)
})

describe('„Gorszy dzień” przy schowanych „Rutynach”', () => {
  it('przesuwa granicę, list rutyn „na gorsze dni” w dniu nie zapisuje; z widocznymi – zapisuje', async () => {
    await today(undefined, [LATER])
    const accept = async () => {
      await until(() => m!.model != null, 'dzień policzony')
      expect(await acceptWorseDay(m!.today, m!.model!.data.dayFile)).toBe(true)
      return m!.day(m!.today)
    }
    const off = await accept()
    expect(off.worseDay).toBeTruthy()
    expect(off.routineSteps).toBeUndefined()
    await m!.close()
    await today((dir) => {
      const rd = read(dir, 'rd.json')
      put(dir, 'rd.json', { ...rd, general: { features: {} } })
    }, [LATER])
    expect((await accept()).routineSteps).toMatchObject({ rut: { version: 'worse' } })
  }, 60_000)
})
