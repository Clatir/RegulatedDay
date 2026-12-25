// @vitest-environment jsdom
/**
 * D1108, D1110: the answers of one „Zatwierdź” that touch the same day or the same file, and its „Cofnij” – over the real data folder: a block of yesterday
 * ended with yesterday closed, the day of regeneration with „Gorszy dzień”, „Ułóż” with the sprawy of the queue. „Cofnij” leaves the files, the sprawy and
 * the list as they were before the click (a refusal for a moment is tried again, never dropped); what was written is chosen no more when its question comes back.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import type { TimerResult } from '@shared/api'
import { sameContentAs } from '@shared/data/merge'
import { paths } from '@shared/data/paths'
import { CLOSE_END_CHANGED } from '@shared/engine/ritual'
import { DEFAULT_SESSIONS } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { MORNING_PART_BACK } from '@renderer/features/today/morningApprove'
import { UNDO_DONE, UNDO_KEPT } from '@renderer/lib/undoStack'
import { reloadData } from '@renderer/store/data'
import { PaletteActions } from '@renderer/features/search/PaletteActions'
import type { PaletteAction } from '@renderer/features/search/actionList'
import { chooseMorning, clearCheckin, keptMorning, returnMorning, setCheckinAnswers, spendMorning, useUi } from '@renderer/store/ui'
import { morningDay } from '../e2e/morningSeed'
import { block, Scenario } from '../unit/engine/dsl'
import { click, openMorning, q, rows, toasts, undoLast, until, type Morning } from './morningFolder'

let m: Morning
afterEach(async () => {
  await m.close()
  document.body.innerHTML = ''
})

const put = (dir: string, rel: string, value: unknown) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), typeof value === 'string' ? value : JSON.stringify(value))
}
type Prepare = NonNullable<NonNullable<Parameters<typeof openMorning>[0]>['prepare']>
/** The setting „Proponuj „Gorszy dzień” po check-inie” on (D570). */
const proposeWorse: Prepare = (dir) => {
  const rd = JSON.parse(readFileSync(join(dir, 'rd.json'), 'utf8')) as { settings: Array<{ patch: Record<string, unknown> }> }
  rd.settings[0]!.patch.worseDay = { propose: true }
  put(dir, 'rd.json', rd)
}
/** Yesterday a stationary „zjazd” – the row of a lighter day (D1104). */
const classesYesterday: Prepare = (dir, seed) => put(dir, paths.day(seed.yesterday), { schema: 1, date: seed.yesterday, dayType: 'zjazd-stacjonarny' })
/** The same with yesterday not closed: its blocks and its log as they are. */
const lighterToo: Prepare = (dir, seed) => {
  const rel = paths.day(seed.yesterday)
  put(dir, rel, { ...(JSON.parse(readFileSync(join(dir, rel), 'utf8')) as Record<string, unknown>), dayType: 'zjazd-stacjonarny' })
}
/** A task of „Dziś” without a block – the queue „Sprawy do planu”. */
const taskToday: Prepare = (dir, seed) =>
  put(dir, paths.record('request', 'zad'), { schema: 1, id: 'zad', kind: 'task', title: 'Zadanie', person: null, estimateMin: 30, categoryId: 'inne', note: '', createdAt: seed.at - 86_400_000, state: 'queued', day: null, block: null, list: 'today', listDay: seed.today, doneAt: null, dueDate: null })
const all = (...of: Prepare[]): Prepare => (dir, seed) => of.forEach((p) => p(dir, seed))

/** A day whose order „Ułóż pod energię” changes (D369). */
const COSTLY = [
  { id: 'c', categoryId: 'inne', startMin: 9 * 60, durationMin: 60, fixed: false, origin: 'user', name: 'Inne', costs: { head: 3, emotions: 3, senses: 3, body: 3 } },
  { id: 'r', categoryId: 'regeneracja', variantId: 'drzemka', startMin: 10 * 60 + 5, durationMin: 60, fixed: false, origin: 'user', name: 'Drzemka', costs: { head: -9, emotions: -3, senses: -6, body: -9 } },
  { id: 'e', categoryId: 'analiza', startMin: 11 * 60 + 10, durationMin: 60, fixed: false, origin: 'user', name: 'Analiza', costs: { head: 9, emotions: 3, senses: 3, body: 0 } },
  { id: 'w', categoryId: 'zajecia-zdalne', startMin: 12 * 60 + 15, durationMin: 400, fixed: true, origin: 'user', name: 'Zajęcia', costs: { head: 40, emotions: 40, senses: 40, body: 0 } }
]

const saved = () => until(() => toasts().some((t) => t.startsWith('Zapisano') || t.startsWith('Plan zatwierdzony')), 'dymek zapisu')
const row = (start: string) => rows().find((r) => r.startsWith(start))
const pressed = (testId: string) => q(testId)?.getAttribute('aria-pressed') === 'true'
/** The answer of a question of the check-in under „pytania ▸”. */
const answer = async (i: number, label: string) => {
  await until(() => q(`checkin-${i}`) != null, 'pytania')
  ;[...q(`checkin-${i}`)!.querySelectorAll('button')].find((b) => b.textContent === label)!.click()
  await new Promise((r) => setTimeout(r, 0))
}
/** Two pools worse: the head and the senses (N4). */
const worseCheckin = async () => {
  await click('checkin-unfold')
  await answer(0, 'tak')
  await answer(4, 'tak')
  await until(() => row('worse=') != null, 'wiersz „Gorszy dzień?”')
}
/** The day's file without the stamps of the save, the ended period of „Gorszy dzień” (it stays – the minutes judged in it do, D587) and an empty `asked`. */
const plain = (file: Record<string, unknown>) => {
  const { worseDay: _w, updatedAt: _a, updatedBy: _b, asked, ...rest } = file
  return { ...rest, ...(asked && Object.keys(asked).length ? { asked } : {}) }
}

describe('blok z wczoraj skończony i wczoraj zamknięte jednym „Zatwierdź” (D1110)', () => {
  /** Yesterday's „Raport” (16:00–17:40) left running: behind, or in front (then something of today runs already). */
  const open = (bg: boolean) =>
    openMorning({
      sessions: false,
      due: false,
      prepare: (dir, seed) => {
        const date = seed.yesterday
        const plan = [block({ id: 'w1', cat: 'analiza', at: '09:00', min: 120, origin: 'user' }), { ...block({ id: 'w2', cat: 'analiza', at: '16:00', min: 100, origin: 'user' }), name: 'Raport' }]
        put(dir, paths.day(date), { schema: 1, date, dayType: 'zwykly', wakeMin: 420, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks: plan })
        const s = new Scenario({ date, plan, wake: '07:00' }, 'seed')
        s.presence('07:00').start('w1', '09:00').end('w1', '11:00').start('w2', '16:00', { bg })
        put(dir, paths.log(date, 'seed'), s.events.map((e) => `${JSON.stringify(e)}\n`).join(''))
        if (!bg) {
          const t = new Scenario({ date: seed.today, plan: [block({ id: 'raport', cat: 'analiza', at: '10:00', min: 90, origin: 'user' })] }, 'seed')
          t.start('raport', '07:30')
          put(dir, paths.log(seed.today, 'seed'), t.events.map((e) => `${JSON.stringify(e)}\n`).join(''))
        }
      }
    })
  const choose = async () => {
    await until(() => row('behind:') != null && row(`day:${m.yesterday}`) != null, 'wiersze')
    await click('ask-behind-finish')
    await click(`unclosed-aswritten-${m.yesterday}`)
    await until(() => row(`day:${m.yesterday}=asWritten`) != null, 'wybór')
  }
  const ends = () => m.events(m.yesterday, 'block.end').map((e) => [e.block, e.at])
  const END = () => ['w2', placeLogical(m.yesterday, 17 * 60 + 40)]

  it.each([true, false])('koniec bloku z tego samego kliknięcia nie odmawia zamknięcia (w tle: %s); „Cofnij” cofa oba', async (bg) => {
    m = await open(bg)
    await choose()
    await click('morning-approve')
    await saved()
    expect(toasts()).toEqual(['Zapisano 3 odpowiedzi'])
    expect(ends()).toContainEqual(END())
    expect(m.events(m.yesterday, 'ritual.close').map((e) => e.how)).toEqual(['asWritten'])
    expect(m.events(m.yesterday, 'work.end').map((e) => e.end)).toEqual([END()[1]])
    expect(await undoLast()).toBe(UNDO_DONE)
    expect(ends()).not.toContainEqual(END())
    expect(m.events(m.yesterday, 'ritual.close', 'work.end')).toEqual([])
  })

  it('blok skończony w międzyczasie na innym urządzeniu o innej godzinie: dzień zostaje otwarty i karta to mówi (tej godziny nie było widać)', async () => {
    m = await open(true)
    await choose()
    const timer = m.rd.timer!
    m.rd.timer = async (c) => {
      if (c.a === 'finishAt') await timer({ ...c, to: placeLogical(m.yesterday, 18 * 60 + 30) })
      return timer(c)
    }
    await click('morning-approve')
    await saved()
    expect(ends()).toContainEqual(['w2', placeLogical(m.yesterday, 18 * 60 + 30)])
    expect(toasts().some((t) => t.includes(CLOSE_END_CHANGED))).toBe(true)
    expect(m.events(m.yesterday, 'ritual.close')).toEqual([])
  })

  it('zakończenia bloku odmówiono: wczoraj też czeka – nigdy zamknięte z blokiem, który jeszcze biegnie', async () => {
    m = await open(true)
    await choose()
    const timer = m.rd.timer!
    m.rd.timer = async (c): Promise<TimerResult> => (c.a === 'finishAt' ? { ok: false, why: 'nie ma biegnącego bloku do zakończenia', confirm: null } : timer(c))
    await click('morning-approve')
    await saved()
    expect(toasts()).toContain('Zapisano 1 z 3 odpowiedzi – reszta czeka')
    expect(m.events(m.yesterday, 'ritual.close')).toEqual([])
  })
})

describe('„Cofnij” całego poranka oddaje stan sprzed kliknięcia (D1108)', () => {
  it('dzień regeneracyjny razem z „Gorszym dniem”: typ dnia i pytanie wracają, a ponowne „Zatwierdź” zapisuje to samo', async () => {
    m = await openMorning({ days: false, sessions: false, due: false, prepare: all(proposeWorse, classesYesterday) })
    await until(() => row('lighter=') != null, 'wiersz lżejszego dnia')
    const before = m.day(m.today)
    await click('ask-lighter-change')
    await worseCheckin()
    await click('worse-day-accept')
    await click('morning-approve')
    await saved()
    expect(m.day(m.today)).toMatchObject({ dayType: 'regeneracyjny', worseDay: { earlierMin: 60 } })
    expect(await undoLast()).toBe(UNDO_DONE)
    expect(toasts()).not.toContain(MORNING_PART_BACK)
    expect(plain(m.day(m.today))).toEqual(plain(before))
    await until(() => rows().join() === 'checkin=ask,worse=yes,lighter=change', 'lista z zaznaczeniami')
    await click('morning-approve')
    // The first approval stays written, opened again by „Cofnij”.
    await until(() => m.events(m.today, 'boundary.approve').length === 2 && q('morning-state')!.textContent === 'zatwierdzony', 'zapisane jeszcze raz')
    expect(m.day(m.today)).toMatchObject({ dayType: 'regeneracyjny' })
    expect((m.day(m.today).worseDay as { undoneAt?: number }).undoneAt).toBeUndefined()
  })

  it.each([
    ['„ułóż”', false],
    ['dzień regeneracyjny i „Gorszy dzień”', true]
  ])('wszystko naraz (%s): pytania check-inu, dzień „nie pamiętam”, termin „na dziś”, cele i sprawa z kolejki', async (_name, worse) => {
    // The day of remote classes (its session asks) offers no lighter one.
    m = await openMorning({ goals: true, ...(worse ? { sessions: false } : { blocks: COSTLY }), prepare: worse ? all(proposeWorse, taskToday, lighterToo) : taskToday })
    await until(() => row('goals=') != null && row(`day:${m.before}`) != null && row(worse ? 'lighter=' : 'order=') != null, 'wiersze')
    if (worse) await worseCheckin()
    else {
      await click('checkin-unfold')
      await answer(7, 'trochę')
    }
    await click(`unclosed-unknown-${m.before}`)
    if (!worse) await click('ask-session-ny-no')
    await click('deadline-today')
    await click('goals-skip')
    await click('queue-open')
    await until(() => q('queue-item') != null, 'kolejka')
    if (worse) (await click('worse-day-accept'), await click('ask-lighter-change'))
    else await click('energy-order-apply')
    const chosen = rows()
    const skipped = () => (JSON.parse(readFileSync(join(m.dir, 'rd.json'), 'utf8')) as { goals?: Record<string, { skipped?: boolean }> }).goals?.[m.today.slice(0, 7)]?.skipped === true
    const before = { file: m.day(m.today), zad: m.sprawa('zad'), umowa: m.sprawa('umowa') }
    await click('morning-approve')
    await saved()
    expect(m.sprawa('zad').state).toBe('planned')
    expect(m.sprawa('umowa').list).toBe('today')
    expect(skipped()).toBe(true)
    if (worse) expect(m.day(m.today)).toMatchObject({ dayType: 'regeneracyjny', worseDay: { earlierMin: 60 } })
    else expect((m.day(m.today) as { blocks: Array<{ id: string; startMin: number }> }).blocks.filter((b) => COSTLY.some((x) => x.id === b.id && x.startMin !== b.startMin)).length).toBeGreaterThan(0)
    await m.hub.service!.tick()
    expect(await undoLast()).toBe(UNDO_DONE)
    expect(toasts()).not.toContain(MORNING_PART_BACK)
    expect(plain(m.day(m.today))).toEqual(plain(before.file))
    expect(sameContentAs(m.sprawa('zad'), before.zad)).toBe(true)
    expect(sameContentAs(m.sprawa('umowa'), before.umowa)).toBe(true)
    expect(skipped()).toBe(false)
    expect(m.events(m.today, 'energy.checkin')).toEqual([])
    expect(m.events(m.before, 'ritual.close')).toEqual([])
    // The list as it was, with your answers.
    await until(() => rows().join() === chosen.join() && q('queue-item') != null, 'lista z zaznaczeniami')
  })

  it('odpowiedzi na pytania check-inu wracają zaznaczone – drugie „Zatwierdź” zapisuje te same', async () => {
    m = await openMorning({ days: false, sessions: false, due: false })
    await until(() => row('checkin=') != null, 'check-in')
    await click('checkin-unfold')
    await answer(2, 'tak')
    await answer(7, 'tak')
    await click('checkin-fewer')
    const words = q('morning-words')!.textContent
    await click('morning-approve')
    await saved()
    const [first] = m.events(m.today, 'energy.checkin').map((e) => e.answers)
    expect(await undoLast()).toBe(UNDO_DONE)
    await until(() => row('checkin=ask') != null, 'wiersz wrócił z odpowiedziami')
    expect(q('morning-words')!.textContent).toBe(words)
    await click('morning-approve')
    await until(() => m.events(m.today, 'boundary.approve').length === 2 && q('morning-state')!.textContent === 'zatwierdzony', 'drugi zapis')
    expect(m.events(m.today, 'energy.checkin').map((e) => e.answers)).toEqual([first])
  })

  it('„Cofnij” szybsze niż odczyt po zapisie: Twoje odpowiedzi i tak wracają zaznaczone, drugie „Zatwierdź” zapisuje te same (T6901)', async () => {
    m = await openMorning({ sessions: false, due: false })
    await until(() => row(`day:${m.yesterday}=`) != null, 'wiersze')
    await click(`unclosed-free-${m.yesterday}`)
    await until(() => rows().includes(`day:${m.yesterday}=free`), '„wolne”')
    // A slow folder: the window's read after the click comes only when „Cofnij” has taken all back.
    const view = m.rd.dataView!
    let read = () => {}
    const slow = new Promise<void>((r) => (read = r))
    const off = useUi.subscribe(() => {
      if (toasts().some((t) => t.startsWith('Zapisano'))) m.rd.dataView = async () => slow.then(view)
    })
    await click('morning-approve')
    await saved()
    off()
    const undone = undoLast()
    await until(() => !m.events(m.yesterday, 'ritual.close').length && !m.events(m.today, 'energy.checkin').length && keptMorning(m.today).picks.choice?.[`day:${m.yesterday}`] === 'free', 'cofnięte na dysku')
    await new Promise((r) => setTimeout(r, 20))
    m.rd.dataView = view
    read()
    await undone
    await until(() => rows().some((r) => r.startsWith(`day:${m.yesterday}=`)), 'dzień wraca')
    expect(rows()).toContain(`day:${m.yesterday}=free`)
    await click('morning-approve')
    await until(() => m.events(m.yesterday, 'ritual.close').length === 1, 'zamknięty drugi raz')
    expect(m.events(m.yesterday, 'ritual.close').map((e) => e.how)).toEqual(['free'])
  })

  it('zatwierdzenia nie da się teraz cofnąć (log nieczytelny): „Cofnij” zostaje i drugie cofa wszystko, także zatwierdzenie', async () => {
    m = await openMorning()
    await until(() => rows().length >= 5, 'wiersze')
    await click('morning-approve')
    await saved()
    // The very answer of the main process while a log of today cannot be read whole (`timerClick`).
    const timer = m.rd.timer!
    m.rd.timer = async () => ({ ok: false, why: 'nie wszystkie logi dnia są teraz czytelne – spróbuj za chwilę', confirm: null })
    expect(await undoLast()).toBe(UNDO_KEPT)
    expect(m.events(m.today, 'boundary.undo')).toEqual([])
    m.rd.timer = timer
    // The message of the failed try has its own „Cofnij” (the phone has no Ctrl+Z).
    expect(await undoLast()).toBe(UNDO_DONE)
    expect(m.events(m.today, 'boundary.undo')).toHaveLength(1)
    expect(m.events(m.today, 'energy.checkin')).toEqual([])
    expect(toasts()).not.toContain(MORNING_PART_BACK)
  })

  it('część została na dobre, a resztę dokończyło drugie „Cofnij”: dymek mówi, że nie cofnięto wszystkiego', async () => {
    m = await openMorning()
    await until(() => rows().length >= 5, 'wiersze')
    await click('morning-approve')
    await saved()
    // The session answered anew since: the answers of the file stay. The close cannot be taken back for a moment.
    await m.rd.edit!([{ rel: paths.day(m.today), edits: [{ path: ['sessions', 'ny'], base: 'yes', value: 'no' }] }])
    const undoClose = m.rd.undoClose!
    m.rd.undoClose = async () => Promise.reject(new Error('EBUSY'))
    expect(await undoLast()).toBe(UNDO_KEPT)
    m.rd.undoClose = undoClose
    await undoLast()
    expect(m.events(m.today, 'energy.checkin')).toEqual([])
    expect(toasts()).toContain(MORNING_PART_BACK)
  })
})

describe('odpowiedź zapisana nie jest już zaznaczona, gdy pytanie wróci (D1108)', () => {
  it('„ułóż” zapisane, potem bloki przesunięte z powrotem: propozycja wraca z „zostaw”', async () => {
    m = await openMorning({ days: false, sessions: false, due: false, blocks: COSTLY })
    await until(() => row('order=') != null, 'wiersz „ułóż”')
    await click('energy-order-apply')
    await click('morning-approve')
    await saved()
    await until(() => q('morning-state')!.textContent === 'zatwierdzony', 'karta zwinięta')
    const blocks = (m.day(m.today) as { blocks: Array<{ id: string; startMin: number }> }).blocks
    const moved = blocks.filter((b) => b.startMin !== COSTLY.find((x) => x.id === b.id)!.startMin)
    expect(moved.length).toBeGreaterThan(0)
    await m.rd.edit!([{ rel: paths.day(m.today), edits: moved.map((b) => ({ path: ['blocks', `#${b.id}`, 'startMin'], base: b.startMin, value: COSTLY.find((x) => x.id === b.id)!.startMin })) }])
    await reloadData()
    await until(() => q('morning-state')!.textContent === 'zatwierdzony · do decyzji 1', 'propozycja wróciła')
    await until(() => q('morning-words')?.textContent === 'Zapisze: kolejność bez zmian', 'słowa bez „ułożone”')
    if (!row('order=')) await click('morning-toggle')
    await until(() => row('order=') != null, 'wiersz')
    expect([pressed('energy-order-leave'), pressed('energy-order-apply')]).toEqual([true, false])
  })
})

describe('odpowiedzi check-inu w pamięci okna (D1108)', () => {
  it('oddane przez „Cofnij” zostają, choć okno pokazuje jeszcze cofnięty check-in; późniejszy check-in (paska, telefonu) je kończy', () => {
    const date = '2026-12-16'
    const answers = [2, null, null, null, null, null, null, null] as const
    const at = Date.now()
    useUi.setState({ morning: null, checkinAnswers: null })
    setCheckinAnswers(date, answers)
    chooseMorning(date, 'checkin', 'ask')
    const kept = keptMorning(date)
    spendMorning(date, ['checkin'])
    expect(keptMorning(date)).toEqual({ picks: { choice: {}, until: {} }, queue: null, answers: null })
    returnMorning(date, ['checkin'], kept)
    // Another screen and back: the card reads the day kept from before „Cofnij” first.
    clearCheckin(date, at - 60_000)
    expect(keptMorning(date)).toMatchObject({ picks: { choice: { checkin: 'ask' } }, answers })
    clearCheckin(date, Date.now() + 60_000)
    expect(keptMorning(date)).toMatchObject({ picks: { choice: {} }, answers: null })
    useUi.setState({ morning: null, checkinAnswers: null })
  })
})

describe('paleta Ctrl K: „Zatwierdź plan” stoi zawsze, gdy karta ma „Zatwierdź” (D1108)', () => {
  it('plan zatwierdzony, a dzień z niejasnym końcem czeka: polecenie wraca z jego odpowiedzią i ją zapisuje', async () => {
    let actions: PaletteAction[] = []
    m = await openMorning({ extra: () => createElement(PaletteActions, { today: morningDay(), onActions: (a: PaletteAction[]) => void (actions = a) }) })
    const approve = () => actions.find((a) => a.record.id === 'approve')
    await until(() => rows().length >= 5 && approve() != null, 'wiersze i polecenie')
    await click('morning-approve')
    await saved()
    await until(() => q('morning-state')!.textContent === 'zatwierdzony · do decyzji 1' && approve() == null, 'nic do zapisania')
    await click('morning-toggle')
    await click(`unclosed-unknown-${m.before}`)
    await until(() => q('morning-approve') != null && approve() != null, 'przycisk karty i polecenie')
    approve()!.run()
    await until(() => m.events(m.before, 'ritual.close').length === 1, 'dzień zamknięty')
    await until(() => rows().length === 0 && approve() == null, 'nic już nie czeka')
  })
})
