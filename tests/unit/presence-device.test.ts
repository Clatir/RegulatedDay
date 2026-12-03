/**
 * The phone in the data folder (D800, D809, T4001): the presence names its device (none – a PC, older files), a phone off the
 * foreground counts as closed for the rules of computers (D805), the window names it „iPhone”, its id and its conflict copies are
 * recognised like a PC's.
 */
import { describe, expect, it } from 'vitest'
import { PHONE_COPY_MARK, classify, isConflictSuffix, isPhoneCopy, paths } from '@shared/data/paths'
import { freezeDecision } from '@shared/engine/freeze'
import { countsClosed, deviceName, deviceOf, presenceFile, presenceFrom, recorderChoices, type Presence } from '@shared/sync/presence'
import { dayEnd, dayStart } from '@shared/time/day'

const H = 3_600_000

const raw = (o: Record<string, unknown> = {}) => ({ format: 1, computer: 'pca', name: 'PC A', appVersion: '1.47.0', state: 'used', writtenAt: 1_000, ...o })

describe('urządzenie w obecności (T4001)', () => {
  it('plik bez pola to PC (starsze wersje); „phone” to telefon; nic innego', () => {
    expect(presenceFrom(raw())?.device).toBe('pc')
    expect(presenceFrom(raw({ computer: 'iphone-a1b2c3', device: 'phone' }))?.device).toBe('phone')
    expect(presenceFrom(raw({ device: 'PHONE' }))?.device).toBe('pc')
    expect(presenceFrom(raw({ device: 'tablet' }))?.device).toBe('pc')
    expect(presenceFrom(raw({ device: 1 }))?.device).toBe('pc')
  })

  it('deviceOf: bez pola – PC', () => {
    expect(deviceOf({})).toBe('pc')
    expect(deviceOf({ device: 'phone' })).toBe('phone')
  })

  it('telefon poza pierwszym planem liczy się jak zamknięty; PC tylko przy „zamknięty” (D805)', () => {
    const p = (state: Presence['state'], device?: 'pc' | 'phone') => countsClosed({ state, ...(device ? { device } : {}) })
    expect(p('used', 'phone')).toBe(false)
    for (const s of ['idle', 'disconnect', 'fewer', 'closed'] as const) expect(p(s, 'phone')).toBe(true)
    for (const s of ['used', 'idle', 'disconnect', 'fewer'] as const) {
      expect(p(s, 'pc')).toBe(false)
      expect(p(s)).toBe(false)
    }
    expect(p('closed', 'pc')).toBe(true)
  })

  it('w oknie telefon to „iPhone”, PC – jego nazwa (bez nazwy – identyfikator)', () => {
    expect(deviceName({ name: 'iPhone Testowy', computer: 'iphone-a1b2c3', device: 'phone' })).toBe('iPhone')
    expect(deviceName({ name: 'PC A', computer: 'pca' })).toBe('PC A')
    expect(deviceName({ name: '', computer: 'pca', device: 'pc' })).toBe('pca')
  })
})

describe('obecność telefonu w pliku – PC sprzed obsługi telefonu nie widzi w niej obecności (T4021)', () => {
  const own = (o: Partial<Presence> = {}): Presence => ({ ...presenceFrom(raw({ computer: 'iphone-a1b2c3', name: 'iPhone', device: 'phone' }))!, lastPresence: 5_000, ...o })

  it('telefon zapisuje czas pierwszego planu w „phonePresence”, „lastPresence” zostaje puste; PC – bez zmian', () => {
    expect(presenceFile(own())).toMatchObject({ device: 'phone', lastPresence: null, phonePresence: 5_000 })
    const pc = presenceFile(own({ computer: 'pca', device: 'pc' }))
    expect(pc).toMatchObject({ device: 'pc', lastPresence: 5_000 })
    expect(pc).not.toHaveProperty('phonePresence')
  })

  it('nowy odczyt bierze obecność telefonu z „phonePresence” (zapis i odczyt w obie strony); stary odczyt (bez „device”) – brak obecności', () => {
    const file = JSON.parse(JSON.stringify(presenceFile(own()))) as Record<string, unknown>
    expect(presenceFrom(file)).toMatchObject({ device: 'phone', lastPresence: 5_000 })
    expect(presenceFrom({ ...file, phonePresence: null })?.lastPresence).toBeNull()
    // A PC's file never has it: its „lastPresence” as ever.
    expect(presenceFrom(raw({ lastPresence: 7_000, phonePresence: 9_000 }))?.lastPresence).toBe(7_000)
    // As a version before the phone reads it: a PC's file without a presence.
    const asOld = { ...file }
    delete asOld.device
    expect(presenceFrom(asOld)?.lastPresence).toBeNull()
  })

  it('PC sprzed obsługi telefonu widzi w „lastUse” czas pierwszego planu – zamrażanie czeka na ostatnie zdarzenie telefonu, nie zamraża bez niego (T4032)', () => {
    const date = '2026-12-02'
    const end = dayEnd(date)
    // On the foreground that afternoon, then off it (its file before the day's end); its last event of the day (9) not visible yet.
    const at = dayStart(date) + 10 * H
    const file = JSON.parse(JSON.stringify(presenceFile(own({ lastPresence: at, state: 'idle', writtenAt: at + 60_000, lastEvents: { [date]: 9 } })))) as Record<string, unknown>
    expect(file).toMatchObject({ lastPresence: null, phonePresence: at, lastUse: at })
    // The new reading: in memory as the phone keeps it – no use of a computer (D809).
    expect(presenceFrom(file)).toMatchObject({ device: 'phone', lastPresence: at, lastUse: null })
    // A PC's file as ever.
    expect(presenceFile(own({ computer: 'pca', device: 'pc', lastUse: 3_000 }))).toMatchObject({ lastPresence: 5_000, lastUse: 3_000 })
    // As a version before the phone reads it: a PC's presence, which its rules of freezing (the same as these for a PC – `countsClosed` only
    // „closed”, no `phoneSilent`) take for seen that day – waited for, never left out as one last seen before the day began.
    const asOld = { ...file }
    delete asOld.device
    const old = presenceFrom(asOld)!
    expect(old).toMatchObject({ device: 'pc', lastPresence: null, lastUse: at })
    const self = { id: 'pca', self: true, presence: null, visibleLast: 40 }
    const decision = freezeDecision({ date, now: end + 30 * H, mayFreeze: true, openedAt: end + 4 * H, filesQuiet: true, computers: [self, { id: 'iphone-a1b2c3', self: false, presence: old, visibleLast: 5 }] })
    expect(decision).toMatchObject({ freeze: false, why: 'czeka na zapisy: iphone-a1b2c3' })
  })
})

describe('„Komputer nagrywający” bez telefonu (D816)', () => {
  const list = [
    { id: 'pca', name: 'PC A', device: 'pc' as const },
    { id: 'iphone-a1b2c3', name: 'iPhone', device: 'phone' as const },
    { id: 'old', name: 'Stary' }
  ]
  it('tylko PC (także bez pola urządzenia); telefon już wybrany zostaje widoczny', () => {
    expect(recorderChoices(list, null).map((c) => c.id)).toEqual(['pca', 'old'])
    expect(recorderChoices(list, 'pca').map((c) => c.id)).toEqual(['pca', 'old'])
    expect(recorderChoices(list, 'iphone-a1b2c3').map((c) => c.id)).toEqual(['pca', 'iphone-a1b2c3', 'old'])
  })
})

describe('pliki telefonu w folderze (T4001)', () => {
  it('obecność i log telefonu to jego własne pliki, nie kopie konfliktowe', () => {
    expect(classify(paths.presence('iphone-a1b2c3'))).toMatchObject({ kind: 'presence', conflict: false, computer: 'iphone-a1b2c3' })
    expect(classify(paths.log('2026-12-02', 'iphone-a1b2c3'))).toMatchObject({ kind: 'log', conflict: false, computer: 'iphone-a1b2c3', date: '2026-12-02' })
  })

  it('kopia konfliktowa z telefonu „-IPHONE-<RRRRMMDDTHHMMSS>” jest rozpoznana jak kopia OneDrive', () => {
    expect(isConflictSuffix('-IPHONE-20261202T101010')).toBe(true)
    expect(classify('days/2026/2026-12-02-IPHONE-20261202T101010.json')).toMatchObject({ kind: 'day', conflict: true, canonical: paths.day('2026-12-02') })
    expect(classify('rd-IPHONE-20261202T101010.json')).toMatchObject({ kind: 'settings', conflict: true, canonical: paths.settings })
    expect(classify('templates/zwykly-IPHONE-20261202T101010.json')).toMatchObject({ kind: 'template', conflict: true, canonical: paths.record('template', 'zwykly') })
    expect(classify('log/2026/2026-12-02/pca-IPHONE-20261202T101010.jsonl')).toMatchObject({ kind: 'log', conflict: true, canonical: paths.log('2026-12-02', 'pca') })
  })

  it('isPhoneCopy (D836, T4480): tylko kopia telefonu – znacznik z czasem (i numerem drugiej kopii tej sekundy); kopia OneDrive komputera i sam plik – nie', () => {
    expect(PHONE_COPY_MARK).toBe('IPHONE')
    for (const rel of ['requests/r1-IPHONE-20261202T101010.json', 'requests/r1-IPHONE-20261202T101010-2.json', 'rd-IPHONE-20261202T101010.json', 'days/2026/2026-12-02-IPHONE-20261202T101010.json', 'templates/szablon-sobota-IPHONE-20261202T101010.json']) {
      expect(isPhoneCopy(rel), rel).toBe(true)
    }
    // A computer named „IPHONE” (OneDrive's suffix without the time), other copies, the file itself, a path of no record.
    for (const rel of ['requests/r1-IPHONE.json', 'requests/r1-DESKTOP-ABC.json', 'requests/r1 (1).json', 'rd-DESKTOP-B.json', 'requests/r1.json', 'rd.json', 'requests/r1-IPHONE-2026.json', 'notatki-IPHONE-20261202T101010.json']) {
      expect(isPhoneCopy(rel), rel).toBe(false)
    }
  })
})
