// @vitest-environment jsdom
/**
 * The first check-in in the morning plan's list (D521, D1068, D1108): one row „Jak się czujesz? · jak zwykle · krótko spałem · pytania ▸” with „jak zwykle”
 * chosen; „pytania ▸” unfolds the eight questions in place, two per pool – the body's („Ciało jest ciężkie, bolą mięśnie?”, „Spałem niespokojnie?”) after those
 * of the senses – each no / a little / yes. „Zatwierdź” saves the answers as they stand (no „Zapisz” of the check-in): the row „jak zwykle” writes what the
 * questions write at eight „nie”. „Pomiń pytania dziś” leaves it out at once.
 */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi, TimerIn, TimerResult } from '@shared/api'
import { checkinPools, USUAL_ANSWERS } from '@shared/engine/checkin'
import { checkinSkipId } from '@shared/engine/reminders'
import { checkinOpen } from '@renderer/features/today/checkinLogic'
import { skipCheckinDay } from '@renderer/features/today/dayActions'
import { skipCheckin, useUi } from '@renderer/store/ui'
import { block, Scenario } from '../unit/engine/dsl'
import { chosen, morningCard, morningModel, stubMorning } from './morningCard'

const DAY = '2026-11-18'
const NEXT = '2026-11-19'
let root: Root | null = null
let host: HTMLElement | null = null
/** The check-ins the window sent: the day and its answers by pools. */
let sent: unknown[][] = []
/** The clicks of the timer's API („Pomiń”, „mniej pytań”). */
let clicks: TimerIn[] = []
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
const stub = (o: Partial<RdApi> = {}) =>
  stubMorning(DAY, {
    checkin: async (day, answers) => (sent.push([day, answers]), { ok: true, why: null, written: ['pcw-1'] }),
    timer: async (c: TimerIn) => (clicks.push(c), { ok: true, why: null, confirm: null }),
    ...o
  } as Partial<RdApi>)
beforeEach(() => {
  sent = []
  clicks = []
  stub()
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
})
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))))
/** The card of `date` with its check-in to do (`checkinAt` – done); `unfolded` – „pytania ▸” clicked. */
async function show(date = DAY, unfolded = true, checkinAt: number | null = null) {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await draw(date, checkinAt)
  if (unfolded && q('checkin-unfold')?.getAttribute('aria-pressed') !== 'true') await act(async () => q('checkin-unfold')!.click())
}
const draw = async (date: string, checkinAt: number | null) => {
  const s = new Scenario({ date, plan: [block({ id: 'a', cat: 'analiza', at: '08:00', min: 60 })] })
  await act(async () => root!.render(morningCard(morningModel(s, date, '07:00', { checkinAt }))))
}
/** The screen left (another page) and come back. */
async function leaveAndBack(date = DAY, unfolded = false, checkinAt: number | null = null) {
  act(() => root!.unmount())
  host!.remove()
  await show(date, unfolded, checkinAt)
}
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const questions = () => [...(q('checkin-questions')?.querySelectorAll('[role="radiogroup"]') ?? [])]
const picked = () => questions().map((g) => g.querySelector('[aria-checked="true"]')!.textContent)
const pick = (i: number, label: string) => act(async () => [...q(`checkin-${i}`)!.querySelectorAll<HTMLElement>('[role="radio"]')].find((b) => b.textContent === label)!.click())
const click = (id: string) => act(async () => q(id)!.click())
const approve = async () => {
  await click('morning-approve')
  await settle()
}

describe('check-in o ciało (D521)', () => {
  it('osiem pytań, dwa ostatnie o ciało – po pytaniach o bodźce', async () => {
    await show()
    expect(questions().map((g) => g.getAttribute('aria-label'))).toEqual([
      'Trudno zebrać myśli?',
      'Spałem krócej niż zwykle?',
      'Drażnią mnie pytania i rozmowy?',
      'Wczoraj było dużo kontaktu z ludźmi?',
      'Potrzebuję ciemnych okularów?',
      'Potrzebuję zatyczek?',
      'Ciało jest ciężkie, bolą mięśnie?',
      'Spałem niespokojnie?'
    ])
    expect(q('checkin-7')).not.toBeNull()
    expect(q('checkin-8')).toBeNull()
  })

  it('odpowiedzi o ciało idą do check-inu jako pula „body”, pozostałe pule bez zmian', async () => {
    await show()
    await pick(6, 'tak')
    await pick(7, 'trochę')
    await pick(1, 'trochę')
    expect(sent).toEqual([])
    expect(q('morning-words')!.textContent).toContain('check-in z pytań')
    await approve()
    expect(sent).toEqual([[DAY, { head: [0, 1], emotions: [0, 0], senses: [0, 0], body: [2, 1] }]])
  })

  it('wynik na żywo mówi też o ciele', async () => {
    await show()
    expect(host!.textContent).toMatch(/Wynik: głowa \d+ · emocje \d+ · bodźce \d+ · ciało \d+/)
  })

  it('„mniej pytań” nadal tylko przy „Drażnią mnie pytania” (trzecie pytanie); zaznaczone włącza się z „Zatwierdź”', async () => {
    await show()
    await pick(6, 'tak')
    expect(q('checkin-fewer')).toBeNull()
    await pick(2, 'tak')
    expect(q('checkin-fewer')!.getAttribute('aria-pressed')).toBe('false')
    await click('checkin-fewer')
    expect(q('checkin-fewer')!.getAttribute('aria-pressed')).toBe('true')
    expect(clicks).toEqual([])
    await approve()
    expect(clicks).toEqual([{ a: 'fewer', day: DAY }])
  })
})

describe('wiersz „Jak się czujesz?” (D1068, D1108)', () => {
  it('stoi z zaznaczonym „jak zwykle”, bez pytań, bez własnego „Zapisz”', async () => {
    await show(DAY, false)
    expect(q('checkin')!.textContent).toBe('Jak się czujesz?jak zwyklekrótko spałempytania ▸')
    expect(['checkin-usual', 'checkin-short', 'checkin-unfold'].map((id) => q(id)!.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false'])
    expect(questions()).toHaveLength(0)
    expect(q('checkin-save')).toBeNull()
    expect(q('checkin-skip')).toBeNull()
  })

  it('„Zatwierdź” bez zmian pisze ośmiu „nie” – to samo, co pytania przy ośmiu „nie”', async () => {
    await show(DAY, false)
    await approve()
    expect(sent).toEqual([[DAY, USUAL_ANSWERS]])
    await leaveAndBack(NEXT, true)
    await approve()
    expect(sent[1]).toEqual([NEXT, checkinPools([0, 0, 0, 0, 0, 0, 0, 0])])
    expect(sent[1]![1]).toEqual(USUAL_ANSWERS)
  })

  it('„krótko spałem” – „tak” przy „Spałem krócej niż zwykle?”, reszta „nie”', async () => {
    await show(DAY, false)
    await click('checkin-short')
    expect(sent).toEqual([])
    await approve()
    expect(sent).toEqual([[DAY, { head: [0, 2], emotions: [0, 0], senses: [0, 0], body: [0, 0] }]])
  })

  it('„pytania ▸” rozwija osiem pytań w wierszu z „Pomiń pytania dziś”; zostaje rozwinięte po powrocie na ekran tego dnia', async () => {
    await show(DAY, false)
    await click('checkin-unfold')
    expect(chosen(DAY)).toEqual({ checkin: 'ask' })
    expect(questions()).toHaveLength(8)
    expect(q('checkin-skip')!.textContent).toBe('Pomiń pytania dziś')
    await leaveAndBack()
    expect(questions()).toHaveLength(8)
    // Another day starts with the row.
    await leaveAndBack(NEXT)
    expect(questions()).toHaveLength(0)
    expect(q('checkin-usual')!.getAttribute('aria-pressed')).toBe('true')
  })

  it('wróć do „jak zwykle” po pytaniach: pytania znikają, a „Zatwierdź” pisze „jak zwykle” (zaznaczenia pytań zostają do ponownego „pytania ▸”)', async () => {
    await show()
    await pick(0, 'tak')
    await click('checkin-usual')
    expect(questions()).toHaveLength(0)
    await click('checkin-unfold')
    expect(picked()[0]).toBe('tak')
    await click('checkin-usual')
    await approve()
    expect(sent).toEqual([[DAY, USUAL_ANSWERS]])
  })
})

describe('check-in przy zmianie ekranu (B5, D563)', () => {
  it('wpisane odpowiedzi zostają po wyjściu na inny ekran i powrocie tego samego dnia', async () => {
    await show()
    await pick(0, 'tak')
    await pick(5, 'trochę')
    await leaveAndBack()
    expect(picked()).toEqual(['tak', 'nie', 'nie', 'nie', 'nie', 'trochę', 'nie', 'nie'])
  })

  it('inny dzień zaczyna od czysta', async () => {
    await show()
    await pick(0, 'tak')
    await leaveAndBack(NEXT, true)
    expect(picked()).toEqual(Array(8).fill('nie'))
  })

  it('gdy dzień ma już check-in, odpowiedzi nie wracają (następny – po „Cofnij” albo jutro – zaczyna od wiersza)', async () => {
    await show()
    await pick(0, 'tak')
    await draw(DAY, 1)
    expect(q('checkin')).toBeNull()
    expect(useUi.getState().checkinAnswers).toBeNull()
    await leaveAndBack()
    expect(questions()).toHaveLength(0)
    await click('checkin-unfold')
    expect(picked()).toEqual(Array(8).fill('nie'))
  })

  it('„Pomiń” zostaje na dzień: ten dzień nie pokazuje check-inu, inny tak', () => {
    expect(checkinOpen(true, null, '2026-11-18')).toBe(true)
    skipCheckin('2026-11-18')
    const skipped = useUi.getState().checkinSkipped
    expect(checkinOpen(true, skipped, '2026-11-18')).toBe(false)
    expect(checkinOpen(true, skipped, '2026-11-19')).toBe(true)
    expect(checkinOpen(false, null, '2026-11-18')).toBe(false)
  })

  describe('„Pomiń” w logu dnia (UX13)', () => {
    let answer: TimerResult | Error = { ok: true, why: null, confirm: null }
    beforeEach(() => {
      answer = { ok: true, why: null, confirm: null }
      stub({
        timer: async (click: TimerIn) => {
          clicks.push(click)
          if (answer instanceof Error) throw answer
          return answer
        }
      })
    })

    const mark = (date: string): TimerIn => ({ a: 'mark', question: checkinSkipId(date), answer: 'skip', day: date })

    it('„Pomiń pytania dziś” woła `skipCheckinDay`: wiersz znika od razu (D72), `mark` z `checkinSkipId` idzie w tle, check-in się nie zapisuje', async () => {
      let release: (r: TimerResult) => void = () => undefined
      stub({
        timer: (click: TimerIn) => {
          clicks.push(click)
          return new Promise<TimerResult>((ok) => (release = ok))
        }
      })
      await show()
      await click('checkin-skip')
      // Skipped before the log answers.
      expect(useUi.getState().checkinSkipped).toBe(DAY)
      expect(q('checkin')).toBeNull()
      expect(clicks).toEqual([mark(DAY)])
      await act(async () => release({ ok: true, why: null, confirm: null }))
      await approve()
      expect(sent).toEqual([])
    })

    it('zapisane: dymek „Pominięto pytania o objawy.” z „Cofnij” – `unmark` w logu i check-in znów w oknie', async () => {
      expect(await skipCheckinDay('2026-11-18')).toBe(true)
      const t = useUi.getState().toasts
      expect(t.map((x) => [x.kind, x.text, x.action?.label])).toEqual([['info', 'Pominięto pytania o objawy.', 'Cofnij']])
      await act(async () => void (await t[0]!.action!.run()))
      expect(clicks).toEqual([mark('2026-11-18'), { a: 'unmark', question: checkinSkipId('2026-11-18'), day: '2026-11-18' }])
      expect(useUi.getState().checkinSkipped).toBeNull()
    })

    it('odmowa zapisu: check-in i tak pominięty w oknie, tylko dymek; zapisany już gdzie indziej (`answered`) – bez dymku', async () => {
      const refused = 'Nie zapisano pominięcia – przypomnienie może jeszcze wrócić.'
      answer = { ok: false, why: 'nie wszystkie logi dnia są teraz czytelne – spróbuj za chwilę', confirm: null }
      expect(await skipCheckinDay('2026-11-18')).toBe(false)
      expect(useUi.getState().checkinSkipped).toBe('2026-11-18')
      expect(useUi.getState().toasts.map((x) => [x.kind, x.text, x.action])).toEqual([['error', refused, undefined]])
      // The IPC throws (no data folder open): the same words, never „Error invoking remote method”.
      useUi.setState({ toasts: [], checkinSkipped: null })
      answer = new Error("Error invoking remote method 'rd:timer': Error: brak folderu danych")
      expect(await skipCheckinDay('2026-11-19')).toBe(false)
      expect(useUi.getState().checkinSkipped).toBe('2026-11-19')
      expect(useUi.getState().toasts.map((x) => x.text)).toEqual([refused])
      useUi.setState({ toasts: [] })
      answer = { ok: false, why: 'już odpowiedziane', confirm: null, code: 'answered' }
      expect(await skipCheckinDay('2026-11-20')).toBe(true)
      expect(useUi.getState().toasts).toEqual([])
    })

    it('`checkinOpen` czyta „Pomiń” z faktów dnia: po restarcie okna i na innym komputerze nie pyta ponownie', () => {
      expect(checkinOpen(true, null, '2026-11-18', true)).toBe(false)
      expect(checkinOpen(true, null, '2026-11-18', false)).toBe(true)
    })

    it('w czasie zapisu „Zatwierdź” odpowiedzi i „Pomiń pytania dziś” są nieczynne; odmowa – znów czynne', async () => {
      let saved: (v: { ok: boolean; why: string | null; written: string[] }) => void = () => undefined
      stub({ timer: async (c: TimerIn) => (clicks.push(c), { ok: true, why: null, confirm: null }), checkin: () => new Promise((ok) => (saved = ok as typeof saved)) } as Partial<RdApi>)
      await show()
      await click('morning-approve')
      const all = () => [q('checkin-skip'), q('checkin-usual'), q('morning-approve'), ...questions()[0]!.querySelectorAll('button')].map((b) => (b as HTMLButtonElement).disabled)
      expect(all()).toEqual([true, true, true, true, true, true])
      await click('checkin-skip')
      expect(clicks).toEqual([])
      await act(async () => saved({ ok: false, why: 'folder nie odpowiada', written: [] }))
      await settle()
      expect(all()).toEqual([false, false, false, false, false, false])
      expect(useUi.getState().toasts.map((t) => t.text)).toEqual(['Nie zapisano: folder nie odpowiada'])
    })
  })
})
