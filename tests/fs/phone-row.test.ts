/**
 * What the phone's bar says after an answer (D1126), on a real data folder: „Jak poszło?”, „Przerwa?”, „Zadanie zrobione?”, „Koniec pracy?”, a gap, a block
 * waiting for „Zacznij” – each answer leaves one line with „Cofnij” for 10 s (`BarLine.said`) and „Cofnij” takes the answer back, so the question asks again;
 * a computer's bar has none of these lines. And which question stands first when more of them ask at once (T6450): a routine not ticked off never hides the
 * check-in, „Jak poszło?” or the day's line.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { ownFelts } from '@shared/engine/felt'
import { placeLogical } from '@shared/time/day'
import { CLICK_UNDO_MS, type BarLine, type BarPending, type WidgetView } from '@shared/widget'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs } from '../../src/main/data/fsio'
import { WidgetEngine } from '../../src/main/widget'

/** The renderer's own rule (`phoneLine.ts`, pure) – loaded by name: the renderer is not in this project's files. */
interface PhoneLine {
  phoneMain: (v: WidgetView, pending: BarPending | null) => { id?: string; label?: string } | null
  phoneQuestions: (v: WidgetView) => BarLine[]
  phoneRow: (v: WidgetView, pending: BarPending | null) => { kind: 'question' | 'result'; lines: BarLine[] } | null
}
const PHONE_LINE: string = '@renderer/widget/phoneLine'
let phone: PhoneLine
beforeAll(async () => {
  phone = (await import(/* @vite-ignore */ PHONE_LINE)) as PhoneLine
})

const DAY = '2026-10-21'
let root: string
let dataDir: string

const put = (rel: string, value: unknown): void => {
  const at = join(dataDir, rel)
  mkdirSync(join(at, '..'), { recursive: true })
  writeFileSync(at, JSON.stringify(value))
}
const read = <T,>(rel: string): T => JSON.parse(readFileSync(join(dataDir, rel), 'utf8')) as T
const flex = (id: string, startMin: number, durationMin = 60, more: Record<string, unknown> = {}) => ({ id, categoryId: 'inne', startMin, durationMin, fixed: false, origin: 'user', ...more })
const seedDay = (blocks: unknown[]) => put(paths.day(DAY), { schema: 1, date: DAY, sessions: { londyn: 'no', ny: 'no' }, blocks })

beforeEach(() => {
  busy.edit = false
  root = mkdtempSync(join(tmpdir(), 'rd-phone-row-'))
  dataDir = join(root, 'data')
  seedDay([flex('a', 10 * 60), flex('b', 14 * 60)])
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

/** The folder refuses a write (held by OneDrive): „Cofnij” of a record's edit cannot be written now. */
const busy = { edit: false }

async function make(onPhone = true, from = 10 * 60) {
  const clock = { wall: placeLogical(DAY, from), mono: 1_000_000 }
  const folder = await DataFolder.open({ fs: nodeFs, dataDir, stateDir: join(root, 'state'), computer: 'pca', computerName: 'PC A', appVersion: '1.77.0', clock: { wall: () => clock.wall, mono: () => clock.mono }, holidays: marketDay, oneDriveRunning: () => true, ritualFrom: DAY })
  const sent: WidgetView[] = []
  const w: WidgetEngine = new WidgetEngine({
    folder: () => folder,
    timer: async (c) => {
      const r = await folder.timerClick(c as never)
      // As the phone's host: the write tells the bar of the change at once – before the click has its line.
      await w.refresh()
      return { ok: r.ok, why: r.ok ? null : r.why, confirm: r.confirm, ...(r.wrote ? { wrote: r.wrote } : {}) }
    },
    edit: (entries) => (busy.edit ? Promise.reject(new Error('folder zajęty')) : folder.edit(entries)),
    felt: (c) => folder.barFelt(c),
    answer: async (id, answer, value) => {
      const r = await folder.answer(id, answer, value)
      return { ok: r.ok, why: r.ok ? null : r.why, confirm: r.confirm, ...(r.wrote ? { wrote: r.wrote } : {}) }
    },
    seen: (ids, how) => folder.markSeen(ids, how),
    clickedApp: () => undefined,
    modePrefs: () => ({ sessionMode: true, classMode: true }),
    notices: () => ({ start5: false, hardEnd: false, reserve: false, reminders: false }),
    notify: () => false,
    showMain: () => undefined,
    emit: (v) => void sent.push(v),
    log: () => undefined,
    now: () => clock.wall,
    mono: () => clock.mono,
    closeDayFelt: async (day, feel, opts) => {
      const r = await folder.closeDay(day, 'ritual', opts)
      return r.ok ? { ok: true, why: null, written: r.written } : { ok: false, why: r.why, written: [] }
    },
    ...(onPhone ? { phone: true } : {})
  })
  const later = (ms: number) => {
    clock.wall += ms
    clock.mono += ms
    return w.refresh()
  }
  await w.refresh()
  return { folder, w, sent, later, to: (min: number) => later(placeLogical(DAY, min) - clock.wall) }
}
type Made = Awaited<ReturnType<typeof make>>

const line = (v: WidgetView, prefix: string) => v.lines.find((l) => l.id.startsWith(prefix)) ?? null
/** What the row under the folded bar shows (`phoneRow`) – its first line. */
const shown = (v: WidgetView): { kind: 'question' | 'result'; line: BarLine } | null => {
  const row = phone.phoneRow(v, v.pending)
  return row && { kind: row.kind, line: row.lines[0]! }
}
const under = (t: Made) => {
  const row = shown(t.w.current())
  return row && { kind: row.kind, id: row.line.id, text: row.line.text, actions: row.line.actions.map((a) => a.label) }
}
/** A tap of a button of the row on view, a second after the one before (a quicker one is the same tap). */
async function tap(t: Made, label: string) {
  await t.later(1_000)
  const l = shown(t.w.current())!.line
  await t.w.act('line', `${l.id}|${l.actions.find((a) => a.label === label)!.id}`, 'bar')
}
const events = async (t: Made) => (await t.folder.readDay(DAY)).events
const gone = async (t: Made) => {
  await t.later(CLICK_UNDO_MS + 100)
  return under(t)
}

describe('wiersz pod zwiniętą linią po odpowiedzi (D1126)', () => {
  /** „a” 10:00–11:00, ended by „Skończyłem” on time: no gap before „b”. */
  async function rated(phone = true) {
    const t = await make(phone)
    await t.w.act('start', undefined, 'bar')
    await t.to(11 * 60)
    await t.w.act('finished', undefined, 'bar')
    return t
  }

  it('„Skończyłem” → „Skończono: … · Cofnij”, po 10 s „Jak poszło?”; ocena → „…: ciężej · Cofnij”, po 10 s wiersza nie ma', async () => {
    const t = await rated()
    expect(under(t)).toMatchObject({ kind: 'result', text: 'Skończono: Inne obowiązki', actions: ['Cofnij'] })
    expect(await gone(t)).toMatchObject({ kind: 'question', id: `felt:${DAY}:a`, actions: ['lżej', 'jak zwykle', 'ciężej', '×'] })
    await tap(t, 'ciężej')
    expect(under(t)).toMatchObject({ kind: 'result', text: 'Inne obowiązki: ciężej', actions: ['Cofnij'] })
    expect(await gone(t)).toBeNull()
    expect(ownFelts(await events(t)).get('a')?.feel).toBe('heavier')
  })

  it('„Cofnij” oceny: oceny nie ma, pytanie stoi znowu; „×” → „Bez oceny … · Oceń jednak”', async () => {
    const t = await rated()
    await t.later(CLICK_UNDO_MS + 100)
    await tap(t, 'lżej')
    await tap(t, 'Cofnij')
    expect(ownFelts(await events(t)).get('a')).toBeUndefined()
    expect(under(t)).toMatchObject({ kind: 'question', id: `felt:${DAY}:a` })
    await tap(t, '×')
    expect(under(t)).toMatchObject({ kind: 'result', id: `feltSkip:${DAY}:a`, actions: ['Oceń jednak'] })
    await tap(t, 'Oceń jednak')
    expect(under(t)).toMatchObject({ kind: 'question', id: `felt:${DAY}:a` })
  })

  it('między zapisem kliknięcia a jego linią nic nie miga: następne pytanie nie staje ani na chwilę przed „… · Cofnij”', async () => {
    seedDay([flex('p', 10 * 60, 60), flex('b', 11 * 60), flex('c', 14 * 60)])
    const t = await make()
    await t.w.act('start', undefined, 'bar')
    await t.to(11 * 60)
    t.sent.length = 0
    await t.w.act('finished', undefined, 'bar')
    expect(t.sent.map((v) => shown(v)?.line.text)).toEqual(['Skończono: Inne obowiązki'])
    await t.later(CLICK_UNDO_MS + 100)
    t.sent.length = 0
    await tap(t, 'jak zwykle')
    expect(t.sent.map((v) => shown(v)?.kind)).toEqual(['question', 'result'])
  })

  it('komputer: po ocenie nadal „Zmień”, żadna linia nie mówi, kiedy było kliknięcie', async () => {
    const t = await rated(false)
    await t.later(CLICK_UNDO_MS + 100)
    await t.w.act('line', `felt:${DAY}:a|heavier`, 'bar')
    expect(line(t.w.current(), 'feltSaid:')!.actions).toEqual([{ id: 'change', label: 'Zmień' }])
    expect(t.w.current().lines.every((l) => l.said == null)).toBe(true)
  })

  /** Work in front for 95 min: „Przerwa?” asks. */
  async function longWork(phone = true) {
    seedDay([flex('a', 10 * 60, 180, { categoryId: 'praca' })])
    const t = await make(phone)
    await t.w.act('start', undefined, 'bar')
    await t.to(11 * 60 + 35)
    return t
  }

  it('„Przerwa?”: „Kontynuuję” → „Przerwa? Kontynuuję · Cofnij”; „Cofnij” pyta znowu', async () => {
    const t = await longWork()
    expect(under(t)).toMatchObject({ kind: 'question', actions: ['Przerwa', 'Kontynuuję'] })
    const asked = under(t)!.id
    await tap(t, 'Kontynuuję')
    expect(under(t)).toMatchObject({ kind: 'result', actions: ['Cofnij'] })
    expect(under(t)!.text).toMatch(/\? Kontynuuję$/)
    expect(line(t.w.current(), 'break:')).toBeNull()
    await tap(t, 'Cofnij')
    expect(under(t)).toMatchObject({ kind: 'question', id: asked })
    await tap(t, 'Kontynuuję')
    expect(await gone(t)).toBeNull()
  })

  it('„Przerwa?”: „Przerwa” → „Zaczęto: Przerwa · Cofnij”; „Cofnij” zdejmuje przerwę, praca biegnie dalej i pytanie wraca', async () => {
    const t = await longWork()
    await tap(t, 'Przerwa')
    expect(under(t)).toMatchObject({ kind: 'result', text: 'Zaczęto: Przerwa', actions: ['Cofnij'] })
    expect((await t.folder.timer(DAY)).fg?.info.isRegen).toBe(true)
    await tap(t, 'Cofnij')
    expect((await t.folder.timer(DAY)).fg?.info.id).toBe('a')
    expect(under(t)?.id).toMatch(/^break:/)
  })

  it('komputer: po „Kontynuuję” i „Przerwa” żadnej nowej linii', async () => {
    const t = await longWork(false)
    await t.w.act('line', `${line(t.w.current(), 'break:')!.id}|continue`, 'bar')
    expect(t.w.current().lines.filter((l) => /^(break|clickUndo):/.test(l.id))).toEqual([])
  })

  it('„Koniec pracy?”: „Tak” → „Koniec pracy · Cofnij”; „Cofnij” – praca trwa, pytanie wraca', async () => {
    seedDay([flex('a', 10 * 60)])
    const t = await make()
    await t.w.act('start', undefined, 'bar')
    await t.to(11 * 60)
    await t.folder.timerClick({ a: 'finish', block: 'a' })
    await t.to(18 * 60)
    const l = line(t.w.current(), 'workEnd:') ?? t.w.current().lines.find((x) => x.asks?.startsWith('workEnd:'))!
    const id = l.asks ?? l.id
    await t.later(1_000)
    await t.w.act('line', `${id}|yes`, 'bar')
    expect((await t.folder.dayState(DAY)).facts.workEnds).toHaveLength(1)
    expect(under(t)).toMatchObject({ kind: 'result', text: 'Koniec pracy', actions: ['Cofnij'] })
    await tap(t, 'Cofnij')
    expect((await t.folder.dayState(DAY)).facts.workEnds).toEqual([])
    expect(t.w.current().lines.some((x) => x.id === id || x.asks === id)).toBe(true)
  })

  const TASK = paths.record('request', 't1')
  /** A block of a task ended by itself (its planned end passed on another device): „Zadanie zrobione?” waits. */
  async function taskAsked() {
    put(TASK, { schema: 1, id: 't1', kind: 'task', title: 'Raport', categoryId: 'inne', createdAt: 1, state: 'planned', list: 'today', listDay: DAY, listSetDay: DAY, day: DAY, block: 'a' })
    seedDay([flex('a', 10 * 60, 60, { task: 't1' }), flex('b', 14 * 60)])
    const t = await make()
    await t.w.act('start', undefined, 'bar')
    await t.to(11 * 60)
    await t.folder.timerClick({ a: 'finish', block: 'a' })
    await t.later(1_000)
    // „Jak poszło?” of the block stands 10 min, the task's question 3 h – it asks after (T6450).
    expect(under(t)).toMatchObject({ kind: 'question', id: `felt:${DAY}:a` })
    await tap(t, '×')
    await t.later(CLICK_UNDO_MS + 100)
    return t
  }

  it.each([
    ['Tak', 'done', '„Raport” – zadanie zrobione'],
    ['Wraca na listę', 'queued', '„Raport” – zadanie wraca na listę']
  ] as const)('„Zadanie zrobione?”: „%s” → wynik z „Cofnij”; „Cofnij” oddaje zadanie i pytanie', async (label, state, text) => {
    const t = await taskAsked()
    const before = read<Record<string, unknown>>(TASK)
    expect(under(t)).toMatchObject({ kind: 'question', id: `task:${DAY}:a` })
    await tap(t, label)
    expect(read<{ state: string }>(TASK).state).toBe(state)
    expect(under(t)).toMatchObject({ kind: 'result', text, actions: ['Cofnij'] })
    await tap(t, 'Cofnij')
    expect(read<Record<string, unknown>>(TASK)).toMatchObject(before)
    expect(under(t)).toMatchObject({ kind: 'question', id: `task:${DAY}:a` })
  })

  it('„Cofnij” odpowiedzi o zadaniu, którego nie da się teraz zapisać: wiersz stoi dalej, a drugie „Cofnij” oddaje zadanie (T6482)', async () => {
    const t = await taskAsked()
    await tap(t, 'Tak')
    busy.edit = true
    await tap(t, 'Cofnij')
    expect(t.w.current().note?.text).toBe('Nie cofnięto – spróbuj jeszcze raz albo zmień odpowiedź w „Sprawach”.')
    expect(under(t)).toMatchObject({ kind: 'result', text: '„Raport” – zadanie zrobione', actions: ['Cofnij'] })
    expect(read<{ state: string }>(TASK).state).toBe('done')
    busy.edit = false
    await tap(t, 'Cofnij')
    expect(read<{ state: string }>(TASK).state).toBe('planned')
    expect(under(t)).toMatchObject({ kind: 'question', id: `task:${DAY}:a` })
  })

  /** „a” done 20 min early, „b” begun: a gap before „c”. */
  async function gap() {
    seedDay([flex('a', 10 * 60), flex('b', 11 * 60, 40, { fixed: false }), flex('c', 12 * 60, 60)])
    const t = await make()
    await t.w.act('start', undefined, 'bar')
    await t.to(10 * 60 + 40)
    await t.w.act('next', undefined, 'bar')
    return t
  }

  it('luka: „Zostaw” → „Luka … Zostaw · Cofnij” i pytanie po „Cofnij”; „Przesuń resztę wcześniej” – 10 s w wierszu, w rozwiniętym pasku do minuty', async () => {
    const t = await gap()
    expect(under(t)).toMatchObject({ kind: 'result' })
    expect(await gone(t)).toMatchObject({ kind: 'question', actions: ['Przesuń resztę wcześniej', 'Zostaw'] })
    await tap(t, 'Zostaw')
    expect(under(t)).toMatchObject({ kind: 'result', actions: ['Cofnij'] })
    expect(under(t)!.text).toMatch(/^Luka .*: Zostaw$/)
    await tap(t, 'Cofnij')
    expect(under(t)).toMatchObject({ kind: 'question', actions: ['Przesuń resztę wcześniej', 'Zostaw'] })
    await tap(t, 'Przesuń resztę wcześniej')
    expect(under(t)).toMatchObject({ kind: 'result', id: 'moved:push', text: 'Przesunięto 1 blok', actions: ['Cofnij'] })
    await t.later(CLICK_UNDO_MS + 100)
    expect(under(t)?.id).not.toBe('moved:push')
    expect(line(t.w.current(), 'moved:push')).not.toBeNull()
  })

  /** A fixed block of 9:00 that waits for „Zacznij”. */
  async function waiting() {
    seedDay([flex('ses', 9 * 60 + 50, 60, { categoryId: 'sesja', fixed: true })])
    return make()
  }

  it('blok czekający na „Zacznij”: „Zacznij” → „Zaczęto: …”, „Odwołaj” → „Odwołano: …”, „Cofnij” cofa oba', async () => {
    const t = await waiting()
    expect(under(t)).toMatchObject({ kind: 'question', id: 'wait:ses' })
    const [start, cancel] = [line(t.w.current(), 'wait:')!.actions.find((a) => a.id === 'start')!.label, line(t.w.current(), 'wait:')!.actions.find((a) => a.id === 'cancel')!.label]
    await tap(t, cancel)
    expect(under(t)).toMatchObject({ kind: 'result', actions: ['Cofnij'] })
    expect(under(t)!.text).toMatch(/^Odwołano: /)
    await tap(t, 'Cofnij')
    expect(under(t)).toMatchObject({ kind: 'question', id: 'wait:ses' })
    await tap(t, start)
    if (t.w.current().pending) {
      await t.later(2_000)
      await t.w.act('confirm', undefined, 'bar')
    }
    expect((await t.folder.timer(DAY)).fg?.info.id).toBe('ses')
    expect(under(t)!.text).toMatch(/^Zaczęto: /)
    await tap(t, 'Cofnij')
    expect((await t.folder.timer(DAY)).fg).toBeNull()
    expect(under(t)).toMatchObject({ kind: 'question', id: 'wait:ses' })
  })

  it('blok przerwany zamknięciem aplikacji: „Skończył się o …” z godziną → wynik ją nazywa; „Cofnij” przywraca koniec przy zamknięciu i pytanie', async () => {
    const first = await make()
    await first.w.act('start', undefined, 'bar')
    await first.to(10 * 60 + 20)
    await first.folder.close('quit')
    const t = await make(true, 10 * 60 + 25)
    for (let i = 0; i < 6; i++) {
      await t.later(60_000)
      await t.folder.check()
    }
    await t.w.refresh()
    expect(under(t)).toMatchObject({ kind: 'question', actions: ['Skończył się przy wyłączeniu', 'Trwał do teraz', 'Skończył się o …'] })
    const id = under(t)!.id
    const end = async () => {
      const f = (await t.folder.dayState(DAY)).facts.blocks.get('a')!
      return { ran: f.endedAt! - f.startedAt!, rule: f.endRule }
    }
    await t.later(1_000)
    await t.w.act('line', `${id}|endedAt|${placeLogical(DAY, 10 * 60 + 25)}`, 'bar')
    expect(await end()).toEqual({ ran: 25, rule: null })
    expect(under(t)).toMatchObject({ kind: 'result', text: 'Inne obowiązki – przerwany zamknięciem aplikacji o 10:20: Skończył się o 10:25', actions: ['Cofnij'] })
    await tap(t, 'Cofnij')
    expect(await end()).toEqual({ ran: 20, rule: 'shutdown' })
    expect(under(t)).toMatchObject({ kind: 'question', id })
  })

  it('rutyna: „✓ Wszystkie” → „Zapisano … · Cofnij” 10 s w wierszu, dłużej tylko w rozwiniętym pasku', async () => {
    put(paths.record('routine', 'r1'), { schema: 1, id: 'r1', name: 'Poranek', normal: [{ id: 's1', name: 'woda', min: 5 }, { id: 's2', name: 'spacer', min: 15 }], worse: [] })
    seedDay([flex('p', 10 * 60, 20, { categoryId: 'rutyny', routine: 'r1' }), flex('b', 14 * 60)])
    const t = await make()
    await t.w.act('start', undefined, 'bar')
    await t.to(10 * 60 + 15)
    await t.w.act('finished', undefined, 'bar')
    expect(await gone(t)).toMatchObject({ kind: 'question', id: `felt:${DAY}:p` })
    await tap(t, '×')
    expect(await gone(t)).toMatchObject({ kind: 'question', id: `routine:${DAY}:p`, actions: ['✓ Wszystkie', 'Kroki ▸'] })
    await tap(t, '✓ Wszystkie')
    const said = under(t)!
    expect(said).toMatchObject({ kind: 'result' })
    expect(said.actions).toContain('Cofnij')
    await t.later(CLICK_UNDO_MS + 100)
    expect(under(t)?.id).not.toBe(said.id)
    expect(line(t.w.current(), said.id)).not.toBeNull()
  })

  /** The routine „Poranek” of two steps, nobody ticks it off. */
  const routine = (startMin: number, durationMin: number) => {
    put(paths.record('routine', 'r1'), { schema: 1, id: 'r1', name: 'Poranek', normal: [{ id: 's1', name: 'woda', min: 5 }, { id: 's2', name: 'spacer', min: 15 }], worse: [] })
    return flex('p', startMin, durationMin, { categoryId: 'rutyny', routine: 'r1' })
  }
  const kinds = (t: Made) => phone.phoneQuestions(t.w.current()).map((l) => (l.id.endsWith(':checkin') ? 'checkin' : l.id.slice(0, l.id.indexOf(':'))))
  const main = (t: Made) => phone.phoneMain(t.w.current(), t.w.current().pending)?.id

  it('poranna rutyna nieodhaczona nie zabiera „Jak się czujesz? · jak zwykle” ze zwiniętej linii (D1069); po odpowiedzi 10 s wynik, potem rutyna', async () => {
    seedDay([routine(6 * 60, 45), flex('b', 14 * 60)])
    const t = await make(true, 6 * 60)
    for (const at of [6 * 60 + 31, 6 * 60 + 50, 9 * 60]) {
      await t.to(at)
      expect(line(t.w.current(), 'routine:'), String(at)).not.toBeNull()
      expect([main(t), under(t)], String(at)).toEqual(['checkin:usual', null])
    }
    await t.w.act('line', `remind:${DAY}:checkin|usual`, 'bar')
    expect(under(t)).toMatchObject({ kind: 'result', text: 'Check-in: jak zwykle', actions: ['Cofnij'] })
    expect(await gone(t)).toMatchObject({ kind: 'question', id: `routine:${DAY}:p` })
  })

  it('nieodhaczona rutyna czeka za luką i za „Jak poszło?”, które stoi tylko 10 min', async () => {
    seedDay([routine(10 * 60, 20), flex('a', 10 * 60 + 20, 60), flex('b', 11 * 60 + 20, 60)])
    const t = await make()
    await t.w.act('start', undefined, 'bar')
    await t.to(10 * 60 + 20)
    await t.w.act('finished', undefined, 'bar')
    await t.to(10 * 60 + 21)
    await t.w.act('start', undefined, 'bar')
    // The routine's own „Jak poszło?” goes with its 10 min; its ticks wait under „a” in front.
    await t.to(10 * 60 + 40)
    expect(under(t)).toMatchObject({ kind: 'question', id: `routine:${DAY}:p` })
    await t.to(11 * 60)
    await t.w.act('finished', undefined, 'bar')
    expect(await gone(t)).toMatchObject({ kind: 'question', actions: ['Przesuń resztę wcześniej', 'Zostaw'] })
    expect(kinds(t)).toEqual(['gap', 'felt', 'routine'])
    await tap(t, 'Zostaw')
    expect(await gone(t)).toMatchObject({ kind: 'question', id: `felt:${DAY}:a` })
    await t.to(11 * 60 + 11)
    expect(kinds(t)).toEqual(['routine'])
    expect(under(t)).toMatchObject({ kind: 'question', id: `routine:${DAY}:p` })
  })

  /** 18:30, the end of work confirmed: „a” of a task ended by itself at 11:00 (nobody answered), the routine 17:30–18:00 – `begun`: run, only its ticks missing. */
  async function evening(begun: boolean) {
    put(TASK, { schema: 1, id: 't1', kind: 'task', title: 'Raport', categoryId: 'inne', createdAt: 1, state: 'planned', list: 'today', listDay: DAY, listSetDay: DAY, day: DAY, block: 'a' })
    seedDay([flex('a', 16 * 60, 60, { task: 't1' }), routine(17 * 60 + 30, 30)])
    const t = await make(true, 16 * 60)
    const click = async (at: number, c: object) => {
      await t.to(at)
      expect(await t.folder.timerClick(c as never), JSON.stringify(c)).toMatchObject({ ok: true })
    }
    await click(16 * 60, { a: 'start', block: 'a' })
    await click(17 * 60, { a: 'finish', block: 'a' })
    await t.w.refresh()
    await t.w.act('endWork', undefined, 'bar')
    if (begun) {
      await click(17 * 60 + 30, { a: 'start', block: 'p' })
      await click(18 * 60, { a: 'finish', block: 'p' })
    }
    await t.to(18 * 60 + 30)
    return t
  }

  it('wieczorem linia dnia z blokami bez zapisu stoi mimo nieodhaczonej rutyny i „Zadanie zrobione?” (D1097, T6396)', async () => {
    const t = await evening(false)
    expect(kinds(t)).toEqual(['dayFelt', 'routine', 'task'])
    expect(under(t)).toMatchObject({ kind: 'question', id: `dayFelt:${DAY}` })
    expect(under(t)!.actions.some((x) => /według planu ▸$/.test(x))).toBe(true)
  })

  it('samo „Jak minął dzień?” (bez „×”, stoi do zamknięcia dnia) pyta po nich, jak na pasku', async () => {
    const t = await evening(true)
    expect(kinds(t)).toEqual(['routine', 'task', 'dayFelt'])
    expect(under(t)).toMatchObject({ kind: 'question', id: `routine:${DAY}:p` })
  })
})
