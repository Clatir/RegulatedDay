/**
 * „Czego nie używasz?” (D1130): the map `general.features` of rd.json – read tolerantly (only `false` hides), merged switch by switch, named in the
 * conflicts and the history; the shared parts that ask it: the morning's list (the window and the bar's „Zatwierdź” alike) and the steps of a routine.
 */
import { describe, expect, it } from 'vitest'
import { recordEdit } from '@shared/data/merge'
import { ALL_FEATURES, FEATURE_INFO, FEATURES, featureLabel, featureOn, featuresFrom, usedRoutines } from '@shared/model/features'
import { DEFAULT_GENERAL, rdFrom } from '@shared/model/rd'
import { shownSteps } from '@shared/model/routineSteps'
import type { Routine } from '@shared/model/routines'
import { blockStepsEdits, dayBlockNow, STEP_GONE, tickEdits } from '@shared/engine/steps'
import { dayFileFrom, planBlock, type PlanBlock } from '@shared/model/plan'
import type { Step } from '@shared/model/steps'

describe('mapa funkcji w rd.json', () => {
  it('bez pola wszystko jest widoczne; chowa tylko `false` (zły wpis i nieznany – nie)', () => {
    expect(rdFrom(undefined).general.features).toEqual(ALL_FEATURES)
    expect(rdFrom({ general: { modules: { game: false } } }).general.features).toEqual(ALL_FEATURES)
    expect(Object.values(DEFAULT_GENERAL.features).every((x) => x)).toBe(true)
    expect(featuresFrom({ matrix: false, room: 0, stats: null, goals: 'nie', przyszla: false })).toEqual({ ...ALL_FEATURES, matrix: false })
    for (const bad of [null, [], 'nie', 7]) expect(featuresFrom(bad)).toEqual(ALL_FEATURES)
    expect(featureOn(rdFrom({ general: { features: { matrix: false } } }), 'matrix')).toBe(false)
  })

  it('kolejność, nazwy i opisy jak na makiecie', () => {
    expect(FEATURES.map(featureLabel)).toEqual(['Cele miesiąca', '„Strona B tygodnia”', 'Pokój', 'Statystyki', 'Macierz', 'Rutyny', '„Ocena puli”'])
    expect(FEATURES.slice(0, 5).map((id) => FEATURE_INFO[id].gone)).toEqual(['krok w planie porannym i pasek w „Tygodniu”', 'krok w poniedziałek rano', 'strona w menu', 'strona w menu', 'widok w „Sprawach”'])
  })

  it('pierwszy przełącznik na dwóch urządzeniach to dwa osobne pola – nie jedno pytanie o całą mapę', () => {
    const base = { schema: 1, general: { modules: { game: true } } }
    const with_ = (id: string) => ({ ...base, general: { ...base.general, features: { [id]: false } } })
    const paths = (id: string) => recordEdit('rd.json', base, with_(id))!.edits.map((e) => e.path.join('.'))
    expect(paths('matrix')).toEqual(['general.features.matrix'])
    expect(paths('room')).toEqual(['general.features.room'])
  })
})

const routine: Routine = { id: 'r1', name: 'Poranna', normal: [{ id: 'k1', name: 'woda', min: 5 }, { id: 'k2', name: 'kot', min: 5 }], worse: [{ id: 'g1', name: 'tylko woda', min: 5 }], archived: false }
const DAY = '2026-12-02'
const block = (steps: Step[] = []): PlanBlock => ({ ...planBlock({ id: 'b', categoryId: 'rutyny', startMin: 480, durationMin: 20, origin: 'user', routine: 'r1' })!, steps })
const own: Step = { id: 's1', title: 'własny', order: 0, done: false }
const dayOf = (raw: Record<string, unknown> | null) => (raw ? dayFileFrom(raw, DAY) : null)
/** What the block of `raw` shows – „Rutyny” put away or not. */
const shown = (raw: Record<string, unknown> | null, away: boolean, routines: readonly Routine[] = [routine]) =>
  shownSteps(dayBlockNow(raw, DAY, block()), routines, dayOf(raw), away).map((s) => `${s.title}${s.done ? ' ✓' : ''}`)
const ok = <T,>(x: T | { error: string }): T => {
  if (typeof x === 'object' && x && 'error' in x) throw new Error(String(x.error))
  return x as T
}

describe('„Rutyny” schowane: kroki bloku rutyny', () => {
  it('rutyn „nie ma” dla widoków, także gdy dzień trzyma jej listę; własne kroki bloku zostają', () => {
    const hidden = rdFrom({ general: { features: { routines: false } } })
    expect(usedRoutines(hidden, [routine])).toBeUndefined()
    expect(usedRoutines(rdFrom(undefined), [routine])).toEqual([routine])
    const day = { routineSteps: { b: { routine: 'r1', version: 'normal' as const, steps: [{ id: 'k1', title: 'woda', order: 0, done: false }] } } }
    expect(shownSteps(block(), [routine], day).map((s) => s.id)).toEqual(['k1'])
    expect(shownSteps(block(), [routine], day, true)).toEqual([])
    expect(shownSteps(block([own]), [routine], day, true).map((s) => s.id)).toEqual(['s1'])
  })

  it('odhaczony własny krok nie dopisuje listy rutyny do dnia, a kroku rutyny nie odhaczy spóźnione kliknięcie', () => {
    const tick = (stepId: string, b = block([own])) => tickEdits({ date: DAY, day: null, block: b, stepId, done: true, task: null, routines: [routine], away: true })
    expect(ok(tick('s1')).day.routineSteps).toBeUndefined()
    expect(tick('k1', block())).toEqual({ error: STEP_GONE })
  })

  it('krok dopisany przy schowanych: widać tylko jego, a po włączeniu wracają kroki rutyny z odhaczeniami i dopisek', () => {
    // „woda” odhaczona, gdy „Rutyny” były widoczne – dzień trzyma od tej chwili listę rutyny.
    const before = ok(tickEdits({ date: DAY, day: null, block: block(), stepId: 'k1', done: true, task: null, routines: [routine] })).day
    expect(shown(before, true)).toEqual([])
    const added = ok(blockStepsEdits({ date: DAY, day: before, block: block(), op: { op: 'add', id: 'n1', title: 'leki' }, task: null, routines: [routine], away: true })).day
    expect(shown(added, true)).toEqual(['leki'])
    expect(shown(added, false)).toEqual(['woda ✓', 'kot', 'leki'])
    // Ta sama lista co przy tym samym dopisku z widocznymi „Rutynami”.
    const same = ok(blockStepsEdits({ date: DAY, day: before, block: block(), op: { op: 'add', id: 'n1', title: 'leki' }, task: null, routines: [routine] })).day
    expect(added.blocks).toEqual(same.blocks)
    // Krok usunięty przy schowanych: rutyna wraca cała.
    const removed = ok(blockStepsEdits({ date: DAY, day: added, block: block(), op: { op: 'remove', id: 'n1' }, task: null, routines: [routine], away: true })).day
    expect(shown(removed, true)).toEqual([])
    expect(shown(removed, false)).toEqual(['woda ✓', 'kot'])
  })

  it('kroki rutyny zmienionej albo usuniętej po dopisku dalej są jej – nie wychodzą na jaw jako własne', () => {
    const added = ok(blockStepsEdits({ date: DAY, day: null, block: block(), op: { op: 'add', id: 'n1', title: 'leki' }, task: null, routines: [routine], away: true })).day
    expect(shown(added, true, [{ ...routine, normal: [{ id: 'k9', name: 'inny', min: 5 }] }])).toEqual(['leki'])
    expect(shown(added, true, [])).toEqual(['leki'])
  })

  it('ostatni własny krok odhaczony przy schowanych kończy listę, choć kroki rutyny czekają', () => {
    const added = ok(blockStepsEdits({ date: DAY, day: null, block: block(), op: { op: 'add', id: 'n1', title: 'leki' }, task: null, routines: [routine], away: true })).day
    const tick = (away: boolean) => ok(tickEdits({ date: DAY, day: added, block: block(), stepId: 'n1', done: true, task: null, routines: [routine], away }))
    expect(tick(true).finished).toBe(true)
    expect(tick(true).steps.map((s) => s.title)).toEqual(['leki'])
    expect(tick(true).block.steps.map((s) => [s.title, s.done])).toEqual([['woda', false], ['kot', false], ['leki', true]])
    expect(tick(false).finished).toBeUndefined()
  })
})
