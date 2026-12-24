// @vitest-environment jsdom
/**
 * D1111 on the card over the real data folder: the setting on, the first block of work begun with no answer – the leader accepts „jak zwykle” and the card says so
 * („check-in przyjęty” in the header, „Check-in przyjęty: jak zwykle · Zmień” on its row – no decision, nothing to write). „Zmień” unfolds the questions, and
 * „Zatwierdź” writes your answer in the place of the accepted one; its „Cofnij” brings the accepted one back. What you had ticked before the acceptance stays.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { checkinPools } from '@shared/engine/checkin'
import { click, openMorning, q, rows, toasts, undoLast, until, type Morning } from './morningFolder'

let m: Morning | null = null
/** How far the test moved the clocks: the app counts its time by the monotonic one too (`service.ts`). */
let ahead = 0
const real = performance.now.bind(performance)
beforeEach(() => {
  ahead = 0
  vi.spyOn(performance, 'now').mockImplementation(() => real() + ahead)
})
afterEach(async () => {
  await m?.close()
  m = null
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

/** The morning at 10:00 with nothing of the plan to decide besides the check-in; the setting on. */
const open = (o: Parameters<typeof openMorning>[0] = {}) =>
  openMorning({
    hour: 10 * 60,
    days: false,
    due: false,
    sessions: false,
    prepare: (dir) => {
      const rd = join(dir, 'rd.json')
      const raw = JSON.parse(readFileSync(rd, 'utf8')) as Record<string, unknown>
      writeFileSync(rd, JSON.stringify({ ...raw, general: { ...(raw.general as object), checkinAuto: true } }))
    },
    ...o
  })
/** The first block of work begun by the window's click and the app's checks until the leader accepted the check-in. */
async function work(x: Morning): Promise<void> {
  expect((await x.rd.timer!({ a: 'start', block: 'raport' })).ok).toBe(true)
  for (let i = 0; i < 12 && !x.events(x.today, 'energy.checkinAuto').length; i++) {
    vi.setSystemTime(Date.now() + 60_000)
    ahead += 60_000
    await x.hub.service!.tick()
  }
  expect(x.events(x.today, 'energy.checkinAuto')).toHaveLength(1)
  await until(() => x.model?.energy.accepted === true, 'przyjęty check-in w oknie')
}
const head = () => q('morning-state')?.textContent
const checked = (i: number) => q(`checkin-${i}`)!.querySelector('[aria-checked="true"]')!.textContent

describe('karta z przyjętym check-inem (D1111)', () => {
  it('nagłówek i wiersz mówią, co przyjęto; „Zmień” → pytania → „Zatwierdź” zapisuje Twoją odpowiedź; „Cofnij” przywraca przyjętą', async () => {
    m = await open()
    const x = m
    await until(() => rows().length === 1, 'wiersz check-inu')
    expect(rows()).toEqual(['checkin=usual'])
    await work(x)
    await until(() => /check-in przyjęty/.test(head() ?? ''), 'nagłówek')
    expect(head()).toBe('zatwierdzony sam · check-in przyjęty')
    if (!q('morning-rows')) await click('morning-toggle')
    await until(() => rows().length === 1, 'wiersz przyjętego')
    expect(rows()).toEqual(['checkin='])
    const row = document.querySelector('[data-morning-row="checkin"]')!
    expect(row.textContent).toContain('Check-in przyjęty: jak zwykle')
    expect([...row.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Zmień'])
    // Nothing of it goes in by itself.
    expect(q('morning-words')?.textContent ?? '').not.toContain('check-in')
    await click('checkin-unfold')
    await until(() => q('checkin-questions') != null, 'pytania')
    expect(q('checkin-skip')).toBeNull()
    ;[...q('checkin-0')!.querySelectorAll<HTMLElement>('[role="radio"]')].find((b) => b.textContent === 'tak')!.click()
    await until(() => checked(0) === 'tak', 'odpowiedź')
    await click('morning-approve')
    await until(() => x.events(x.today, 'energy.checkin').length === 1, 'check-in')
    expect(x.events(x.today, 'energy.checkin')[0]!.answers).toEqual(checkinPools([2, 0, 0, 0, 0, 0, 0, 0]))
    await until(() => x.model?.energy.accepted === undefined && toasts().some((t) => /^Zapisano/.test(t)), 'Twoja odpowiedź w oknie')
    expect(head()).not.toContain('przyjęty')
    await undoLast()
    await until(() => x.model?.energy.accepted === true, 'znów przyjęty')
    expect(x.events(x.today, 'energy.checkin')).toEqual([])
  })

  it('„krótko spałem” zaznaczone, zanim zaczęła się praca, nie ginie: karta trzyma je jako odpowiedź do zapisania', async () => {
    m = await open()
    const x = m
    await until(() => rows().length === 1, 'wiersz check-inu')
    await click('checkin-short')
    await until(() => rows()[0] === 'checkin=short', 'krótko spałem')
    await work(x)
    if (!q('morning-rows')) await click('morning-toggle')
    await until(() => q('checkin-questions') != null, 'pytania otwarte')
    expect(checked(1)).toBe('tak')
    await click('morning-approve')
    await until(() => x.events(x.today, 'energy.checkin').length === 1, 'check-in')
    expect(x.events(x.today, 'energy.checkin')[0]!.answers).toEqual(checkinPools([0, 2, 0, 0, 0, 0, 0, 0]))
  })
})
