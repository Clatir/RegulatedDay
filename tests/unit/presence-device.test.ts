/**
 * The phone in the data folder (D800, D809, T4001): the presence names its device (none – a PC, older files), a phone off the
 * foreground counts as closed for the rules of computers (D805), the window names it „iPhone”, its id and its conflict copies are
 * recognised like a PC's.
 */
import { describe, expect, it } from 'vitest'
import { classify, isConflictSuffix, paths } from '@shared/data/paths'
import { countsClosed, deviceName, deviceOf, presenceFile, presenceFrom, recorderChoices, type Presence } from '@shared/sync/presence'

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
})
