// @vitest-environment jsdom
/**
 * D1130: „Cele miesiąca”, „Strona B tygodnia” and „Rutyny” put away in the morning plan – no row, no word of what „Zatwierdź” writes, nothing written: the
 * card and the bar's „Zatwierdź” alike (one list, `morningBase`). Put back, the row asks again.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { morningBase } from '@shared/engine/morningInput'
import { morningRows } from '@shared/engine/morningList'
import type { FeatureId } from '@shared/model/features'
import { rdFrom } from '@shared/model/rd'
import { setFeature } from '@renderer/features/settings/settingsStore'
import { useUi } from '@renderer/store/ui'
import { Scenario } from '../unit/engine/dsl'
import { click, openMorning, q, rows, toasts, undoLast, until, type Morning } from './morningFolder'
import { morningModel, morningNames } from './morningCard'

let m: Morning | null = null
afterEach(async () => {
  await m?.close()
  m = null
  document.body.innerHTML = ''
})

/** rd.json with `ids` put away, as the settings page leaves it. */
const away = (...ids: FeatureId[]) => (dir: string) => {
  const file = join(dir, 'rd.json')
  const raw = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
  writeFileSync(file, JSON.stringify({ ...raw, general: { ...(raw.general as object | undefined), features: Object.fromEntries(ids.map((id) => [id, false])) } }))
}
const MORNING = { days: false, due: false, goals: true } as const
const bar = (x: Morning) => (x.hub as unknown as { morning: { list(): Promise<{ write: { words: string[]; rows: string[] } }>; approve(m: unknown, said: (why: string) => void): Promise<unknown> } }).morning

describe('„Cele miesiąca” schowane: plan poranny bez kroku', () => {
  it('karta: bez wiersza celów, „Zatwierdź” nic za nie nie zapisuje; włączone – wiersz jest', async () => {
    m = await openMorning({ ...MORNING, prepare: away('goals') })
    await until(() => rows().length === 2, 'wiersze poranka bez celów')
    expect(q('morning-plan')!.textContent).not.toMatch(/Cele/)
    expect(q('morning-words')!.textContent).not.toMatch(/cele/i)
    await click('morning-approve')
    await until(() => toasts().some((t) => t.startsWith('Zapisano')), 'dymek')
    expect((m.day(m.today).asked as Record<string, unknown> | undefined)?.goals).toBeUndefined()
    // „Cofnij”, a potem funkcja wraca: wiersz też – o nic nie zapytała, więc nic nie jest odpowiedziane.
    await undoLast()
    await setFeature('goals', true)
    await until(() => rows().length === 3, 'wiersz celów po włączeniu')
    expect(rows().some((r) => r.startsWith('goals='))).toBe(true)
  }, 40_000)

  it('pasek: „Zatwierdź” ma tę samą listę – bez celów w słowach i w zapisie', async () => {
    m = await openMorning(MORNING)
    const shown = await bar(m).list()
    expect(shown.write.rows).toContain('goals')
    await m.close()
    m = await openMorning({ ...MORNING, prepare: away('goals') })
    const list = await bar(m).list()
    expect(list.write.rows).not.toContain('goals')
    expect(list.write.words.join(', ')).not.toMatch(/cele/i)
    await bar(m).approve(list, () => undefined)
    expect((m.day(m.today).asked as Record<string, unknown> | undefined)?.goals).toBeUndefined()
  }, 60_000)
})

describe('„Macierz” schowana: linia ważnych spraw bez miejsca', () => {
  it('„Pokaż w „Sprawach”” otwiera listy i nie zmienia zapamiętanego widoku; z „Macierzą” – zapamiętuje ją', async () => {
    const open = async (...ids: FeatureId[]) => {
      localStorage.clear()
      m = await openMorning({
        ...MORNING,
        prepare: (dir, seed) => {
          away(...ids)(dir)
          mkdirSync(join(dir, 'requests'), { recursive: true })
          writeFileSync(join(dir, paths.record('request', 'wazna')), JSON.stringify({ schema: 1, id: 'wazna', kind: 'task', title: 'Ważna', person: null, estimateMin: 30, categoryId: 'inne', note: '', createdAt: seed.at - 86_400_000, state: 'queued', day: null, block: null, list: 'week', listDay: null, doneAt: null, priority: 'p1' }))
        }
      })
      await click('priority-line-open')
      const kept = localStorage.getItem('rd.casesView')
      expect(useUi.getState().page).toBe('requests')
      await m.close()
      m = null
      return kept
    }
    expect(await open()).toBe('matrix')
    expect(await open('matrix')).toBeNull()
  }, 60_000)
})

describe('lista porannego planu (`morningBase`)', () => {
  /** A Monday – the day „Strona B” asks. */
  const MONDAY = '2026-11-02'
  const base = (...ids: FeatureId[]) => {
    const names = morningNames(MONDAY, { goals: true })
    const rd = rdFrom({ general: { features: Object.fromEntries(ids.map((id) => [id, false])) } })
    return morningBase({
      model: morningModel(new Scenario({ date: MONDAY, plan: [], wake: '06:00' }), MONDAY),
      names: { ...names, rd },
      requests: [],
      series: [],
      checkin: null,
      unclosed: [],
      before: null,
      ahead: { holidays: [], lighter: false },
      deadlines: [],
      casesToday: MONDAY
    })
  }
  it('poniedziałek: „Strona B” i cele znikają osobno, każde tylko u siebie', () => {
    const kinds = (...ids: FeatureId[]) => morningRows(base(...ids)).map((r) => r.kind)
    expect(kinds()).toEqual(expect.arrayContaining(['sideB', 'goals']))
    expect(kinds('sideB')).not.toContain('sideB')
    expect(kinds('sideB')).toContain('goals')
    expect(kinds('goals')).not.toContain('goals')
    expect(kinds('goals')).toContain('sideB')
  })

  it('„Gorszy dzień?” bez „Rutyn” nie zapowiada ich list na gorsze dni', () => {
    const title = (...ids: FeatureId[]) => morningRows({ ...base(...ids), worse: ['head'] }).find((r) => r.kind === 'worse')!.choices.find((a) => a.id === 'yes')!.title
    expect(title()).toBe('Rutyny na gorsze dni i wcześniejsza granica')
    expect(title('routines')).toBe('Wcześniejsza granica')
  })
})
