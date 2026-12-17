// @vitest-environment jsdom
/**
 * The phone's „Sprawy” (D877 / FX-20, D878 / X-17, T4607): a tap on the words of a sprawa opens it (the title is a field only in the opened one – a field
 * would open the keyboard at a tap); the box „zrobione” in the row (and in the phone's „Dzień”); a computer keeps the title field and has no box.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { DataView, EditEntry, RawRecord, RdApi } from '@shared/api'
import { paths } from '@shared/data/paths'
import { rdFrom } from '@shared/model/rd'
import { newRequest, newTask, requestFrom } from '@shared/model/requests'
import { addDays } from '@shared/time/zone'
import { logicalDayOf } from '@shared/time/day'
import { CompactContext } from '@renderer/components/compact'
import { CasesPage } from '@renderer/features/cases/CasesPage'
import { DONE_FROM_MAX, doneFromOf, rememberDoneFrom } from '@renderer/features/cases/doneFrom'
import { CasesPanel } from '@renderer/features/cases/CasesPanel'
import { CasesRitualPart } from '@renderer/features/cases/CasesRitual'
import { installEscape } from '@renderer/lib/escape'
import { useData } from '@renderer/store/data'
import { closeToast, useUi } from '@renderer/store/ui'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  Element.prototype.scrollIntoView = () => undefined
})
const data = useData.getState()
let root: Root | null = null
let host: HTMLElement | null = null
let offEscape: (() => void) | null = null
beforeEach(() => {
  localStorage.clear()
  offEscape = installEscape()
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  offEscape?.()
  for (const t of useUi.getState().toasts) closeToast(t.id)
  useData.setState(data, true)
})

const TODAY = logicalDayOf(Date.now())
const rel = (id: string) => paths.record('request', id)
const task = (id: string, age: number, p: Partial<Parameters<typeof newTask>[3]> = {}) => newTask(id, Date.now() - age * 1000, TODAY, { title: `zadanie ${id}`, estimateMin: 30, ...p })!

/** The window over a folder of records; the edits are laid (applied) as the folder would. */
function stub(records: RawRecord[]) {
  const sent: EditEntry[][] = []
  const state = { records: [...records] }
  const view = (): DataView => ({ status: 'open', rd: null, templates: [], lectures: [], requests: state.records, routines: [], series: [], seriesDays: {}, computers: [] }) as unknown as DataView
  const apply = (e: EditEntry) => {
    if (!e.rel.startsWith('requests/')) return
    const id = e.rel.slice('requests/'.length, -'.json'.length)
    const was = state.records.find((r) => r.id === id)
    state.records = state.records.filter((r) => r.id !== id)
    if (e.remove) return
    const next: RawRecord = { ...(e.create ? { id } : (was ?? { id })) }
    for (const ed of e.edits) next[ed.path[0]!] = ed.value
    state.records.push(next)
  }
  const rd: Partial<RdApi> = {
    dayFiles: async () => ({}),
    caseDays: async () => ({ files: {}, gone: {}, begun: {} }),
    dayData: async (date) => ({ date, dayFile: null, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false }),
    edit: async (entries) => (sent.push(entries), entries.forEach(apply), entries.map(() => ({ status: 'applied' as const }))),
    dataView: async () => view(),
    requestCounters: async () => ({ today: { count: 0, minutes: 0 }, week: { count: 0, minutes: 0 }, byPerson: {}, complete: true })
  }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = rd
  useData.setState({ view: view(), rd: rdFrom({}), requests: state.records.map((r) => requestFrom(r)!) })
  /** What the sent edits wrote into the field `name` of the record `id` (the last write). */
  const wrote = (id: string, name: string): unknown => sent.flat().filter((e) => e.rel === rel(id)).flatMap((e) => e.edits).filter((ed) => ed.path[0] === name).map((ed) => ed.value).at(-1)
  const publish = () => useData.setState({ view: view(), requests: state.records.map((r) => requestFrom(r)!) })
  /** The record gone from the folder (removed on another computer); `bring` puts it back (a „Cofnij”). */
  const take = (id: string) => {
    const was = state.records.find((r) => r.id === id)!
    state.records = state.records.filter((r) => r.id !== id)
    publish()
    return () => (state.records.push(was), publish())
  }
  return { sent, wrote, take, record: (id: string) => state.records.find((r) => r.id === id) }
}

const q = (id: string, el: ParentNode = document) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const row = (id: string) => document.querySelector<HTMLElement>(`[data-testid="case-row"][data-case="${id}"]`)!
const click = (el: Element, init: MouseEventInit = {}) => act(async () => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init })))
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
/** The menu of a row opened as the phone opens it (a hold – the same `contextmenu` as the right button). */
const hold = (el: Element) => act(async () => void el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 80 })))
const render = async (compact: boolean, node: ReturnType<typeof createElement> = createElement(CasesPage)) => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, node)))
}

describe('sprawa na telefonie (D877, D878)', () => {
  it('zwinięta: słowa to przycisk, nie pole; dotknięcie rozwija, tytuł jest polem w rozwiniętej', async () => {
    stub([task('a', 1)])
    await render(true)
    expect(q('case-title', row('a'))).toBeNull()
    expect(q('case-title-text', row('a'))!.textContent).toBe('zadanie a')
    await click(q('case-title-text', row('a'))!)
    expect(q('case-more', row('a'))).not.toBeNull()
    expect(q('case-title', row('a'))).not.toBeNull()
    expect(q('case-title-text', row('a'))).toBeNull()
    await click(q('case-expand', row('a'))!)
    expect(q('case-more', row('a'))).toBeNull()
    expect(q('case-title-text', row('a'))).not.toBeNull()
  })
  it('pole „zrobione” w wierszu przenosi sprawę do „Zrobione”; w „Zrobione” zaznaczone, odznaczenie – bez pamięci listy do „Dziś”', async () => {
    // Done elsewhere (no memory of its list on this phone): D878's „Dziś”.
    const s = stub([task('a', 1, { list: 'done' } as never)])
    await render(true)
    const done = q('case-done-check', row('a')) as HTMLInputElement
    expect(done.checked).toBe(true)
    await click(done)
    await settle()
    expect(s.wrote('a', 'list')).toBe('today')
  })
  it('D886: pole „zrobione” w wierszu przenosi do „Zrobione”', async () => {
    const s = stub([task('a', 1)])
    await render(true)
    const box = q('case-done-check', row('a')) as HTMLInputElement
    expect(box.checked).toBe(false)
    await click(box)
    await settle()
    expect(s.wrote('a', 'list')).toBe('done')
    expect((q('case-done-check', row('a')) as HTMLInputElement).checked).toBe(true)
  })
  it.each(['week', 'inbox', 'someday', 'today'] as const)('D886: odznaczona z „Zrobione” wraca na listę „%s”, z której przyszła', async (list) => {
    const s = stub([task('a', 1, { list } as never)])
    await render(true)
    await click(q('case-done-check', row('a'))!)
    await settle()
    expect(s.wrote('a', 'list')).toBe('done')
    await click(q('case-done-check', row('a'))!)
    await settle()
    expect(s.wrote('a', 'list')).toBe(list)
  })
  it('D886: telefon pamięta listę także po ponownym otwarciu ekranu (pamięć telefonu)', async () => {
    const s = stub([task('a', 1, { list: 'week' } as never)])
    await render(true)
    await click(q('case-done-check', row('a'))!)
    await settle()
    act(() => root?.unmount())
    host?.remove()
    await render(true)
    await click(q('case-done-check', row('a'))!)
    await settle()
    expect(s.wrote('a', 'list')).toBe('week')
  })
  it('D886: przycisk „Zrobione” w rozwiniętej sprawie pamięta listę tak samo', async () => {
    const s = stub([task('a', 1, { list: 'week' } as never)])
    await render(true)
    await click(q('case-title-text', row('a'))!)
    await click(q('case-done', row('a'))!)
    await settle()
    await click(q('case-done-check', row('a'))!)
    await settle()
    expect(s.wrote('a', 'list')).toBe('week')
  })
  it('komputer: tytuł jest polem od razu; pole „zrobione” w wierszu jak na telefonie (D1080)', async () => {
    const s = stub([task('a', 1)])
    await render(false)
    expect(q('case-title', row('a'))).not.toBeNull()
    expect(q('case-title-text', row('a'))).toBeNull()
    const box = q('case-done-check', row('a')) as HTMLInputElement
    expect(box).not.toBeNull()
    await click(box)
    await settle()
    expect(s.wrote('a', 'list')).toBe('done')
  })
  it('„Dzień” na telefonie: pole „zrobione” w wierszu panelu', async () => {
    const s = stub([task('a', 1, { list: 'today' } as never)])
    await render(true, createElement(CasesPanel, { drag: null, grab: () => undefined, draggable: false, onPlan: () => undefined }))
    const chip = q('case-chip')!
    const box = q('case-chip-done', chip) as HTMLInputElement
    expect(box).not.toBeNull()
    await click(box)
    await settle()
    expect(s.wrote('a', 'list')).toBe('done')
  })
  it('D886: pole „zrobione” w „Dniu” pamięta listę – odznaczenie w „Sprawach” wraca na nią (przegląd TELN3)', async () => {
    const s = stub([task('a', 1, { list: 'inbox' } as never)])
    await render(true, createElement(CasesPanel, { drag: null, grab: () => undefined, draggable: false, onPlan: () => undefined }))
    await click(q('case-chip-done', q('case-chip')!)!)
    await settle()
    expect(s.wrote('a', 'list')).toBe('done')
    act(() => root?.unmount())
    host?.remove()
    await render(true)
    await click(q('case-done-check', row('a'))!)
    await settle()
    expect(s.wrote('a', 'list')).toBe('inbox')
  })
  it('D886: „Zrobione” z menu sprawy na telefonie pamięta listę (przegląd TELN3)', async () => {
    const s = stub([task('a', 1, { list: 'week' } as never)])
    await render(true)
    await hold(row('a'))
    await click(q('cases-menu-done')!)
    await settle()
    expect(s.wrote('a', 'list')).toBe('done')
    await click(q('case-done-check', row('a'))!)
    await settle()
    expect(s.wrote('a', 'list')).toBe('week')
  })
  it('D886: „Zrobione” po pytaniu o niezapisane powtarzanie („Odrzuć”) pamięta listę (przegląd TELN3)', async () => {
    const s = stub([task('a', 1, { list: 'week' } as never)])
    await render(true)
    await click(q('case-title-text', row('a'))!)
    await click(q('case-repeat-open', row('a'))!)
    await act(async () => {
      const rule = q('series-rule', row('a')) as HTMLSelectElement
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(rule, 'workdays')
      rule.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await click(q('case-done', row('a'))!)
    expect(q('rule-unsaved')).not.toBeNull()
    await click(q('rule-unsaved-discard')!)
    await settle()
    expect(s.wrote('a', 'list')).toBe('done')
    await click(q('case-done-check', row('a'))!)
    await settle()
    expect(s.wrote('a', 'list')).toBe('week')
  })
  it('komputer, D1080 (T6196): pole „zrobione” po pytaniu o niezapisane powtarzanie („Odrzuć”) też pamięta listę – odznaczenie wraca na nią, nie do „Dziś”', async () => {
    const s = stub([task('a', 1, { list: 'week' } as never)])
    await render(false)
    await click(q('case-expand', row('a'))!)
    await click(q('case-repeat-open', row('a'))!)
    await act(async () => {
      const rule = q('series-rule', row('a')) as HTMLSelectElement
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(rule, 'workdays')
      rule.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await click(q('case-done-check', row('a'))!)
    expect(q('rule-unsaved')).not.toBeNull()
    await click(q('rule-unsaved-discard')!)
    await settle()
    expect(s.wrote('a', 'list')).toBe('done')
    await click(q('case-done-check', row('a'))!)
    await settle()
    expect(s.wrote('a', 'list')).toBe('week')
  })
  it('D886: pamięć puszczona po powrocie z „Zrobione”; sprawa zrobiona potem gdzie indziej (komputer) wraca do „Dziś” (przegląd TELN3)', async () => {
    const s = stub([task('a', 1, { list: 'week' } as never)])
    await render(true)
    await click(q('case-done-check', row('a'))!)
    await settle()
    expect(localStorage.getItem('rd.caseDoneFrom')).toContain('"a"')
    await click(q('case-done-check', row('a'))!)
    await settle()
    expect(s.wrote('a', 'list')).toBe('week')
    expect(localStorage.getItem('rd.caseDoneFrom') ?? '{}').not.toContain('"a"')
    // Done on the phone again, then out of „Zrobione” and done anew on a computer an hour later: the phone's memory is not of that done.
    await click(q('case-done-check', row('a'))!)
    await settle()
    expect(doneFromOf('a', Date.now() + 3_600_000)).toBe('today')
    expect(doneFromOf('a', Date.now())).toBe('week')
  })
  it('D886: wyjście z „Zrobione” przez menu („Przywróć”, „Przenieś na listę”) puszcza pamięć (przegląd TELN3)', async () => {
    stub([task('a', 1, { list: 'week' } as never), task('b', 2, { list: 'someday' } as never)])
    await render(true)
    await click(q('case-done-check', row('a'))!)
    await click(q('case-done-check', row('b'))!)
    await settle()
    expect(Object.keys(JSON.parse(localStorage.getItem('rd.caseDoneFrom')!))).toEqual(['a', 'b'])
    await hold(row('a'))
    await click(q('cases-menu-restore')!)
    await settle()
    await hold(row('b'))
    await click(q('cases-menu-list')!)
    await click(q('cases-menu-list-today')!)
    await settle()
    expect(JSON.parse(localStorage.getItem('rd.caseDoneFrom') ?? '{}')).toEqual({})
  })
  it('D886: wyjście z „Zrobione” odrzucone przy zapisie (konflikt) nie puszcza pamięci listy – pole i menu „Przywróć” (przegląd TELN3, T4777)', async () => {
    const s = stub([task('a', 1, { list: 'week' } as never), task('b', 2, { list: 'someday' } as never)])
    await render(true)
    await click(q('case-done-check', row('a'))!)
    await click(q('case-done-check', row('b'))!)
    await settle()
    expect(Object.keys(JSON.parse(localStorage.getItem('rd.caseDoneFrom')!))).toEqual(['a', 'b'])
    // The folder refuses the writes: the sprawy stay in „Zrobione”, and so does the memory of their lists.
    const rd = (window as unknown as { rd: Partial<RdApi> }).rd
    const edit = rd.edit!
    rd.edit = async (entries) => entries.map(() => ({ status: 'conflict' as const }))
    await click(q('case-done-check', row('a'))!)
    await settle()
    await hold(row('b'))
    await click(q('cases-menu-restore')!)
    await settle()
    expect(Object.keys(JSON.parse(localStorage.getItem('rd.caseDoneFrom')!)), 'nothing was saved – nothing forgotten').toEqual(['a', 'b'])
    // The writes go through again: the box takes „a” back to the list it came from, and lets it go.
    rd.edit = edit
    await click(q('case-done-check', row('a'))!)
    await settle()
    expect(s.wrote('a', 'list')).toBe('week')
    expect(Object.keys(JSON.parse(localStorage.getItem('rd.caseDoneFrom')!))).toEqual(['b'])
  })
  it('D886: „Zrobione” i „Tak” rytuału na telefonie pamiętają listę (przegląd TELN3)', async () => {
    const s = stub([task('a', 1, { list: 'today' } as never), task('b', 2, { list: 'week' } as never)])
    const rd = (window as unknown as { rd: Partial<RdApi> }).rd
    rd.casesRitual = async () => ({ back: [s.record('a')].map((r) => requestFrom(r!)!), questions: [{ id: `task:${TODAY}:x`, task: 'b', block: 'x', title: 'zadanie b', endedAt: Date.now() }], someday: null })
    await render(true, createElement(CasesRitualPart, { date: TODAY }))
    await settle()
    await click(q('ritual-case-done')!)
    await click(q('ritual-task-done')!)
    await settle()
    expect(JSON.parse(localStorage.getItem('rd.caseDoneFrom')!)).toMatchObject({ a: { list: 'today' }, b: { list: 'week' } })
  })
  it('„Dzień” na komputerze: pole „zrobione” w wierszu panelu (D1080) – jeden klik, bez zaznaczenia wiersza i bez przeciągania', async () => {
    const s = stub([task('a', 1, { list: 'today' } as never)])
    await render(false, createElement(CasesPanel, { drag: null, grab: () => undefined, onPlan: () => undefined }))
    const box = q('case-chip-done')!
    expect(box).not.toBeNull()
    await click(box)
    await settle()
    expect(s.wrote('a', 'list')).toBe('done')
  })
  it('komputer, D1080: pole „zrobione” odznaczone w „Zrobione” wraca na listę, z której sprawa przyszła; klik w pole nie zaznacza wiersza', async () => {
    const s = stub([task('a', 1, { list: 'week' } as never)])
    await render(false)
    await click(q('case-done-check', row('a'))!)
    await settle()
    expect(s.wrote('a', 'list')).toBe('done')
    const box = q('case-done-check', row('a')) as HTMLInputElement
    expect(box.checked).toBe(true)
    expect(row('a').className).not.toContain('border-lamp')
    await click(box)
    await settle()
    expect(s.wrote('a', 'list')).toBe('week')
  })
})

describe('zwarty wiersz sprawy na telefonie (D956, D979)', () => {
  const counters = (today: [number, number], week: [number, number]) => {
    const rd = (window as unknown as { rd: Partial<RdApi> }).rd
    rd.requestCounters = async () => ({ today: { count: today[0], minutes: today[1] }, week: { count: week[0], minutes: week[1] }, byPerson: {}, complete: true })
  }
  it('zamknięty: pole wyboru, tytuł, „…”; pod tytułem szara linia „30 min · termin za 3 dni” i „Zaplanuj”; bez „▸” i bez pola szacunku', async () => {
    stub([task('a', 1, { dueDate: addDays(TODAY, 3) })])
    await render(true)
    const r = row('a')
    expect(q('case-expand', r)).toBeNull()
    expect(q('request-estimate', r)).toBeNull()
    expect(q('case-done-check', r)).not.toBeNull()
    expect(q('case-menu', r)).not.toBeNull()
    expect(q('case-meta-text', r)!.textContent).toBe('30 min · termin za 3 dni')
    expect(q('case-plan-open', r)!.textContent).toBe('Zaplanuj')
    // The title above the grey line, the button at the line's right.
    const body = q('case-line-body', r)!
    expect([...body.children].map((c) => (c as HTMLElement).dataset.testid)).toEqual(['case-line-title', 'case-line-meta'])
    expect(q('case-title-text', r)!.querySelector('.line-clamp-2')!.textContent).toBe('zadanie a')
  })
  it('szara linia: sam szacunek, gdy nie ma terminu; termin po czasie – „po terminie” czerwony; priorytet i stan za nimi', async () => {
    stub([task('a', 1), task('b', 2, { dueDate: addDays(TODAY, -1) }), task('c', 3, { dueDate: addDays(TODAY, 1), priority: 'p1' } as never)])
    await render(true)
    expect(q('case-meta-text', row('a'))!.textContent).toBe('30 min')
    expect(q('case-meta-text', row('b'))!.textContent).toBe('30 min · po terminie')
    expect(q('case-due', row('b'))!.dataset.tone).toBe('over')
    expect(q('case-meta-text', row('c'))!.textContent).toBe('30 min · termin jutro · P1')
  })
  it('prośba bez szacunku – szara linia bez liczby minut; prośba bez osoby – sama notatka, bez „osoba: ?:” (D1003)', async () => {
    const rq = newRequest('q1', Date.now() - 1000, { person: null, estimateMin: null, note: 'Odkurzyć salon' }) as RawRecord
    stub([rq])
    await render(true)
    expect(q('case-title-text', row('q1'))!.textContent).toBe('Odkurzyć salon')
    expect(q('case-meta-text', row('q1'))?.textContent ?? '').not.toMatch(/min/)
  })
  it('dotknięcie tytułu albo szarej linii rozwija; w rozwiniętej jest pole szacunku i „▾”, który zwija', async () => {
    stub([task('a', 1), task('b', 2)])
    await render(true)
    await click(q('case-meta-text', row('a'))!)
    expect(q('case-more', row('a'))).not.toBeNull()
    expect(q('request-estimate', row('a'))).not.toBeNull()
    expect(q('case-meta-text', row('a'))).toBeNull()
    expect(q('case-expand', row('a'))!.textContent).toBe('▾')
    await click(q('case-expand', row('a'))!)
    expect(q('request-estimate', row('a'))).toBeNull()
    expect(q('case-meta-text', row('a'))).not.toBeNull()
    await click(q('case-title-text', row('b'))!)
    expect(q('request-estimate', row('b'))).not.toBeNull()
    expect(q('case-plan-open', row('b'))).not.toBeNull()
  })
  it('dotknięcie szarej linii rozwija tak samo jak tytułu – bez zaznaczania wiersza (jak przy tytule); tytuł mówi, że jest zwinięty', async () => {
    stub([task('a', 1), task('b', 2)])
    await render(true)
    const title = q('case-title-text', row('a'))!
    expect(title.getAttribute('aria-expanded')).toBe('false')
    expect(title.getAttribute('aria-label')).toBe('zadanie a – rozwiń sprawę')
    expect(title.textContent).toBe('zadanie a')
    const meta = q('case-meta-text', row('a'))!
    expect(meta.tagName).toBe('BUTTON')
    expect(meta.getAttribute('aria-expanded')).toBe('false')
    await click(meta)
    expect(q('case-more', row('a'))).not.toBeNull()
    expect(row('a').className).not.toContain('border-lamp')
    await click(q('case-title-text', row('b'))!)
    expect(row('b').className).not.toContain('border-lamp')
  })
  it('komputer: wiersz jak dotąd – „▸”, pole szacunku i „Zaplanuj…” w wierszu', async () => {
    stub([task('a', 1)])
    await render(false)
    expect(q('case-expand', row('a'))).not.toBeNull()
    expect(q('request-estimate', row('a'))).not.toBeNull()
    expect(q('case-meta-text', row('a'))).toBeNull()
    expect(q('case-plan-open', row('a'))!.textContent).toBe('Zaplanuj…')
  })
  it('podpowiedź „!jutro … @pt” nie stoi nad listą – jest szarą linią pod polem nowego zadania, dopóki pole nie mówi, co ustawiły słowa', async () => {
    stub([task('a', 1)])
    await render(true)
    expect(q('requests')!.textContent).not.toContain('„!jutro”')
    await click(q('case-new')!)
    expect(q('case-add-hint')!.textContent).toBe('„!jutro” na końcu tytułu ustawia termin, „@pt” – datę wykonania')
    await act(async () => {
      const input = q('case-add-title') as HTMLInputElement
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Kupić chleb !jutro')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(q('case-add-hint')).toBeNull()
    expect(q('case-add-preview')!.textContent).toMatch(/termin/i)
  })
  it('komputer: podpowiedź stoi przy „+ Zadanie” (z Ctrl+N), pole nowego zadania jej nie ma', async () => {
    stub([task('a', 1)])
    await render(false)
    expect(q('requests')!.textContent).toContain('Ctrl+N – nowe zadanie · „!jutro”')
    await click(q('case-new')!)
    expect(q('case-add-hint')).toBeNull()
  })
  it('licznik próśb: schowany, gdy „dziś” i „w tym tygodniu” są zerowe; gdy coś liczy – ze słowem „Prośby” na początku', async () => {
    stub([task('a', 1)])
    counters([0, 0], [0, 0])
    await render(true)
    await settle()
    expect(q('request-counters')).toBeNull()
    act(() => root?.unmount())
    host?.remove()
    counters([1, 20], [2, 35])
    await render(true)
    await settle()
    const c = q('request-counters')!
    expect(c.textContent).toMatch(/^Prośby/)
    expect(c.textContent).toBe('Prośby – dziś: 1 (20 min) · w tym tygodniu: 2 (35 min)')
  })
  it('komputer: licznik zawsze, także z zerami, ze słowem „Prośby” jak na telefonie (D999)', async () => {
    stub([task('a', 1)])
    counters([0, 0], [0, 0])
    await render(false)
    await settle()
    expect(q('request-counters')!.textContent).toBe('Prośby – dziś: 0 · w tym tygodniu: 0')
  })
})

describe('pamięć listy przed „zrobione” (D886)', () => {
  it('trzyma najnowsze; najstarsze wracają do „Dziś”; „Zrobione” się nie zapamiętuje; zepsuty zapis – „Dziś”', () => {
    for (let i = 0; i < DONE_FROM_MAX + 5; i++) rememberDoneFrom(`c${i}`, 'week')
    expect(doneFromOf('c0')).toBe('today')
    expect(doneFromOf(`c${DONE_FROM_MAX + 4}`)).toBe('week')
    rememberDoneFrom('x', 'done')
    expect(doneFromOf('x')).toBe('today')
    localStorage.setItem('rd.caseDoneFrom', '{zepsute')
    expect(doneFromOf('c10')).toBe('today')
  })
})

describe('„Zaplanuj” na telefonie – arkusz od dołu (D994)', () => {
  it('dotknięcie „Zaplanuj” otwiera arkusz (okno telefonu), nie formularz w wierszu; „Anuluj” go zamyka', async () => {
    stub([task('a', 1)])
    await render(true)
    await click(q('case-plan-open', row('a'))!)
    const sheet = q('case-plan-sheet')!
    expect(sheet).not.toBeNull()
    expect(sheet.getAttribute('data-sheet')).toBe('sheet')
    expect(sheet.getAttribute('role')).toBe('dialog')
    expect(sheet.textContent).toContain('Zaplanuj: zadanie a')
    expect(sheet.contains(q('case-plan-form'))).toBe(true)
    expect(sheet.contains(q('case-plan-save'))).toBe(true)
    await click(q('case-plan-cancel')!)
    expect(q('case-plan-sheet')).toBeNull()
    expect(q('case-plan-form')).toBeNull()
  })
  it('dotknięcie w arkusz nie zaznacza wiersza', async () => {
    stub([task('a', 1)])
    await render(true)
    await click(q('case-plan-open', row('a'))!)
    await click(q('case-plan-length')!)
    expect(row('a').className).not.toContain('border-lamp')
  })
  it('dotknięcie szarego tła zamyka arkusz (jedyna droga dotykiem – arkusz telefonu nie ma uchwytu); Esc też', async () => {
    stub([task('a', 1)])
    await render(true)
    const open = async () => click(q('case-plan-open', row('a'))!)
    await open()
    const backdrop = q('case-plan-sheet')!.closest<HTMLElement>('[data-dialog-backdrop]')!
    await act(async () => void backdrop.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 })))
    expect(q('case-plan-sheet')).toBeNull()
    await open()
    await act(async () => void document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))
    expect(q('case-plan-sheet')).toBeNull()
  })
  it('komputer: formularz w wierszu jak dotąd, bez arkusza', async () => {
    stub([task('a', 1)])
    await render(false)
    await click(q('case-plan-open', row('a'))!)
    expect(q('case-plan-sheet')).toBeNull()
    expect(q('case-plan-form', row('a'))).not.toBeNull()
    expect(q('case-plan-form')!.closest('[role="dialog"]')).toBeNull()
  })
})
