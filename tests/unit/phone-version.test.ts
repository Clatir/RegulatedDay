// The phone's warnings of versions (D810, D815): a newer version elsewhere – update the phone; a computer present from before
// the phone was understood (1.48.0) – update the computer. Only warnings – the phone saves on.
import { describe, expect, it } from 'vitest'
import { PHONE_SUPPORT_FROM, phoneVersionWarning } from '@shared/phoneVersion'
import type { Presence } from '@shared/sync/presence'

const NOW = 1_800_000_000_000
const peer = (computer: string, appVersion: string, o: Partial<Presence> = {}, seenAgo = 60_000, forgotten = false) => ({
  presence: { format: 1, computer, name: computer.toUpperCase(), appVersion, rulesVersion: 1, lastPresence: NOW - seenAgo, state: 'used', seenLeader: null, settled: true, lastEvents: {}, writtenAt: NOW - seenAgo, ...o } as unknown as Presence,
  fileSeenAt: NOW - seenAgo,
  forgotten
})

describe('phoneVersionWarning', () => {
  it('nowsza wersja na komputerze (D810) – pierwsza', () => {
    const w = phoneVersionWarning({ appVersion: '1.48.0' }, [peer('pca', '1.49.0'), peer('pcb', '1.40.0')], NOW)
    expect(w).toMatchObject({ kind: 'newer', name: 'PCA', appVersion: '1.49.0' })
    expect(w!.text).toContain('Zaktualizuj telefon')
  })

  it('obecny komputer sprzed obsługi telefonu (D815)', () => {
    const w = phoneVersionWarning({ appVersion: '1.48.0' }, [peer('pca', '1.47.0'), peer('pcb', '1.48.0')], NOW)
    expect(w).toMatchObject({ kind: 'old', name: 'PCA', appVersion: '1.47.0' })
    expect(w!.text).toContain(`od ${PHONE_SUPPORT_FROM}`)
  })

  it('bez ostrzeżenia: komputer zamknięty, dawno niewidziany, zapomniany albo telefon', () => {
    const peers = [peer('pca', '1.47.0', { state: 'closed' }), peer('pcb', '1.46.0', {}, 11 * 60_000), peer('pcc', '1.45.0', {}, 1000, true), peer('iphone-abcdef', '1.47.0', { device: 'phone' })]
    expect(phoneVersionWarning({ appVersion: '1.48.0' }, peers, NOW)).toBeNull()
  })
})
