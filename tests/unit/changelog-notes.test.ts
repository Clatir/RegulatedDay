// „Co nowego” on the phone (D829): one version's section of CHANGELOG.md, and the key of a version warning (D826).
import { describe, expect, it } from 'vitest'
import { notesDue, notesSeenAt, releases, versionNotes } from '../../src/shared/changelogNotes'
import { configFrom } from '../../src/shared/config'
import { versionWarningKey, type PhoneVersionWarning } from '../../src/shared/phoneVersion'

const LOG = ['# Changelog', '', '## 1.47.0', 'Pierwsza linia.', '', '- punkt A', '- punkt B', '', '## 1.4.0', 'Stara wersja.', '', '## 1.3.0', 'Najstarsza.', ''].join('\n')

describe('versionNotes (D829)', () => {
  it('daje sekcję tej wersji bez nagłówka, do następnego „## ”', () => {
    expect(versionNotes(LOG, '1.47.0')).toBe('Pierwsza linia.\n\n- punkt A\n- punkt B')
    expect(versionNotes(LOG, '1.3.0')).toBe('Najstarsza.')
  })

  it('wersja jest dopasowana w całości: 1.4 nie bierze sekcji 1.47.0 ani odwrotnie', () => {
    expect(versionNotes(LOG, '1.4.0')).toBe('Stara wersja.')
    expect(versionNotes(LOG, '1.4')).toBe('')
    expect(versionNotes(LOG, '1.47')).toBe('')
  })

  it('brak sekcji, pusty plik i końce wierszy CRLF', () => {
    expect(versionNotes(LOG, '9.9.9')).toBe('')
    expect(versionNotes('', '1.0.0')).toBe('')
    expect(versionNotes('## 1.0.0\r\nTekst.\r\n\r\n## 0.9.0\r\nInny.\r\n', '1.0.0')).toBe('Tekst.')
  })
})

describe('„Co nowego” do „×” (D1099)', () => {
  it('lista wydań z pliku, w jego kolejności', () => {
    expect(releases(LOG).map((r) => r.version)).toEqual(['1.47.0', '1.4.0', '1.3.0'])
    expect(releases(LOG)[1]).toEqual({ version: '1.4.0', text: 'Stara wersja.' })
  })

  it('linia czeka, póki wersja jest nowsza niż ta, przy której zamknięto (zanim cokolwiek zapisano – ostatnio uruchomiona)', () => {
    expect(notesDue({ notesSeen: null, lastRunVersion: '1.70.0' }, '1.71.0')).toBe(true)
    // Not closed, the app started again: `lastRunVersion` is the new one already, the closed one is not.
    expect(notesDue({ notesSeen: '1.70.0', lastRunVersion: '1.71.0' }, '1.71.0')).toBe(true)
    expect(notesDue({ notesSeen: '1.71.0', lastRunVersion: '1.71.0' }, '1.71.0')).toBe(false)
    expect(notesDue({ notesSeen: null, lastRunVersion: null }, '1.71.0')).toBe(false)
    expect(notesDue({ notesSeen: null, lastRunVersion: '1.72.0' }, '1.71.0')).toBe(false)
    expect(notesSeenAt({ notesSeen: null, lastRunVersion: null }, '1.71.0')).toBe('1.71.0')
    expect(notesSeenAt({ notesSeen: null, lastRunVersion: '1.70.0' }, '1.71.0')).toBe('1.70.0')
  })

  it('zamknięcie zostaje w config.json tego komputera', () => {
    expect(configFrom({ updates: { notesSeen: '1.71.0' } }).updates.notesSeen).toBe('1.71.0')
    expect(configFrom({ updates: {} }).updates.notesSeen).toBeNull()
  })
})

describe('versionWarningKey (D826)', () => {
  const newer: PhoneVersionWarning = { kind: 'newer', name: 'PC-DOM', appVersion: '1.49.0', text: 'x' }

  it('ten sam komunikat o tej samej parze wersji – ten sam klucz, niezależnie od tekstu', () => {
    expect(versionWarningKey(newer, '1.48.0')).toBe(versionWarningKey({ ...newer, text: 'inny tekst' }, '1.48.0'))
  })

  it('inny komputer, inna wersja PC, inna wersja telefonu albo inny rodzaj – inny klucz', () => {
    const base = versionWarningKey(newer, '1.48.0')
    expect(versionWarningKey({ ...newer, name: 'PC-PRACA' }, '1.48.0')).not.toBe(base)
    expect(versionWarningKey({ ...newer, appVersion: '1.50.0' }, '1.48.0')).not.toBe(base)
    expect(versionWarningKey(newer, '1.48.1')).not.toBe(base)
    expect(versionWarningKey({ ...newer, kind: 'old' }, '1.48.0')).not.toBe(base)
  })
})
