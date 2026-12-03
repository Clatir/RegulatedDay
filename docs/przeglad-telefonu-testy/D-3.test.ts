// Docelowo: tests/unit/phone-version-d810.test.ts (albo dopisać do tests/unit/phone-version.test.ts)
// Uruchom: npx vitest run tests/unit/phone-version-d810.test.ts --reporter=dot
// Na fa5417cc pada (2 z 3): „AssertionError: expected null to match object { kind: 'newer', name: 'PCA', appVersion: '1.49.0' }”
//   oraz „expected null to match object { kind: 'newer', appVersion: '1.49.0' }” – newerVersionPeer (shared/sync/versions.ts:25)
//   pomija PC, którego plik obecności nie zmienił się od FRESH_MS (10 min, T4019).
// D-3 (przegląd telefonu): D810 – „gdy na PC jest nowsza wersja RD niż na telefonie, telefon ostrzega” – bez warunku
// obecności (ten jest tylko w D815). docs/iphone.md: „stały baner”; TEL-7.1: błąd blokujący „baner znika po chwili mimo
// różnicy wersji”. Kod (T4019) pomija PC, którego plik obecności nie zmienił się od 10 min.
import { describe, expect, it } from 'vitest'
import { phoneVersionWarning } from '@shared/phoneVersion'
import type { Presence } from '@shared/sync/presence'

const NOW = 1_800_000_000_000
const H = 3_600_000
const peer = (computer: string, appVersion: string, o: Partial<Presence> = {}, seenAgo = 60_000, forgotten = false) => ({
  presence: { format: 1, computer, name: computer.toUpperCase(), appVersion, rulesVersion: 1, lastPresence: NOW - seenAgo, state: 'used', seenLeader: null, settled: true, lastEvents: {}, writtenAt: NOW - seenAgo, ...o } as unknown as Presence,
  fileSeenAt: NOW - seenAgo,
  forgotten
})

describe('D810 – nowsza wersja na PC, którego teraz nie ma', () => {
  it('PC zaktualizowany wieczorem i zamknięty, telefon rano (12 h później): ostrzeżenie', () => {
    const w = phoneVersionWarning({ appVersion: '1.48.0' }, [peer('pca', '1.49.0', { state: 'closed' }, 12 * H)], NOW)
    expect(w).toMatchObject({ kind: 'newer', name: 'PCA', appVersion: '1.49.0' })
  })

  it('PC uśpiony 11 min (stan used, plik bez zmian): ostrzeżenie nie znika', () => {
    const w = phoneVersionWarning({ appVersion: '1.48.0' }, [peer('pca', '1.49.0', {}, 11 * 60_000)], NOW)
    expect(w).toMatchObject({ kind: 'newer', appVersion: '1.49.0' })
  })

  it('zapomniany PC z nowszą wersją – bez ostrzeżenia (bez zmian)', () => {
    expect(phoneVersionWarning({ appVersion: '1.48.0' }, [peer('pca', '1.49.0', { state: 'closed' }, 12 * H, true)], NOW)).toBeNull()
  })
})
