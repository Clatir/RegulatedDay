// @vitest-environment jsdom
/**
 * The menu of a sprawa (D1123): „Termin ▸”, „Wykonać ▸” and „Priorytet ▸” with the ready dates, the same menu under „…” and under the right button,
 * and for several selected – one write, one „Cofnij”, the ones a change cannot take named in the line.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView, EditEntry, RawRecord, RdApi } from '@shared/api'
import { paths } from '@shared/data/paths'
import { rdFrom } from '@shared/model/rd'
import { newTask, requestFrom } from '@shared/model/requests'
import { CompactContext } from '@renderer/components/compact'
import { CasesPage } from '@renderer/features/cases/CasesPage'
import { installEscape } from '@renderer/lib/escape'
import { useData } from '@renderer/store/data'
import { useGroupLine } from '@renderer/store/groupLine'
import { closeToast, useUi } from '@renderer/store/ui'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
const data = useData.getState()
let root: Root | null = null
let host: HTMLElement | null = null
let offEscape: (() => void) | null = null
beforeEach(() => {
  offEscape = installEscape()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-02T09:00:00+01:00'))
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  offEscape?.()
  for (const t of useUi.getState().toasts) closeToast(t.id)
  useGroupLine.setState({ lines: {} })
  useData.setState(data, true)
  vi.useRealTimers()
})

/** A Wednesday: „Jutro” and „Koniec tygodnia” are days of this week. */
const TODAY = '2026-12-02'
const TOMORROW = '2026-12-03'
const WEEK_END = '2026-12-06'
const rel = (id: string) => paths.record('request', id)
/** Newest first on a list: `age` is how old it is. */
const task = (id: string, age: number, p: Partial<Parameters<typeof newTask>[3]> = {}) => newTask(id, Date.now() - age * 1000, TODAY, { title: `zadanie ${id}`, estimateMin: 30, ...p })!

/** The window over a folder of records; the edits are laid (applied) as the folder would, the days' files only collected. */
function stub(records: RawRecord[], days: Record<string, RawRecord | null> = {}) {
  const sent: EditEntry[][] = []
  const state = { records: [...records], days: { ...days } }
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
    dayFiles: async (dates) => Object.fromEntries(dates.filter((d) => d in state.days).map((d) => [d, state.days[d] ?? null])),
    caseDays: async (dates) => {
      const known = dates.filter((d) => d in state.days)
      return { files: Object.fromEntries(known.map((d) => [d, state.days[d] ?? null])), gone: Object.fromEntries(known.map((d) => [d, []])), begun: Object.fromEntries(known.map((d) => [d, []])) }
    },
    dayData: async (date) => ({ date, dayFile: state.days[date] ?? null, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false }),
    edit: async (entries) => (sent.push(entries), entries.forEach(apply), entries.map(() => ({ status: 'applied' as const }))),
    dataView: async () => view(),
    requestCounters: async () => ({ today: { count: 0, minutes: 0 }, week: { count: 0, minutes: 0 }, byPerson: {}, complete: true })
  }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = rd
  useData.setState({ view: view(), rd: rdFrom({}), requests: state.records.map((r) => requestFrom(r)!) })
  return { sent, record: (id: string) => state.records.find((r) => r.id === id)! }
}

const q = (id: string, el: ParentNode = document) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const row = (id: string) => document.querySelector<HTMLElement>(`[data-testid="case-row"][data-case="${id}"]`)!
const click = (el: Element, init: MouseEventInit = {}) => act(async () => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init })))
const rightClick = (el: Element) => act(async () => void el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 80 })))
const render = async (node: Parameters<Root['render']>[0] = createElement(CasesPage)) => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(node))
}
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
const items = () => [...q('context-menu')!.querySelectorAll<HTMLElement>(':scope > [role^="menuitem"], :scope > div > [role^="menuitem"]')]
/** The entries of an open menu: their test ids without the start of the opener („case-menu” / „cases-menu”). */
const entries = (testid: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${testid}"] [data-testid]`)].map((e) => e.getAttribute('data-testid')!.replace(/^cases?-menu-/, ''))
const submenu = (prefix: string) =>
  [...document.querySelectorAll<HTMLElement>(`[data-testid^="${prefix}-"]`)]
    .filter((e) => e.getAttribute('role')?.startsWith('menuitem'))
    .map((e) => [e.getAttribute('data-testid')!.slice(prefix.length + 1), e.getAttribute('aria-checked'), e.getAttribute('aria-disabled')])
const pick = async (...ids: string[]) => {
  for (const id of ids) await click(q(id)!)
  await settle()
}
const lineText = () => q('group-line-cases')?.textContent ?? ''
const undoLine = async () => {
  await click([...q('group-line-cases')!.querySelectorAll('button')].find((b) => b.textContent === 'Cofnij')!)
  await settle()
}
const select = async (...ids: string[]) => {
  await click(row(ids[0]!))
  for (const id of ids.slice(1)) await click(row(id), { ctrlKey: true })
}

describe('„Termin ▸”, „Wykonać ▸” i „Priorytet ▸” w menu sprawy (D1123)', () => {
  it('„…” i prawy przycisk otwierają to samo menu z tymi samymi pozycjami', async () => {
    stub([task('a', 1)])
    await render()
    await click(q('case-menu', row('a'))!)
    const dots = entries('case-menu-list-popup')
    expect(dots).toEqual(['done', 'list', 'priority', 'due', 'do', 'dates', 'category', 'estimate', 'plan', 'steps', 'repeat', 'history', 'remove'].flatMap((id) => (id === 'estimate' ? dots.filter((d) => d.startsWith('estimate')) : [id])))
    await click(q('case-menu', row('a'))!)
    await rightClick(row('a'))
    expect(q('context-menu')!.getAttribute('aria-label')).toBe('Sprawa')
    expect(entries('context-menu')).toEqual(dots)
  })

  it('„Termin ▸ Jutro” z „…” zapisuje termin; linia „Cofnij” przywraca; ✓ przy obecnym, drugi wybór niczego nie zapisuje', async () => {
    const s = stub([task('a', 1)])
    await render()
    await click(q('case-menu', row('a'))!)
    await click(q('case-menu-due')!)
    expect(submenu('case-menu-due')).toEqual([
      ['today', null, null],
      ['tomorrow', null, null],
      ['week', null, null],
      ['clear', null, 'true']
    ])
    await pick('case-menu-due-tomorrow')
    expect(s.record('a').dueDate).toBe(TOMORROW)
    expect(lineText()).toContain('Zmieniono „zadanie a”')
    await click(q('case-menu', row('a'))!)
    await click(q('case-menu-due')!)
    expect(submenu('case-menu-due')[1]).toEqual(['tomorrow', 'true', null])
    await pick('case-menu-due-tomorrow')
    expect(s.sent).toHaveLength(1)
    await undoLine()
    expect(s.record('a').dueDate ?? null).toBeNull()
  })

  it('„Zrobione” z menu zadania z powtarzaniem mówi o następnym (D465), jednym dymkiem z „Cofnij”', async () => {
    const s = stub([{ ...task('a', 1, { doDate: TODAY }), repeat: { rule: { kind: 'daily' }, anchor: TODAY } }])
    await render()
    await click(q('case-menu', row('a'))!)
    await pick('case-menu-done')
    const toast = useUi.getState().toasts.at(-1)!
    expect([toast.text, toast.action?.label]).toEqual(['Następne: „zadanie a” – wykonać jutro', 'Cofnij'])
    expect(q('group-line-cases')).toBeNull()
    await act(async () => void toast.action!.run())
    await settle()
    expect(s.record('a').state).toBe('queued')
  })

  it('„Wykonać ▸ Jutro” na sprawie z „Dziś” zdejmuje ją z „Dziś”; „Cofnij” przywraca listę i datę', async () => {
    const s = stub([task('a', 1, { list: 'today' })])
    await render()
    await rightClick(row('a'))
    await pick('cases-menu-do', 'cases-menu-do-tomorrow')
    expect([s.record('a').doDate, s.record('a').list]).toEqual([TOMORROW, 'week'])
    await undoLine()
    expect([s.record('a').doDate ?? null, s.record('a').list]).toEqual([null, 'today'])
  })

  it('kilka zaznaczonych: jeden zapis i jedno „Cofnij”; zrobiona pominięta i wymieniona w linii; ✓ / „—” liczą niezrobione', async () => {
    const s = stub([task('a', 1, { priority: 'p1' }), task('b', 2), task('c', 3, { list: 'done' } as never)])
    await render()
    await select('a', 'b', 'c')
    await rightClick(row('b'))
    await click(q('cases-menu-priority')!)
    expect(submenu('cases-menu-priority').map((e) => e.slice(0, 2))).toEqual([['none', 'mixed'], ['p1', 'mixed'], ['p2', null], ['p3', null], ['p4', null]])
    await pick('cases-menu-priority-p2')
    expect([s.record('a').priority, s.record('b').priority, s.record('c').priority ?? null]).toEqual(['p2', 'p2', null])
    expect(s.sent).toHaveLength(1)
    expect(lineText()).toContain('Zmieniono 2 sprawy · pominięto 1: zrobiona')
    await undoLine()
    expect([s.record('a').priority, s.record('b').priority ?? null]).toEqual(['p1', null])
  })

  it('kilka: daty – „Koniec tygodnia” dla wszystkich, potem wyłączone „bo mają”; „Wyczyść” czyści', async () => {
    const s = stub([task('a', 1), task('b', 2)])
    await render()
    await select('a', 'b')
    await rightClick(row('a'))
    await pick('cases-menu-do', 'cases-menu-do-week')
    expect([s.record('a').doDate, s.record('b').doDate]).toEqual([WEEK_END, WEEK_END])
    await rightClick(row('a'))
    await click(q('cases-menu-do')!)
    expect(submenu('cases-menu-do')[2]).toEqual(['week', 'true', 'true'])
    await pick('cases-menu-do-clear')
    expect([s.record('a').doDate, s.record('b').doDate]).toEqual([null, null])
    expect(s.sent).toHaveLength(2)
  })

  it('same zrobione: „Priorytet”, „Termin” i „Wykonać” wyłączone z powodem', async () => {
    stub([task('a', 1, { list: 'done' } as never), task('b', 2, { list: 'done' } as never)])
    await render()
    await select('a', 'b')
    await rightClick(row('a'))
    for (const id of ['priority', 'due', 'do']) expect(q(`cases-menu-${id}`)!.getAttribute('aria-disabled'), id).toBe('true')
    expect(q('context-menu')!.textContent).toContain('najpierw „Przywróć”')
  })

  it('niezapisane powtarzanie: „Wykonać”, które przenosi sprawę na inną listę, najpierw pyta', async () => {
    const s = stub([task('a', 1, { list: 'today' })])
    await render()
    await click(q('case-menu', row('a'))!)
    await pick('case-menu-repeat')
    const rule = q('series-rule', row('a')) as HTMLSelectElement
    await act(async () => {
      rule.value = 'workdays'
      rule.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await rightClick(row('a'))
    await pick('cases-menu-do', 'cases-menu-do-tomorrow')
    expect(q('rule-unsaved')).not.toBeNull()
    expect(s.sent).toEqual([])
    await pick('rule-unsaved-discard')
    expect(s.record('a').doDate).toBe(TOMORROW)
  })

  it('jedna sprawa pod prawym: „Zaplanuj…” otwiera formularz wiersza, „Usuń” usuwa z dymkiem', async () => {
    const s = stub([task('a', 1)])
    await render()
    await rightClick(row('a'))
    await pick('cases-menu-plan')
    expect(q('case-plan-form', row('a'))).not.toBeNull()
    expect(q('plan-group')).toBeNull()
    await rightClick(row('a'))
    await pick('cases-menu-remove')
    expect(useUi.getState().toasts.map((t) => t.text)).toContain('Zadanie usunięte')
    expect(s.record('a')).toBeUndefined()
  })

  it('telefon (przytrzymanie): po zmianie jednej sprawy dymek z „Cofnij”, nie linia na górze strony', async () => {
    const s = stub([task('a', 1)])
    await render(createElement(CompactContext.Provider, { value: true }, createElement(CasesPage)))
    await rightClick(row('a'))
    await pick('cases-menu-due', 'cases-menu-due-today')
    expect(s.record('a').dueDate).toBe(TODAY)
    expect(q('group-line-cases')).toBeNull()
    const toast = useUi.getState().toasts.at(-1)!
    expect([toast.text, toast.action?.label]).toEqual(['Zmieniono „zadanie a”', 'Cofnij'])
    await act(async () => void toast.action!.run())
    await settle()
    expect(s.record('a').dueDate ?? null).toBeNull()
  })
})
