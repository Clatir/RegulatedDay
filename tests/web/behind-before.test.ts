// @vitest-environment jsdom
/**
 * D715 (2) in the morning plan's list (D1108): a flexible block of the day before left running behind with no end – the row „„X” biegnie w tle od wczoraj
 * HH:MM” with „biegnie dalej” chosen. „skończyłem o HH:MM” chosen, „Zatwierdź” ends it at its planned end – and ticks its task off (D1095); the one „Cofnij”
 * takes back both. Left as it is – the answer in today's `asked`, nothing of the block written. Over the real data folder (`morningFolder.ts`).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { paths } from '@shared/data/paths'
import { nextTaskId } from '@shared/engine/caseRepeat'
import { newTask } from '@shared/model/requests'
import { DEFAULT_SESSIONS } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { block, Scenario } from '../unit/engine/dsl'
import { caseJson } from '../e2e/morningSeed'
import { click, openMorning, q, rows, toasts, undoLast, until, type Morning } from './morningFolder'

let m: Morning
afterEach(async () => {
  await m.close()
  document.body.innerHTML = ''
})

interface Running {
  /** In the background (a front one is asked of only once today has begun). */
  bg?: boolean
  /** The task of the block, with fields of its own; null – none. */
  task?: Record<string, unknown> | null
  /** A second one: „Zmywarka” behind from 19:20. */
  two?: boolean
  /** Today a block runs already. */
  begunToday?: boolean
}

/** Yesterday's „Pranie” (15 min) started at 19:15 (a front one at 23:30) and never ended – no other matter of the morning than the check-in. */
async function open(o: Running = {}): Promise<Morning> {
  const { bg = true, task = null, two = false, begunToday = false } = o
  return openMorning({
    sessions: false,
    days: false,
    due: false,
    prepare: (dir, seed) => {
      const put = (rel: string, value: unknown) => {
        mkdirSync(dirname(join(dir, rel)), { recursive: true })
        writeFileSync(join(dir, rel), typeof value === 'string' ? value : JSON.stringify(value))
      }
      const plan = [
        { ...block({ id: 'w', cat: 'inne', at: '20:00', min: 15, origin: 'user' }), name: 'Pranie', ...(task ? { task: 't1' } : {}) },
        ...(two ? [{ ...block({ id: 'v', cat: 'inne', at: '20:30', min: 15, origin: 'user' }), name: 'Zmywarka' }] : [])
      ]
      const date = seed.yesterday
      put(paths.day(date), { schema: 1, date, dayType: 'zwykly', wakeMin: 7 * 60, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks: plan })
      const s = new Scenario({ date, plan, wake: '07:00' }, 'seed')
      s.presence('07:00').start('w', bg ? '19:15' : '23:30', { bg })
      if (two) s.start('v', '19:20', { bg: true })
      put(paths.log(date, 'seed'), s.events.map((e) => `${JSON.stringify(e)}\n`).join(''))
      if (task) put(paths.record('request', 't1'), { ...newTask('t1', placeLogical(date, 9 * 60), date, { title: 'Pranie' })!, state: 'planned', day: date, block: 'w', list: 'today', listDay: date, ...task })
      if (begunToday) {
        const t = new Scenario({ date: seed.today, plan: [block({ id: 'raport', cat: 'analiza', at: '10:00', min: 90, origin: 'user' })] }, 'seed')
        t.start('raport', '07:30')
        put(paths.log(seed.today, 'seed'), t.events.map((e) => `${JSON.stringify(e)}\n`).join(''))
      }
    }
  })
}
const row = (id = 'w') => q(`ask-behind-${id}`)
const ends = () => m.events(m.yesterday, 'block.end').map((e) => [e.block, e.at])
const asked = () => (m.day(m.today).asked ?? {}) as Record<string, string>
const approve = async () => {
  await click('morning-approve')
  await until(() => toasts().some((t) => t.startsWith('Zapisano')), 'dymek zapisu')
}

describe('D715 (2): plan poranny – blok w tle z wczoraj bez końca', () => {
  it('wiersz z nazwą i godziną startu, zaznaczone „biegnie dalej”: „Zatwierdź” zostawia blok i zapisuje odpowiedź w pliku dnia', async () => {
    m = await open()
    await until(() => row() != null, 'wiersz bloku')
    expect(row()!.textContent).toContain('„Pranie” biegnie w tle od wczoraj 19:15')
    expect([...row()!.querySelectorAll('button')].map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
      ['biegnie dalej', 'true'],
      ['skończyłem o 19:30', 'false']
    ])
    await approve()
    expect(ends()).toEqual([])
    expect(asked()[`behind:${m.yesterday}:w`]).toBe('keep')
  })

  it('„skończyłem o 19:30” kończy blok o planowanym końcu dopiero z „Zatwierdź”; „Cofnij” oddaje mu bieg', async () => {
    m = await open()
    await until(() => row() != null, 'wiersz bloku')
    await click('ask-behind-finish')
    expect(rows()).toContain(`behind:${m.yesterday}:w=finish`)
    expect(ends()).toEqual([])
    await approve()
    expect(ends()).toEqual([['w', placeLogical(m.yesterday, 19 * 60 + 30)]])
    expect(asked()[`behind:${m.yesterday}:w`]).toBeUndefined()
    await undoLast()
    expect(ends()).toEqual([])
    await until(() => row() != null, 'wiersz wrócił')
  })

  it('dwa bloki: każdy ma swój wiersz i swoją odpowiedź', async () => {
    m = await open({ two: true })
    await until(() => row() != null && row('v') != null, 'dwa wiersze')
    row('v')!.querySelector<HTMLElement>('[data-testid="ask-behind-finish"]')!.click()
    await until(() => rows().includes(`behind:${m.yesterday}:v=finish`), 'odpowiedź drugiego')
    await approve()
    expect(ends().map((e) => e[0])).toEqual(['v'])
    expect(asked()[`behind:${m.yesterday}:w`]).toBe('keep')
  })

  it('przegląd xhigh r4: blok z przodu z wczoraj – wiersz dopiero, gdy dziś coś się zaczęło, bez „w tle”', async () => {
    m = await open({ bg: false })
    await until(() => rows().length === 1, 'sam check-in')
    await new Promise((r) => setTimeout(r, 200))
    expect(row()).toBeNull()
    await m.close()
    m = await open({ bg: false, begunToday: true })
    await until(() => row() != null, 'wiersz bloku')
    expect(row()!.textContent).toContain('„Pranie” biegnie od wczoraj 23:30')
  })

  it('skończony już na innym urządzeniu (okno go jeszcze nie zna, D949): bez błędu – reszta poranka wchodzi', async () => {
    m = await open()
    await until(() => row() != null, 'wiersz bloku')
    await click('ask-behind-finish')
    const timer = m.rd.timer!
    m.rd.timer = async (c) => {
      if (c.a === 'finishAt') await timer(c)
      return timer(c)
    }
    await approve()
    expect(ends()).toHaveLength(1)
    expect(toasts()).toEqual(['Zapisano 1 odpowiedź'])
    // Its end is not of this click: „Cofnij” leaves it.
    await undoLast()
    expect(ends()).toHaveLength(1)
  })

  it('odmowa zakończenia: powiedziana, blok czeka na liście, reszta poranka wchodzi', async () => {
    m = await open()
    await until(() => row() != null, 'wiersz bloku')
    await click('ask-behind-finish')
    const timer = m.rd.timer!
    m.rd.timer = async (c) => (c.a === 'finishAt' ? { ok: false, why: 'nie ma biegnącego bloku do zakończenia', confirm: null } : timer(c))
    await approve()
    expect(toasts()).toContain('Nie zakończono: nie ma biegnącego bloku do zakończenia')
    expect(toasts()).toContain('Zapisano 1 z 2 odpowiedzi – reszta czeka')
    expect(m.events(m.today, 'boundary.approve')).toHaveLength(1)
  })
})

describe('D1095: „skończyłem o …” bloku zadania odhacza też zadanie', () => {
  const task = () => caseJson(m.dir, 't1')

  it('opis mówi „zadanie zrobione”; „Cofnij” cofa koniec i zadanie', async () => {
    m = await open({ task: {} })
    await until(() => row() != null, 'wiersz bloku')
    await click('ask-behind-finish')
    expect(q('morning-words')!.textContent).toContain('„Pranie” skończony o 19:30 (zadanie zrobione)')
    await approve()
    expect(ends()).toHaveLength(1)
    expect(task()).toMatchObject({ state: 'done' })
    await undoLast()
    expect(ends()).toEqual([])
    expect(task()).toMatchObject({ state: 'planned', block: 'w', list: 'today' })
  })

  it('zadanie powtarzane: „Cofnij” cofa też następny termin', async () => {
    m = await open({ task: { repeat: { rule: { kind: 'daily', every: 1, anchor: '2026-11-30' }, until: null, count: null, n: 1 } } })
    await until(() => row() != null, 'wiersz bloku')
    await click('ask-behind-finish')
    await approve()
    expect(caseJson(m.dir, nextTaskId('t1'))).toMatchObject({ kind: 'task' })
    await undoLast()
    expect(() => caseJson(m.dir, nextTaskId('t1'))).toThrow()
    expect(task()).toMatchObject({ state: 'planned', block: 'w' })
  })

  it('końca nie da się już cofnąć – zadanie zostaje zrobione i komunikat to mówi', async () => {
    m = await open({ task: {} })
    await until(() => row() != null, 'wiersz bloku')
    await click('ask-behind-finish')
    await approve()
    const timer = m.rd.timer!
    m.rd.timer = async (c) => (c.a === 'undoFinishAt' ? { ok: false, why: 'po tym końcu coś już się zaczęło', confirm: null, code: 'clickGone' } : timer(c))
    await undoLast()
    expect(toasts()).toContain('Nie cofnięto: po tym końcu coś już się zaczęło · zadanie zostaje zrobione')
    expect(task()).toMatchObject({ state: 'done' })
    // The rest of the morning is taken back.
    expect(m.events(m.today, 'energy.checkin')).toEqual([])
  })
})
