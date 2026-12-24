// @vitest-environment jsdom
/**
 * D1108, D1110: „Zatwierdź” of the morning plan over the real data folder – one click writes the check-in, the days closed, the answers in the days' files, the
 * sprawy and the approval; one „Cofnij” of its toast takes them all back, also after the leader's own writes. What fails is said and stops the rest; an answer
 * given meanwhile elsewhere stays as it is.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { EditOutcome } from '@shared/api'
import { USUAL_ANSWERS } from '@shared/engine/checkin'
import { CLOSE_END_CHANGED } from '@shared/engine/ritual'
import { CHECKIN_SKIPPED_TEXT } from '@renderer/features/today/dayActions'
import { MORNING_PART_BACK } from '@renderer/features/today/morningApprove'
import { UNDO_KEPT } from '@renderer/lib/undoStack'
import { click, openMorning, q, rows, toasts, undoLast, until, type Morning } from './morningFolder'

let m: Morning
const ready = () => until(() => rows().length >= 5, 'wiersze poranka')
const saved = () => until(() => toasts().some((t) => t.startsWith('Zapisano') || t.startsWith('Plan zatwierdzony')), 'dymek zapisu')
const sessions = () => (m.day(m.today).sessions ?? {}) as Record<string, string>
const asked = () => (m.day(m.today).asked ?? {}) as Record<string, string>

afterEach(async () => {
  await m.close()
  document.body.innerHTML = ''
})

describe('jeden klik zapisuje cały poranek', () => {
  beforeEach(async () => {
    m = await openMorning()
    await ready()
  })

  it('zaznaczone „bez zmian”; „Zatwierdź” zapisuje check-in, wczoraj, sesję, termin i granicę; dzień z niejasnym końcem zostaje', async () => {
    expect(rows()).toEqual(['checkin=usual', `day:${m.before}=`, `day:${m.yesterday}=asWritten`, 'session:ny=yes', 'deadline:umowa=skip'])
    expect(q('morning-words')!.textContent).toBe('Zapisze: check-in jak zwykle, wczoraj jak zapisano, granica 17:45, sesja NY jak w planie, termin pominięty')
    await click('morning-approve')
    await saved()
    expect(toasts()).toEqual(['Zapisano 4 odpowiedzi'])
    expect(m.events(m.today, 'energy.checkin').map((e) => e.answers)).toEqual([USUAL_ANSWERS])
    expect(m.events(m.yesterday, 'ritual.close').map((e) => e.how)).toEqual(['asWritten'])
    expect(m.events(m.before, 'ritual.close')).toEqual([])
    expect(m.events(m.today, 'boundary.approve').map((e) => e.auto)).toEqual([false])
    expect(sessions().ny).toBe('yes')
    expect(asked()['deadline:umowa']).toBe('skip')
    expect(m.sprawa('umowa').list).toBe('inbox')
    await until(() => rows().length === 0 || q('morning-steps') == null, 'karta zwinięta')
  })

  it('„Cofnij” cofa wszystko – także po własnych zapisach prowadzącego zaraz po kliknięciu', async () => {
    const file = m.day(m.today)
    await click('morning-approve')
    await saved()
    // The leader's passes right after the click (the snapshot of the day, the segments, the forecasts of the closed day).
    await m.hub.service!.tick()
    await m.hub.service!.tick()
    await undoLast()
    expect(m.events(m.today, 'energy.checkin')).toEqual([])
    expect(m.events(m.yesterday, 'ritual.close')).toEqual([])
    expect(m.events(m.today, 'boundary.undo')).toHaveLength(1)
    expect(sessions()).toEqual(file.sessions)
    expect(asked()['deadline:umowa']).toBeUndefined()
    // The whole list asks again.
    await until(() => rows().length === 5, 'lista wróciła')
  })

  it('niezamknięte dni czyta raz, po całym kliknięciu – nie po każdym jego zapisie (liczenie dni blokowałoby następny zapis)', async () => {
    const read = m.rd.unclosedDays!
    const at: number[] = []
    m.rd.unclosedDays = () => (at.push(m.events(m.today, 'boundary.approve').length), read())
    await click('morning-approve')
    await saved()
    await until(() => at.length > 0 && q('morning-state')!.textContent === 'zatwierdzony · do decyzji 1', 'lista po kliknięciu')
    expect(at).toEqual([1])
  })

  it('odpowiedzi wybrane kliknięciem: sesja „nie”, termin „na dziś”, dzień z niejasnym końcem „nie pamiętam” – w zapisie i w „Cofnij”', async () => {
    await click('ask-session-ny-no')
    await click('deadline-today')
    await click(`unclosed-unknown-${m.before}`)
    // The day counted beforehand without the session: the boundary the click approves.
    const words = q('morning-words')!.textContent!
    expect(words).toContain('sesja NY odwołana')
    expect(words).toContain('Umowa – na dziś')
    expect(words).toContain('nie pamiętam')
    expect(q('morning-waits')).toBeNull()
    await click('morning-approve')
    await saved()
    expect(toasts()).toEqual(['Zapisano 5 odpowiedzi'])
    expect(sessions().ny).toBe('no')
    expect(m.sprawa('umowa').list).toBe('today')
    expect(m.events(m.before, 'ritual.close').map((e) => e.how)).toEqual(['unknown'])
    await undoLast()
    expect(sessions().ny).toBeUndefined()
    expect(m.sprawa('umowa').list).toBe('inbox')
    expect(m.events(m.before, 'ritual.close')).toEqual([])
    // Your answers stay chosen on the list for another „Zatwierdź”.
    await until(() => rows().length === 5, 'lista wróciła')
    expect(rows()).toEqual(['checkin=usual', `day:${m.before}=unknown`, `day:${m.yesterday}=asWritten`, 'session:ny=no', 'deadline:umowa=today'])
  })

  it('odznaczone „jak zapisano” zostawia wczoraj otwarte (D72)', async () => {
    await click(`unclosed-aswritten-${m.yesterday}`)
    expect(rows()).toContain(`day:${m.yesterday}=`)
    await click('morning-approve')
    await saved()
    expect(m.events(m.yesterday, 'ritual.close')).toEqual([])
    expect(m.events(m.today, 'boundary.approve')).toHaveLength(1)
  })

  it('sesja odpowiedziana w międzyczasie na innym urządzeniu: jej „nie” zostaje, nie liczy się i „Cofnij” jej nie rusza', async () => {
    // The other device's answer reaches the folder between the card's words and the click's write.
    const edit = m.rd.edit!
    let once = true
    const files = m.rd.dayFiles!
    m.rd.dayFiles = async (dates) => {
      if (once && dates.length === 1 && dates[0] === m.today) {
        once = false
        await edit([{ rel: `days/${m.today.slice(0, 4)}/${m.today}.json`, edits: [{ path: ['sessions', 'ny'], base: undefined, value: 'no' }] }])
      }
      return files(dates)
    }
    await click('morning-approve')
    await saved()
    expect(once).toBe(false)
    expect(sessions().ny).toBe('no')
    expect(toasts()).toEqual(['Zapisano 3 odpowiedzi'])
    await undoLast()
    expect(sessions().ny).toBe('no')
    expect(asked()['deadline:umowa']).toBeUndefined()
  })

  it('to samo „Zatwierdź” na drugim urządzeniu, zanim jego zapis tu dotarł: te same odpowiedzi nie dają pytania o konflikt, a różne zostają obie', async () => {
    // The phone's click, made from the same file as this one's: the same answers, and one more of its own.
    const edit = m.rd.edit!
    let once = true
    m.rd.edit = async (entries) => {
      if (once) {
        once = false
        const rel = `days/${m.today.slice(0, 4)}/${m.today}.json`
        const own = entries.find((e) => e.rel === rel)!
        expect(await edit([{ ...own, edits: [...own.edits, { path: ['asked', 'energyOrder'], base: undefined, value: 'leave' }] }])).toEqual([{ status: 'applied' }])
      }
      return edit(entries)
    }
    await click('morning-approve')
    await saved()
    expect(once).toBe(false)
    expect(toasts()).toEqual(['Zapisano 4 odpowiedzi'])
    expect((await m.rd.dataView!()).questions).toEqual([])
    expect(asked()).toMatchObject({ 'deadline:umowa': 'skip', energyOrder: 'leave' })
    expect(sessions().ny).toBe('yes')
  })

  it('koniec pracy wczoraj zmieniony od pokazania karty: dzień się nie zamyka i karta to mówi, reszta poranka wchodzi', async () => {
    const close = m.rd.closeDay!
    m.rd.closeDay = async (day, how, o) => close(day, how, { ...o, end: (o?.end ?? 0) + 30 })
    await click('morning-approve')
    await saved()
    expect(toasts().some((t) => t.includes(CLOSE_END_CHANGED))).toBe(true)
    expect(m.events(m.yesterday, 'ritual.close')).toEqual([])
    expect(m.events(m.today, 'boundary.approve')).toHaveLength(1)
  })

  it('pliku dnia nie da się zapisać: bez zatwierdzenia; dymek mówi, ile wyszło, a „Cofnij” cofa tę część', async () => {
    m.rd.edit = async (entries) => entries.map(() => ({ status: 'broken' }) as EditOutcome)
    await click('morning-approve')
    await until(() => toasts().some((t) => t.startsWith('Zapisano')), 'dymek części')
    expect(toasts()).toContain('Zapisano 2 z 4 odpowiedzi – reszta czeka')
    expect(m.events(m.today, 'boundary.approve')).toEqual([])
    expect(sessions().ny).toBeUndefined()
    await undoLast()
    expect(m.events(m.today, 'energy.checkin')).toEqual([])
    expect(m.events(m.yesterday, 'ritual.close')).toEqual([])
  })

  it('jeden z plików tego samego zapisu nie wszedł (sprawa „na dziś”): odpowiedzi dnia liczą się jako zapisane i „Cofnij” je cofa, zatwierdzenie czeka', async () => {
    const edit = m.rd.edit!
    m.rd.edit = async (entries) => {
      const own = entries.filter((e) => e.rel.startsWith('days/'))
      const out = await edit(own)
      return entries.map((e) => (own.includes(e) ? out[own.indexOf(e)]! : ({ status: 'broken' } as EditOutcome)))
    }
    await click('ask-session-ny-no')
    await click('deadline-today')
    await click('morning-approve')
    await saved()
    expect(toasts()).toContain('Zapisano 3 z 4 odpowiedzi – reszta czeka')
    expect(sessions().ny).toBe('no')
    expect(m.sprawa('umowa').list).toBe('inbox')
    expect(m.events(m.today, 'boundary.approve')).toEqual([])
    m.rd.edit = edit
    await undoLast()
    expect(sessions().ny).toBeUndefined()
    expect(m.events(m.today, 'energy.checkin')).toEqual([])
    expect(m.events(m.yesterday, 'ritual.close')).toEqual([])
  })

  it('„Cofnij”, gdy folder nie odpowiada: zostaje do powtórzenia i dokańcza to, czego nie cofnęło', async () => {
    await click('morning-approve')
    await saved()
    const undoClose = m.rd.undoClose!
    m.rd.undoClose = async () => Promise.reject(new Error('EBUSY'))
    expect(await undoLast()).toBe(UNDO_KEPT)
    // The approval and the answers are back, the day and the check-in wait for another try.
    expect(m.events(m.yesterday, 'ritual.close')).toHaveLength(1)
    expect(m.events(m.today, 'energy.checkin')).toHaveLength(1)
    m.rd.undoClose = undoClose
    await undoLast()
    expect(m.events(m.yesterday, 'ritual.close')).toEqual([])
    expect(m.events(m.today, 'energy.checkin')).toEqual([])
  })

  it('odpowiedź zmieniona po „Zatwierdź” zostaje: „Cofnij” cofa resztę i mówi, że część zostaje', async () => {
    await click('morning-approve')
    await saved()
    await m.rd.edit!([{ rel: `days/${m.today.slice(0, 4)}/${m.today}.json`, edits: [{ path: ['sessions', 'ny'], base: 'yes', value: 'no' }] }])
    await undoLast()
    expect(sessions().ny).toBe('no')
    expect(asked()['deadline:umowa']).toBe('skip')
    expect(toasts()).toContain(MORNING_PART_BACK)
    expect(m.events(m.today, 'energy.checkin')).toEqual([])
    expect(m.events(m.yesterday, 'ritual.close')).toEqual([])
  })
})

describe('poranek bez części spraw', () => {
  it('samo zatwierdzenie: dymek z godziną granicy i jedno „Cofnij”', async () => {
    m = await openMorning({ sessions: false, days: false, due: false })
    await until(() => rows().length === 1, 'sam check-in')
    await click('checkin-unfold')
    await click('checkin-skip')
    await until(() => toasts().includes(CHECKIN_SKIPPED_TEXT) && rows().length === 0, 'bez wierszy')
    expect(q('morning-state')!.textContent).toBe('do zatwierdzenia')
    await click('morning-approve')
    await until(() => toasts().some((t) => t.startsWith('Plan zatwierdzony · granica ')), 'dymek zatwierdzenia')
    await undoLast()
    expect(m.events(m.today, 'boundary.undo')).toHaveLength(1)
  })

  it('dzień bez bloków pracy: „Zatwierdź” zapisuje same odpowiedzi', async () => {
    m = await openMorning({ sessions: false, days: false, blocks: [] })
    await until(() => rows().length === 2, 'check-in i termin')
    expect(q('boundary')!.textContent).toContain('Dzień bez pracy')
    expect(q('morning-words')!.textContent).toBe('Zapisze: check-in jak zwykle, termin pominięty')
    await click('morning-approve')
    await saved()
    expect(toasts()).toEqual(['Zapisano 2 odpowiedzi'])
    expect(m.events(m.today, 'boundary.approve')).toEqual([])
    await until(() => q('morning-approve') == null, 'nic do zapisania')
  })
})
