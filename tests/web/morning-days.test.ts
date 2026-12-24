// @vitest-environment jsdom
/**
 * D1110 – the days not closed as rows of the morning plan's list, over the real data folder: a day whose end of work is confirmed has „jak zapisano” chosen,
 * one that ended by itself asks; „Wszystkie jak zapisano (N)” (D1074) chooses it on every day that asks; „Zatwierdź” closes them, the oldest first, and one
 * „Cofnij” opens them again; „Pomiń dni” hides them to the next day (B5, D563). A second click writes nothing more (D946); a day closed meanwhile elsewhere
 * is no error (D942).
 */
import { afterEach, describe, expect, it } from 'vitest'
import type { CloseResult } from '@shared/api'
import { CHOICE_EFFECTS } from '@renderer/features/ritual/choiceEffects'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'
import { click, openMorning, q, rows, toasts, undoLast, until, type Morning } from './morningFolder'

let m: Morning
const days = () => rows().filter((r) => r.startsWith('day:'))
const closes = (date: string) => m.events(date, 'ritual.close').map((e) => e.how)
const saved = () => until(() => toasts().some((t) => t.startsWith('Zapisano')), 'dymek zapisu')
const chip = (id: string) => q(id) as HTMLButtonElement
/** Both days ask: neither end of work is confirmed. */
const openAsking = async (o: Parameters<typeof openMorning>[0] = {}) => {
  m = await openMorning({ asked: true, sessions: false, due: false, ...o })
  await until(() => days().length === 2, 'dwa niezamknięte dni')
}

afterEach(async () => {
  await m.close()
  document.body.innerHTML = ''
})

describe('wiersze niezamkniętych dni', () => {
  it('potwierdzony koniec – godzina i „jak zapisano” zaznaczone; koniec z końca bloku – pytanie bez odpowiedzi, które „Zatwierdź” zostawia', async () => {
    m = await openMorning({ sessions: false, due: false })
    await until(() => days().length === 2, 'dwa niezamknięte dni')
    expect(days()).toEqual([`day:${m.before}=`, `day:${m.yesterday}=asWritten`])
    expect(q(`unclosed-${m.yesterday}`)!.textContent).toContain('Wczoraj: koniec pracy 17:40')
    expect(q(`unclosed-${m.before}`)!.textContent).toContain('koniec pracy 17:40?')
    expect(chip(`unclosed-aswritten-${m.yesterday}`).getAttribute('aria-pressed')).toBe('true')
    for (const c of ['aswritten', 'free', 'unknown']) expect(chip(`unclosed-${c}-${m.before}`).getAttribute('aria-pressed')).toBe('false')
    expect(q('morning-waits')!.textContent).toMatch(/^Bez odpowiedzi zostaje: .+koniec pracy 17:40\?$/)
    await click('morning-approve')
    await saved()
    expect(closes(m.yesterday)).toEqual(['asWritten'])
    expect(closes(m.before)).toEqual([])
    expect(m.events(m.today, 'boundary.approve')).toHaveLength(1)
  })

  it('co zmieni każdy wybór – w dymku jego przycisku (wszystkie, także „popraw”)', async () => {
    await openAsking()
    const title = (id: string) => chip(`${id}-${m.before}`).title
    expect([title('unclosed-aswritten'), title('unclosed-fix'), title('unclosed-free'), title('unclosed-unknown')]).toEqual([CHOICE_EFFECTS.asWritten, CHOICE_EFFECTS.fix, CHOICE_EFFECTS.free, CHOICE_EFFECTS.unknown])
  })

  it('kliknięcie odpowiedzi tylko ją zaznacza – dzień zamyka dopiero „Zatwierdź”; „popraw” otwiera rytuał tego dnia', async () => {
    await openAsking()
    await click(`unclosed-free-${m.before}`)
    expect(days()).toEqual([`day:${m.before}=free`, `day:${m.yesterday}=`])
    expect(closes(m.before)).toEqual([])
    await click(`unclosed-fix-${m.before}`)
    expect(useUi.getState()).toMatchObject({ page: 'today', day: m.before })
    expect(closes(m.before)).toEqual([])
  })

  it('„pracowałem do …” z wpisaną godziną: zapisuje odpowiedź rytuału i zamyka dzień; „Cofnij” cofa oba', async () => {
    m = await openMorning({ asked: true, sessions: false, due: false })
    await until(() => days().length === 2, 'dwa niezamknięte dni')
    await click(`unclosed-workedUntil-${m.yesterday}`)
    const field = () => q(`unclosed-time-${m.yesterday}`) as HTMLInputElement
    field().focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field(), '18:10')
    field().dispatchEvent(new Event('input', { bubbles: true }))
    await until(() => field().value === '18:10', 'wpisana godzina')
    field().blur()
    await until(() => q('morning-words')!.textContent!.includes('wczoraj: praca do 18:10'), 'słowa z godziną')
    await click('morning-approve')
    await saved()
    const kinds = () => m.events(m.yesterday, 'question.answer', 'work.end', 'ritual.close').map((e) => e.k)
    const written = kinds()
    expect(written).toContain('ritual.close')
    expect(written.length).toBeGreaterThan(1)
    await undoLast()
    expect(kinds()).toEqual([])
  })
})

describe('„Wszystkie jak zapisano (N)” (D1074)', () => {
  it('od dwóch dni bez odpowiedzi, z ich liczbą; jeden dzień albo wszystkie z odpowiedzią – bez przycisku', async () => {
    await openAsking()
    expect(q('unclosed-all-aswritten')!.textContent).toBe('Wszystkie jak zapisano (2)')
    await click(`unclosed-free-${m.before}`)
    await until(() => q('unclosed-all-aswritten') == null, 'jeden dzień bez odpowiedzi')
  })

  it('zaznacza „jak zapisano” we wszystkich, nic nie zapisuje; „Zatwierdź” zamyka od najstarszego, jeden dymek, jedno „Cofnij” dla wszystkich', async () => {
    await openAsking()
    const order: string[] = []
    const close = m.rd.closeDay!
    const undo = m.rd.undoClose!
    m.rd.closeDay = (date, how, o) => (order.push(date), close(date, how, o))
    m.rd.undoClose = (date, ids) => (order.push(`-${date}`), undo(date, ids))
    await click('unclosed-all-aswritten')
    expect(days()).toEqual([`day:${m.before}=asWritten`, `day:${m.yesterday}=asWritten`])
    expect(order).toEqual([])
    await click('morning-approve')
    await saved()
    expect(order).toEqual([m.before, m.yesterday])
    expect([closes(m.before), closes(m.yesterday)]).toEqual([['asWritten'], ['asWritten']])
    expect(toasts()).toEqual(['Zapisano 3 odpowiedzi'])
    await undoLast()
    expect(order).toEqual([m.before, m.yesterday, `-${m.yesterday}`, `-${m.before}`])
    expect([closes(m.before), closes(m.yesterday)]).toEqual([[], []])
    await until(() => days().length === 2, 'dni wróciły')
  })

  it('odmowa jednego dnia: powód w dymku, drugi zamknięty, plan zatwierdzony; „Cofnij” nie rusza dnia, którego klik nie zamknął', async () => {
    await openAsking()
    const undone: string[] = []
    const close = m.rd.closeDay!
    const undo = m.rd.undoClose!
    m.rd.closeDay = async (date, how, o) => (date === m.before ? ({ ok: false, why: 'dzień zamrożony', confirm: null, written: [] } as CloseResult) : close(date, how, o))
    m.rd.undoClose = (date, ids) => (undone.push(date), undo(date, ids))
    await click('unclosed-all-aswritten')
    await click('morning-approve')
    await saved()
    expect(toasts()).toEqual(['dzień zamrożony', 'Zapisano 2 z 3 odpowiedzi – reszta czeka'])
    expect(m.events(m.today, 'boundary.approve')).toHaveLength(1)
    await undoLast()
    expect(undone).toEqual([m.yesterday])
  })

  it('wywołanie, które rzuciło (folder niedostępny): mówi powód, nic dalej – ani drugiego dnia, ani granicy', async () => {
    await openAsking()
    const asked: string[] = []
    m.rd.closeDay = async (date) => (asked.push(date), Promise.reject(new Error('folder niedostępny')))
    await click('unclosed-all-aswritten')
    await click('morning-approve')
    await saved()
    expect(asked).toEqual([m.before])
    expect(toasts()).toEqual(['Nie zapisano: folder niedostępny', 'Zapisano 1 z 3 odpowiedzi – reszta czeka'])
    expect(m.events(m.today, 'boundary.approve')).toEqual([])
  })
})

describe('drugi klik i drugie urządzenie (D946, D942)', () => {
  it('„Zatwierdź” kliknięte dwa razy szybko: jedno zamknięcie, jeden check-in, jedno zatwierdzenie i jeden dymek; w czasie zapisu przyciski nie przyjmują', async () => {
    m = await openMorning({ sessions: false, due: false })
    await until(() => days().length === 2, 'dwa niezamknięte dni')
    let release: () => void = () => undefined
    const held = new Promise<void>((r) => (release = r))
    const checkin = m.rd.checkin!
    m.rd.checkin = async (day, a) => (await held, checkin(day, a))
    const button = chip('morning-approve')
    button.click()
    button.click()
    await until(() => chip('morning-approve').disabled, 'zajęte')
    expect(chip(`unclosed-free-${m.yesterday}`).disabled).toBe(true)
    chip(`unclosed-free-${m.yesterday}`).click()
    release()
    await saved()
    expect(closes(m.yesterday)).toEqual(['asWritten'])
    expect(m.events(m.today, 'energy.checkin')).toHaveLength(1)
    expect(m.events(m.today, 'boundary.approve')).toHaveLength(1)
    expect(toasts()).toEqual(['Zapisano 2 odpowiedzi'])
  })

  it('dzień zamknięty już na innym urządzeniu: żadnego błędu, nie liczy się, a „Cofnij” go nie otwiera', async () => {
    m = await openMorning({ sessions: false, due: false })
    await until(() => days().length === 2, 'dwa niezamknięte dni')
    const close = m.rd.closeDay!
    m.rd.closeDay = async (date, how, o) => {
      await close(date, 'free')
      return close(date, how, o)
    }
    await click('morning-approve')
    await saved()
    expect(toasts()).toEqual(['Zapisano 1 odpowiedź'])
    expect(useUi.getState().toasts.filter((t) => t.kind === 'error')).toEqual([])
    await undoLast()
    expect(closes(m.yesterday)).toEqual(['free'])
  })
})

describe('„Pomiń dni” (B5, D563)', () => {
  it('chowa wiersze do jutra – także po wyjściu z ekranu; „Zatwierdź” ich wtedy nie zamyka; następnego dnia wracają', async () => {
    await openAsking()
    await click('unclosed-skip')
    await until(() => days().length === 0, 'dni schowane')
    expect(useUi.getState().unclosedSkipped).toBe(m.today)
    await click('morning-approve')
    await saved()
    expect([closes(m.before), closes(m.yesterday)]).toEqual([[], []])
    // The click has ended (the card's buttons take a click again) – its own read of the data would put today back.
    await until(() => (q('worse-day') as HTMLButtonElement | null)?.disabled === false, 'koniec kliknięcia')
    // The next day: the mark is of the day before.
    useData.setState((s) => ({ view: s.view && { ...s.view, today: '2999-01-01' } }))
    await until(() => q('morning-steps') != null || q('morning-toggle') != null)
    if (!q('morning-steps')) await click('morning-toggle')
    await until(() => days().length === 2, 'dni wróciły')
  })
})

describe('stan listy, której nie da się odczytać (A6-09)', () => {
  it('nic nie wiadomo – powiedziane z „Spróbuj ponownie”; po próbie dni są', async () => {
    let broken = true
    m = await openMorning({
      sessions: false,
      due: false,
      wrap: (rd) => {
        const read = rd.unclosedDays!
        rd.unclosedDays = async () => (broken ? Promise.reject(new Error('EBUSY')) : read())
      }
    })
    await until(() => q('unclosed-failed') != null, 'powiedziane')
    expect(days()).toEqual([])
    broken = false
    q('unclosed-failed')!.querySelector('button')!.click()
    await until(() => days().length === 2, 'dni po próbie')
    expect(q('unclosed-failed')).toBeNull()
  })
})
