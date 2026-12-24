// @vitest-environment jsdom
/**
 * D1109: the bar's „Zatwierdź” of the morning plan does what the card's button does. The same morning twice over the real data folder – once approved on the card,
 * once by `hub.morning` as the bar calls it: the words, the text after it, the files and the logs are the same (only the ids and the hours of the writes differ),
 * and so are they after „Cofnij”. And what the window tells the bar about the answers waiting on the card (`morningHeld`).
 */
import { afterEach, describe, expect, it } from 'vitest'
import { chooseMorning, setMorningQueue, skipUnclosed, spendMorning, useUi } from '@renderer/store/ui'
import { morningHeld, tellMorningHeld } from '@renderer/store/morningHeld'
import { click, openMorning, q, rows, toasts, undoLast, until, type Morning } from './morningFolder'

interface BarMorning {
  list(skipDays?: boolean): Promise<{ date: string; write: { words: string[]; rows: string[]; waits: Array<{ row: string }> } } | null>
  approve(m: unknown, said: (why: string) => void): Promise<{ text: string } | null>
  undo(done: unknown, said: (why: string) => void): Promise<string>
}
const bar = (m: Morning): BarMorning => (m.hub as unknown as { morning: BarMorning }).morning

let m: Morning | null = null
afterEach(async () => {
  await m?.close()
  m = null
  document.body.innerHTML = ''
})

/** An event without what differs between two runs of the same click: its id, its number and the hours it was written. */
const plain = ({ id: _i, c: _c, n: _n, t: _t, l: _l, at, ...e }: Record<string, unknown> & { k: string }) => ({ ...e, ...(e.k === 'work.end' || e.k === 'block.end' ? { at } : {}) })
/** The sprawa due today; null – this morning has none. */
const umowa = (x: Morning) => {
  try {
    return x.sprawa('umowa')
  } catch {
    return null
  }
}
/** The user's and the click's own events of the three days (the leader's records of its passes come when they come), and today's file. */
const left = (x: Morning) => ({
  events: [x.before, x.yesterday, x.today].map((d) => x.events(d, 'energy.checkin', 'ritual.close', 'boundary.approve', 'boundary.undo', 'block.end', 'work.end', 'day.felt').map(plain)),
  file: { ...x.day(x.today), updatedAt: null },
  sprawa: umowa(x)
})

async function byCard(o: Parameters<typeof openMorning>[0], n: number) {
  m = await openMorning(o)
  await until(() => rows().length === n, 'wiersze poranka')
  const words = q('morning-words')!.textContent
  const waits = q('morning-waits')?.textContent ?? null
  await click('morning-approve')
  await until(() => toasts().some((t) => t.startsWith('Zapisano') || t.startsWith('Plan zatwierdzony')), 'dymek')
  const text = toasts()[0]!
  const after = left(m)
  await undoLast()
  const back = left(m)
  await m.close()
  document.body.innerHTML = ''
  return { words, waits, text, after, back }
}
async function byBar(o: Parameters<typeof openMorning>[0]) {
  m = await openMorning(o)
  const b = bar(m)
  const list = (await b.list())!
  const said: string[] = []
  const done = (await b.approve(list, (w) => said.push(w)))!
  const after = left(m)
  await m.hub.service!.tick()
  expect(await b.undo(done, (w) => said.push(w))).toBe('all')
  expect(said).toEqual([])
  return { words: `Zapisze: ${list.write.words.join(', ')}`, waits: list.write.waits.length, text: done.text, after, back: left(m) }
}

describe('„Zatwierdź” w pasku = „Zatwierdź” na karcie (D1109)', () => {
  // Two whole mornings in one test (the card's, then the bar's): twice the time of the card's tests.
  it.each([
    ['cięższy poranek: check-in, wczoraj, sesja, termin, granica', 5, {}],
    ['bez niezamkniętych dni i bez terminu, cele miesiąca do ustawienia', 3, { days: false, due: false, goals: true }],
    ['oba dni pytają o koniec pracy – żaden nie zamyka się sam', 5, { asked: true }]
  ])('%s', async (_name, n, o) => {
    const card = await byCard(o, n)
    const own = await byBar(o)
    expect(own.words).toBe(card.words)
    expect(own.waits > 0).toBe(card.waits != null)
    expect(own.text).toBe(card.text)
    expect(own.after).toEqual(card.after)
    expect(own.back).toEqual(card.back)
    expect(card.after).not.toEqual(card.back)
  }, 60_000)
})

describe('co pasek wie o karcie (`morningCard`)', () => {
  const ui = (morning: ReturnType<typeof useUi.getState>['morning'], unclosedSkipped: string | null = null) => morningHeld({ morning, unclosedSkipped })
  it('tylko odpowiedzi inne niż „bez zmian”, otwarta lista spraw i „Pomiń dni”; nic – null', () => {
    const date = '2026-10-21'
    expect(ui(null)).toBeNull()
    expect(ui({ date, picks: { choice: { 'session:ny': 'yes', checkin: 'usual' } }, queue: null })).toBeNull()
    expect(ui({ date, picks: { choice: { 'session:ny': 'no', checkin: 'ask', 'deadline:x': 'today' } }, queue: null })).toEqual({ date, own: ['session:ny', 'checkin', 'deadline:x'], skipDays: false })
    expect(ui({ date, picks: {}, queue: [] })).toEqual({ date, own: ['queue'], skipDays: false })
    // Yesterday's answers never hold today's plan.
    expect(ui({ date: '2026-10-20', picks: { choice: { 'session:ny': 'no' } }, queue: null }, date)).toEqual({ date, own: [], skipDays: true })
  })

  it('dzień wrócony na karcie do stanu sprzed kliknięcia nie jest Twoją odpowiedzią; „jak zapisano” niejasnego i odznaczone jasnego – tak (T6542)', async () => {
    m = await openMorning()
    const { yesterday, before } = m
    const own = () => morningHeld(useUi.getState())?.own ?? null
    const day = (date: string) => rows().find((r) => r.startsWith(`day:${date}=`))?.split('=')[1]
    await until(() => day(yesterday) === 'asWritten' && day(before) === '', 'dwa dni: jasny koniec pracy i niejasny')
    expect(own()).toBeNull()
    /** A click on an answer of a day's row, seen on the card. */
    const pick = async (id: string, date: string, shown: string) => {
      await click(`unclosed-${id}-${date}`)
      await until(() => day(date) === shown, `${date}: ${shown || 'nic'}`)
      return own()
    }
    // Yesterday, its end clear – „jak zapisano” beforehand: „wolne” and back.
    expect(await pick('free', yesterday, 'free')).toEqual([`day:${yesterday}`])
    expect(await pick('aswritten', yesterday, 'asWritten')).toBeNull()
    expect(await pick('aswritten', yesterday, '')).toEqual([`day:${yesterday}`])
    expect(await pick('aswritten', yesterday, 'asWritten')).toBeNull()
    // The day before, its end not clear – nothing beforehand.
    expect(await pick('free', before, 'free')).toEqual([`day:${before}`])
    expect(await pick('free', before, '')).toBeNull()
    expect(await pick('aswritten', before, 'asWritten')).toEqual([`day:${before}`])
  })

  it('pole „pracowałem do …” otwarte i zamknięte klawiszem Esc nie zostawia odpowiedzi (T6542)', async () => {
    m = await openMorning({ asked: true, sessions: false, due: false })
    const { yesterday } = m
    const day = () => rows().find((r) => r.startsWith(`day:${yesterday}=`))?.split('=')[1]
    await click(`unclosed-workedUntil-${yesterday}`)
    await until(() => q(`unclosed-time-${yesterday}`) != null, 'pole godziny')
    expect(morningHeld(useUi.getState())!.own).toEqual([`day:${yesterday}`])
    q(`unclosed-time-${yesterday}`)!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await until(() => day() === '', 'pole godziny zamknięte')
    expect(morningHeld(useUi.getState())).toBeNull()
  })

  it('okno mówi od razu po zaznaczeniu, po zapisaniu i na starcie (po przeładowaniu odpowiedzi nie ma)', () => {
    const told: unknown[] = []
    ;(window as unknown as { rd: unknown }).rd = { morningCard: async (c: unknown) => void told.push(c) }
    const date = '2026-10-21'
    useUi.setState({ morning: null, unclosedSkipped: null })
    const off = tellMorningHeld()
    expect(told).toEqual([null])
    chooseMorning(date, 'session:ny', 'yes')
    expect(told).toHaveLength(1)
    chooseMorning(date, 'session:ny', 'no')
    expect(told.at(-1)).toEqual({ date, own: ['session:ny'], skipDays: false })
    setMorningQueue(date, ['zad'])
    expect(told.at(-1)).toEqual({ date, own: ['session:ny', 'queue'], skipDays: false })
    spendMorning(date, ['session:ny', 'queue'])
    expect(told.at(-1)).toBeNull()
    skipUnclosed(date)
    expect(told.at(-1)).toEqual({ date, own: [], skipDays: true })
    off()
    useUi.setState({ morning: null, unclosedSkipped: null })
    expect(told).toHaveLength(5)
  })
})
