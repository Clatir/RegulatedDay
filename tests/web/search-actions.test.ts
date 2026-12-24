// @vitest-environment jsdom
/**
 * D1081: the actions of the palette (Ctrl K) – the list for the states of the day (a block running flexible / fixed / a session, nothing running, a block selected
 * not begun, the plan to approve, the ritual due, the bar's „Dalej”) and that each calls the very function the same words call in the window (the panel's, the
 * menu's, the bar's); they are found by typing, stand on top, and the phone's palette has none.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import type { Names } from '@shared/blockName'
import { computeDay } from '@shared/engine/day'
import { computeEnergy } from '@shared/engine/energy'
import { morningWrite, type MorningListInput } from '@shared/engine/morningList'
import type { PlanBlock } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { buildIndex, GROUPS, searchIndex } from '@shared/search'
import type { WidgetView } from '@shared/widget'
import { SHORTCUTS } from '@renderer/lib/shortcuts'
import { paletteActions, type ActionHandlers, type MorningApproval } from '@renderer/features/search/actionList'
import type { DayModel } from '@renderer/store/day'
import { addDays } from '@shared/time/zone'
import { block, Scenario } from '../unit/engine/dsl'

const DATE = '2026-11-30'
const TOMORROW = addDays(DATE, 1)
const plan: PlanBlock[] = [
  { ...block({ id: 'a', cat: 'inne', at: '08:00', min: 60 }), origin: 'user' },
  { ...block({ id: 'b', cat: 'inne', at: '10:00', min: 60 }), origin: 'user' },
  { ...block({ id: 'f', cat: 'inne', at: '11:30', min: 30, fixed: true }), origin: 'user' },
  { ...block({ id: 'w', cat: 'inne', at: '12:00', min: 30, bg: true }), origin: 'user' },
  { ...block({ id: 'c', cat: 'inne', at: '13:00', min: 60 }), origin: 'user' },
  { ...block({ id: 's', cat: 'sesja', at: '15:00', min: 60 }), origin: 'user' }
]

function model(now: string, o: { started?: string; behind?: string; fixed?: string } = {}): DayModel {
  const s = new Scenario({ date: DATE, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null)
  if (o.started) s.start('b', o.started)
  if (o.fixed) s.start('f', o.fixed)
  if (o.behind) s.start('w', o.behind, { bg: true })
  const ctx = s.contextAt(s.at(now))
  const state = computeDay(ctx)
  return { date: DATE, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: true }) } as unknown as DayModel
}
const names = (m: DayModel): Names => ({ rd: rdFrom(undefined), settings: m.state.settings, routines: [], requests: [] })
const NAME = 'Inne obowiązki'

function handlers() {
  return { finish: vi.fn(), pause: vi.fn(), next: vi.fn(), parkRunning: vi.fn(), parkOpen: vi.fn(), move: vi.fn(), wokeNow: vi.fn(), approve: vi.fn(), ritual: vi.fn() } satisfies Record<keyof ActionHandlers, ReturnType<typeof vi.fn>>
}
const view = (o: { next?: string | null; ritual?: boolean; hidden?: boolean; block?: string | null } = {}): WidgetView =>
  ({ hidden: o.hidden === true, ritual: o.ritual === true, block: o.block ? { name: o.block } : null, buttons: { next: o.next != null, nextName: o.next ?? null } }) as unknown as WidgetView
const NOTHING: MorningListInput = { date: DATE, checkin: null, days: [], worse: null, behind: [], sessions: [], holidays: [], series: [], dayType: 'zwykly', lighter: false, deadlines: [], order: null, sideB: null, goals: null, boundary: null }
const waiting = morningWrite({ ...NOTHING, checkin: { shortNight: null }, sessions: [{ id: 'ny', name: 'NY' }], deadlines: [{ id: 't1', title: 'Umowa', due: 'dziś' }], boundary: '17:45' })
const approval = (m: DayModel, o: Partial<MorningApproval> = {}): MorningApproval => ({ model: m, names: names(m), write: waiting, queue: null, shown: true, ...o })

type In = Partial<Parameters<typeof paletteActions>[0]>
function list(m: DayModel | null, o: In = {}, on = handlers()) {
  const out = paletteActions({ today: DATE, model: m, selected: null, names: names(m ?? model('10:30')), view: null, morning: null, on: on as unknown as ActionHandlers, ...o })
  return { out, on, titles: out.map((a) => a.record.title) }
}
const pick = (out: ReturnType<typeof list>['out'], id: string) => out.find((a) => a.record.id === id)!

describe('D1081: działania palety dla stanów dnia', () => {
  it('blok elastyczny z przodu: „Skończyłem: X”, „Pauza”, „Zaparkuj X” – jak panel; każde woła tę samą funkcję', () => {
    const m = model('10:30', { started: '10:00' })
    const { out, on, titles } = list(m)
    expect(titles).toEqual([`Skończyłem: ${NAME}`, 'Pauza', `Zaparkuj ${NAME}`])
    expect(out.every((a) => a.record.kind === 'action')).toBe(true)
    expect(pick(out, 'pause:b').record.hint).toBe(NAME)
    pick(out, 'finish:b').run()
    expect(on.finish).toHaveBeenCalledWith('b')
    pick(out, 'pause:b').run()
    expect(on.pause).toHaveBeenCalledWith('b')
    pick(out, 'park:b').run()
    expect(on.parkRunning).toHaveBeenCalledWith('b')
    expect(on.parkOpen).not.toHaveBeenCalled()
  })

  it('blok stały z przodu: „Skończyłem” tak, „Pauza” i „Zaparkuj” nie (`pausableFront`); sesja – tak samo', () => {
    expect(list(model('11:40', { fixed: '11:30' })).titles).toEqual([`Skończyłem: ${NAME}`])
    // A session in front: not paused nor parked either (the bar's rule).
    const s = new Scenario({ date: DATE, plan, wake: '06:30', settings: { transitionBufferMin: 0 } }).observe('06:30', null).start('s', '15:00')
    const ctx = s.contextAt(s.at('15:10'))
    const state = computeDay(ctx)
    const m = { date: DATE, ctx, state, energy: computeEnergy(ctx, state, { moduleOn: true }) } as unknown as DayModel
    expect(list(m).titles).toEqual(['Skończyłem: Sesja tradingowa'])
  })

  it('nic nie trwa i nic nie zaznaczono: żadnych działań na bloku', () => {
    // D1113: a morning later than planned with nothing begun by hand has „Wstałem teraz” – no action on a block.
    expect(list(model('10:30')).titles).toEqual(['Wstałem teraz'])
    expect(list(null).titles).toEqual([])
  })

  it('zaznaczony niezaczęty: „Zaparkuj X” (menu – dzień zapisuje i mówi „Cofnij”) i „Przenieś X na jutro”', () => {
    const m = model('10:30')
    const { out, on, titles } = list(m, { selected: { date: DATE, id: 'c', model: m } })
    expect(titles).toEqual([`Zaparkuj ${NAME}`, `Przenieś ${NAME} na jutro`, 'Wstałem teraz'])
    pick(out, 'park:c').run()
    expect(on.parkOpen).toHaveBeenCalledWith(DATE, 'c')
    expect(on.parkRunning).not.toHaveBeenCalled()
    pick(out, 'move:c').run()
    expect(on.move).toHaveBeenCalledWith(DATE, 'c', TOMORROW)
  })

  it('trwa jeden, zaznaczony inny: zaznaczony ma pierwszeństwo w „Zaparkuj” i „Przenieś”; „Skończyłem” i „Pauza” – trwającego', () => {
    const m = model('10:30', { started: '10:00' })
    const { out, titles } = list(m, { selected: { date: DATE, id: 'c', model: m } })
    expect(titles).toEqual([`Skończyłem: ${NAME}`, 'Pauza', `Zaparkuj ${NAME}`, `Przenieś ${NAME} na jutro`])
    expect(out.map((a) => a.record.id)).toEqual(['finish:b', 'pause:b', 'park:c', 'move:c'])
  })

  it('zaznaczony blok trwający w tle: jego „Skończyłem” (reguła menu) i „Zaparkuj” przez akcję paska; „Przenieś” – nie (zaczęty)', () => {
    const m = model('12:10', { started: '10:00', behind: '12:00' })
    const { out } = list(m, { selected: { date: DATE, id: 'w', model: m } })
    expect(out.map((a) => a.record.id)).toEqual(['finish:w', 'finish:b', 'pause:b', 'park:w'])
  })

  it('zaznaczony: minięty niezaczęty można przenieść na jutro (reguła menu); trwający i zdjęty z planu – nie; dzień oglądany to „jutro” – nie', () => {
    const m = model('10:30', { started: '10:00' })
    expect(list(m, { selected: { date: DATE, id: 'a', model: m } }).out.map((a) => a.record.id)).toContain('move:a')
    // Running (begun): the menu's rule of a new place says „zaczęty”.
    expect(list(m, { selected: { date: DATE, id: 'b', model: m } }).out.map((a) => a.record.id)).not.toContain('move:b')
    // The day shown is tomorrow: its shortcut „Jutro” is the day shown (disabled in the window) – no action.
    expect(list(m, { selected: { date: TOMORROW, id: 'c', model: m } }).titles.some((t) => t.includes('na jutro'))).toBe(false)
    // A block the day does not have: nothing.
    expect(list(m, { selected: { date: DATE, id: 'nie-ma', model: m } }).out.some((a) => a.record.id.endsWith('nie-ma'))).toBe(false)
  })

  it('„Dalej: Y” tylko gdy pasek je pokazuje; pasek schowany („Odcinam się”) – nic z paska', () => {
    const m = model('10:30', { started: '10:00' })
    expect(list(m, { view: view({ next: 'Raport' }) }).titles).toEqual([`Skończyłem: ${NAME}`, 'Pauza', 'Dalej: Raport', `Zaparkuj ${NAME}`])
    const { out, on } = list(m, { view: view({ next: 'Raport' }) })
    pick(out, 'next').run()
    expect(on.next).toHaveBeenCalledTimes(1)
    // The last of the plan – „Dalej” begins nothing (no name): the bar says plain „Dalej”, the palette leaves it out.
    expect(list(m, { view: view({ next: null }) }).titles).not.toContain('Dalej')
    expect(list(m, { view: { ...view({ next: 'Raport' }), hidden: true } as WidgetView }).titles.some((t) => t.startsWith('Dalej'))).toBe(false)
  })

  it('„Zatwierdź plan” gdy plan poranny ma co zapisać – słowa „Zapisze: …” karty w podpowiedzi; woła to samo zatwierdzanie z odpowiedziami listy', () => {
    const m = model('07:00')
    const morning = approval(m)
    const { out, on } = list(m, { morning })
    expect(out.map((a) => a.record.title)).toEqual(['Zatwierdź plan', 'Wstałem teraz'])
    expect(out[0]!.record.hint).toBe('zapisze: check-in jak zwykle, granica 17:45, sesja NY jak w planie, termin pominięty')
    out[0]!.run()
    expect(on.approve).toHaveBeenCalledWith(morning)
    expect(list(m, { morning: { ...morning, shown: false } }).titles).toEqual(['Wstałem teraz'])
    // Nothing to answer – the approval alone: its hour; the boundary not known and nothing else – no hint.
    expect(list(m, { morning: approval(m, { write: morningWrite({ ...NOTHING, boundary: '17:45' }) }) }).out[0]!.record.hint).toBe('zapisze: granica 17:45')
    expect(list(m, { morning: approval(m, { write: morningWrite(NOTHING) }) }).out[0]!.record.hint).toBeUndefined()
    // D1129: the fixes of the week stay – only their own button takes them.
    const fixes = ['a', 'b'].map((id) => ({ id, kind: 'start' as const, template: 't', templateName: 'Roboczy', block: id, name: id, text: id, was: 780, to: 840, preset: true }))
    expect(list(m, { morning: approval(m, { write: morningWrite({ ...NOTHING, boundary: '17:45', sideB: '12.10–18.10', fixes }) }) }).out[0]!.record.hint).toBe('zapisze: granica 17:45 · bez odpowiedzi zostaje: 2 poprawki szablonu')
  })

  it('„Rytuał” gdy pasek go ma (rytuał do zrobienia); otwiera rytuał', () => {
    const m = model('21:00')
    const { out, on } = list(m, { view: view({ ritual: true }) })
    expect(out.map((a) => a.record.title)).toEqual(['Rytuał'])
    out[0]!.run()
    expect(on.ritual).toHaveBeenCalledTimes(1)
    expect(list(m, { view: view({ ritual: false }) }).titles).toEqual([])
  })

  it('D1113: „Wstałem teraz” – póki stoi przycisk przy „pobudka”; podpowiedź mówi, co zrobi; Enter woła to samo', () => {
    const { out, on } = list(model('08:12'))
    expect(out.map((a) => [a.record.title, a.record.hint])).toEqual([['Wstałem teraz', 'Pobudka 08:10, poranne bloki 100 min później; stałe zostają']])
    out[0]!.run()
    expect(on.wokeNow).toHaveBeenCalledWith(DATE)
    // A block begun by you, or the noon gone by – none.
    expect(list(model('10:30', { started: '10:00' })).titles).not.toContain('Wstałem teraz')
    expect(list(model('12:00')).titles).toEqual([])
  })

  it('kolejność: Skończyłem, Pauza, Dalej, Zaparkuj, Przenieś, Zatwierdź plan, Rytuał', () => {
    const m = model('10:30', { started: '10:00' })
    const { titles } = list(m, { selected: { date: DATE, id: 'c', model: m }, view: view({ next: 'Pisanie', ritual: true }), morning: approval(m) })
    expect(titles).toEqual([`Skończyłem: ${NAME}`, 'Pauza', 'Dalej: Pisanie', `Zaparkuj ${NAME}`, `Przenieś ${NAME} na jutro`, 'Zatwierdź plan', 'Rytuał'])
  })
})

describe('D1081: działania w wyszukiwaniu i w oknie', () => {
  it('znajdowane wpisaniem („skoń”, „pauz”, „jutro”, „zatw”, „rytu”), w grupie „Działania” na górze listy grup', () => {
    const m = model('10:30', { started: '10:00' })
    const { out } = list(m, { selected: { date: DATE, id: 'c', model: m }, view: view({ next: 'Pisanie', ritual: true }), morning: approval(m) })
    const index = buildIndex(out.map((a) => a.record))
    const found = (q: string) => searchIndex(index, q, DATE).flatMap((g) => g.hits.map((h) => [g.label, h.record.title]))
    expect(found('skoń')).toEqual([['Działania', `Skończyłem: ${NAME}`]])
    expect(found('pauz')).toEqual([['Działania', 'Pauza']])
    expect(found('jutro')).toEqual([['Działania', `Przenieś ${NAME} na jutro`]])
    expect(found('zatw')).toEqual([['Działania', 'Zatwierdź plan']])
    expect(found('rytu')).toEqual([['Działania', 'Rytuał']])
    expect(found('dalej')).toEqual([['Działania', 'Dalej: Pisanie']])
    expect(GROUPS[0]!.id).toBe('action')
  })

  it('okno podaje je tylko w oknie głównym: paleta telefonu (`compact`) bez nich, zaznaczenie z „Dziś” w sklepie', () => {
    const palette = readFileSync('src/renderer/features/search/Palette.tsx', 'utf8')
    expect(palette).toMatch(/const own = compact \? NO_ACTIONS : actions/)
    expect(palette).toMatch(/\{!compact && <PaletteActions /)
    // The list of shortcuts (F1) says it.
    expect(SHORTCUTS.find(([k]) => k === 'Ctrl+K')![1]).toMatch(/Zaparkuj.*Przenieś na jutro.*Zatwierdź plan.*Rytuał/)
    const page = readFileSync('src/renderer/features/today/TodayPage.tsx', 'utf8')
    expect(page).toMatch(/publishDaySelection\(date, group\.sel\.selected, openId\)/)
  })
})
