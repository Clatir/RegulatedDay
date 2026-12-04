// @vitest-environment jsdom
/**
 * „Wszystkie zrobione (N)” at the questions „Zadanie zrobione?” of the ritual (D912; T5111–T5113): from 2 questions without an answer,
 * „Tak” for every one left – the step of a single „Tak” (`listedRaw` to „Zrobione”), all in one edit, on the phone with the memory of
 * the lists (D886); then „N zadania zrobione · Cofnij” (a message of the window's stack – Ctrl+Z too), whose „Cofnij” takes the answers back.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { CasesRitual } from '@shared/engine/cases'
import type { DataView, EditEntry, RawRecord, RdApi } from '@shared/api'
import { paths } from '@shared/data/paths'
import { rdFrom } from '@shared/model/rd'
import { newTask, requestFrom } from '@shared/model/requests'
import { logicalDayOf } from '@shared/time/day'
import { CompactContext } from '@renderer/components/compact'
import { CasesRitualPart } from '@renderer/features/cases/CasesRitual'
import { useUndoStack } from '@renderer/lib/undoStack'
import { useData } from '@renderer/store/data'
import { undoLast, undoSettled } from '@renderer/store/undo'
import { closeToast, useUi } from '@renderer/store/ui'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
const data = useData.getState()
let root: Root | null = null
let host: HTMLElement | null = null
beforeEach(() => localStorage.clear())
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  for (const t of useUi.getState().toasts) closeToast(t.id)
  useUndoStack.setState({ done: [], undone: [] })
  useData.setState(data, true)
})

const TODAY = logicalDayOf(Date.now())
const rel = (id: string) => paths.record('request', id)
/** A task planned today in its block `b-<id>` – its block ended without an answer, so the ritual asks about it. */
const task = (id: string, list: string) => ({ ...newTask(id, Date.now() - 1000, TODAY, { title: `zadanie ${id}`, estimateMin: 30, list } as never)!, day: TODAY, block: `b-${id}` })

/** The window over a folder of records (the edits laid as the folder lays them) and the ritual's questions of the tasks not answered. */
function stub(records: RawRecord[], asked: string[]) {
  const sent: EditEntry[][] = []
  const state = { records: [...records] }
  const view = (): DataView => ({ status: 'open', today: TODAY, rd: null, templates: [], lectures: [], requests: state.records, routines: [], series: [], seriesDays: {}, computers: [] }) as unknown as DataView
  const apply = (e: EditEntry) => {
    const id = e.rel.slice('requests/'.length, -'.json'.length)
    const was = state.records.find((r) => r.id === id)
    state.records = state.records.filter((r) => r.id !== id)
    if (e.remove) return
    const next: RawRecord = { ...(e.create ? { id } : (was ?? { id })) }
    for (const ed of e.edits) next[ed.path[0]!] = ed.value
    state.records.push(next)
  }
  const publish = () => useData.setState({ view: view(), requests: state.records.map((r) => requestFrom(r)!) })
  const listOf = (id: string) => state.records.find((r) => r.id === id)?.list
  // „Wraca na listę” takes the task out of its block: no longer asked.
  const planned = (id: string) => state.records.find((r) => r.id === id)?.block != null
  const rd: Partial<RdApi> = {
    edit: async (entries) => (sent.push(entries), entries.forEach(apply), publish(), entries.map(() => ({ status: 'applied' as const }))),
    dataView: async () => view(),
    // A question stands while its task is not answered (not in „Zrobione”).
    casesRitual: async (): Promise<CasesRitual> => ({ back: [], someday: null, questions: asked.filter((id) => listOf(id) !== 'done' && planned(id)).map((id) => ({ id: `task:${TODAY}:b-${id}`, task: id, block: `b-${id}`, title: `zadanie ${id}`, endedAt: Date.now() })) })
  }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = rd
  useData.setState({ view: view(), rd: rdFrom({}), requests: state.records.map((r) => requestFrom(r)!) })
  /** A record changed in the folder (another computer) – the window sees it, the ritual's questions are not read again yet. */
  const elsewhere = (id: string, list: string) => {
    state.records = state.records.map((r) => (r.id === id ? { ...r, list, state: list === 'done' ? 'done' : r.state } : r))
    publish()
  }
  return { sent, listOf, elsewhere }
}

const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
const click = async (el: HTMLElement) => {
  await act(async () => void el.click())
  await settle()
}
async function render(compact = false) {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(CompactContext.Provider, { value: compact }, createElement(CasesRitualPart, { date: TODAY }))))
  await settle()
}
/** The ritual reads its part again (the data changed – `stamp`). */
const reread = async () => {
  await act(async () => useData.setState({ stamp: useData.getState().stamp + 1 }))
  await settle()
}

describe('„Wszystkie zrobione (N)” (D912)', () => {
  it('od 2 pytań bez odpowiedzi; przy jednym – nie ma', async () => {
    stub([task('a', 'today')], ['a'])
    await render()
    expect(q('ritual-task-question')).not.toBeNull()
    expect(q('ritual-tasks-all-done')).toBeNull()
  })

  it('„Tak” dla wszystkich pozostałych w jednym zapisie; dymek „3 zadania zrobione · Cofnij”; „Cofnij” przywraca listy', async () => {
    const s = stub([task('a', 'today'), task('b', 'week'), task('c', 'today')], ['a', 'b', 'c'])
    await render()
    expect(q('ritual-tasks-all-done')!.textContent).toBe('Wszystkie zrobione (3)')
    await click(q('ritual-tasks-all-done')!)
    expect(s.sent).toHaveLength(1)
    expect(s.sent[0]!.map((e) => e.rel).sort()).toEqual([rel('a'), rel('b'), rel('c')])
    expect(['a', 'b', 'c'].map(s.listOf)).toEqual(['done', 'done', 'done'])
    const t = useUi.getState().toasts.at(-1)!
    expect(t).toMatchObject({ text: '3 zadania zrobione', kind: 'info', action: { label: 'Cofnij' } })
    await reread()
    expect(q('ritual-task-question')).toBeNull()
    // „Cofnij”: the answers taken back – each task on its list again, the questions back.
    await act(async () => void t.action!.run())
    await settle()
    expect(['a', 'b', 'c'].map(s.listOf)).toEqual(['today', 'week', 'today'])
    await reread()
    expect(document.querySelectorAll('[data-testid="ritual-task-question"]')).toHaveLength(3)
  })

  it('wyjątek najpierw („Wraca na listę”), „Wszystkie zrobione” bierze resztę; liczba i odmiana – „2 zadania zrobione”', async () => {
    const s = stub([task('a', 'today'), task('b', 'today'), task('c', 'today')], ['a', 'b', 'c'])
    await render()
    await click(document.querySelector<HTMLElement>('[data-task="b"] [data-testid="ritual-task-back"]')!)
    await reread()
    expect(q('ritual-tasks-all-done')!.textContent).toBe('Wszystkie zrobione (2)')
    s.sent.length = 0
    await click(q('ritual-tasks-all-done')!)
    expect(s.sent).toHaveLength(1)
    expect(s.sent[0]!.map((e) => e.rel).sort()).toEqual([rel('a'), rel('c')])
    expect(s.listOf('b')).not.toBe('done')
    expect(useUi.getState().toasts.at(-1)!.text).toBe('2 zadania zrobione')
  })

  it('pominięte mówią powód jak linia zmian grupowych (D72): „2 zadania zrobione · pominięto 1: zrobiona”; wszystkie pominięte – bez „Cofnij”', async () => {
    const s = stub([task('a', 'today'), task('b', 'today'), task('c', 'today')], ['a', 'b', 'c'])
    await render()
    // „a” ticked off on another computer while the question still stands.
    s.elsewhere('a', 'done')
    await click(q('ritual-tasks-all-done')!)
    expect(useUi.getState().toasts.at(-1)).toMatchObject({ text: '2 zadania zrobione · pominięto 1: zrobiona', action: { label: 'Cofnij' } })
    for (const t of useUi.getState().toasts) closeToast(t.id)
    // Every one done meanwhile: nothing changed – the reason, no „Cofnij”.
    const t = stub([task('d', 'today'), task('e', 'today')], ['d', 'e'])
    act(() => root?.unmount())
    await render()
    t.elsewhere('d', 'done')
    t.elsewhere('e', 'done')
    await click(q('ritual-tasks-all-done')!)
    const last = useUi.getState().toasts.at(-1)!
    expect(last.text).toBe('0 zadań zrobionych · pominięto 2: zrobiona')
    expect(last.action).toBeUndefined()
  })

  it('odmowa zapisu – dymek błędu, bez „N zadania zrobione”', async () => {
    stub([task('a', 'today'), task('b', 'today')], ['a', 'b'])
    ;(window as unknown as { rd: Partial<RdApi> }).rd!.edit = async () => Promise.reject(new Error('folder niedostępny'))
    await render()
    await click(q('ritual-tasks-all-done')!)
    const texts = useUi.getState().toasts.map((t) => [t.kind, t.text])
    expect(texts).toContainEqual(['error', 'Nie zapisano: folder niedostępny'])
    expect(texts.some(([, x]) => /zrobion/.test(x!))).toBe(false)
    expect((q('ritual-tasks-all-done') as HTMLButtonElement).disabled).toBe(false)
  })

  it('„Cofnij” jest na stosie okna: Ctrl+Z (undoLast) cofa odpowiedzi także po zniknięciu dymku', async () => {
    const s = stub([task('a', 'today'), task('b', 'week')], ['a', 'b'])
    await render()
    await click(q('ritual-tasks-all-done')!)
    for (const t of useUi.getState().toasts) closeToast(t.id)
    expect(useUndoStack.getState().done.at(-1)!.text).toBe('2 zadania zrobione')
    await act(async () => void undoLast())
    await act(async () => undoSettled())
    await settle()
    expect(['a', 'b'].map(s.listOf)).toEqual(['today', 'week'])
  })

  it('telefon: pamięta listy wszystkich (D886) – odznaczenie w „Zrobione” wraca na właściwą', async () => {
    stub([task('a', 'today'), task('b', 'week')], ['a', 'b'])
    await render(true)
    await click(q('ritual-tasks-all-done')!)
    expect(JSON.parse(localStorage.getItem('rd.caseDoneFrom')!)).toMatchObject({ a: { list: 'today' }, b: { list: 'week' } })
  })
})
