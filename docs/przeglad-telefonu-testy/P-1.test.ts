// Przegląd telefonu P-1: PC sprzed obsługi telefonu (≤ 1.47) nie instaluje w nocy wersji, którą ma już telefon w folderze.
// Docelowy katalog: tests/unit/ (np. nowy przypadek w tests/unit/presence-device.test.ts albo tests/unit/night-install.test.ts).
// Uruchomienie: npx vitest run tests/unit/p1-noc-starszy-pc.test.ts --reporter=dot
// Na fa5417cc pada (oba przypadki):
//   AssertionError: expected 'none' not to be 'none' // Object.is equality
//   (why: 'wersja 1.48.0 działa na innym komputerze krócej niż 24 h' – każdej nocy, także 30 dni później)
// Przyczyna: presenceFile telefonu ma appVersion '1.48.0' i versions: [] (host nie podaje `versions`, folder.ts:597). PC 1.47 nie zna
// `device` (T4020/T4031 działają od 1.48), więc versionOnPeers bierze gałąź `p.appVersion === version` → runningSince = now przy każdym
// sprawdzeniu – 24 h nigdy nie mija. PresenceStore.peers() nie filtruje świeżości (tylko „Zapomnij komputer”).
// Odczyt 1.47 emulowany bieżącym kodem: plik bez `device` (presenceFrom daje wtedy PC – jak 1.47) i PeerVersions bez `device`
// (mapowanie z origin/main:src/main/index.ts:1478). Sprawdzone też na kodzie z origin/main (git show … nightInstall.ts, presence.ts) –
// ten sam wynik.
// Łagodzenie w 1.47 (waga): instalacja przy pełnym wyjściu, przy starcie Windows z autostartu (atAutostart – bez reguły 24 h)
// i „Zainstaluj teraz” działają; zablokowana jest tylko ścieżka nocna. Telefon i tak pokazuje baner D815.
import { describe, expect, it } from 'vitest'
import { nightDecision, type NightInput, type NightState, type PeerVersions } from '@shared/nightInstall'
import { presenceFile, presenceFrom, type Presence } from '@shared/sync/presence'

const H = 3_600_000
const T0 = Date.UTC(2026, 11, 5, 2, 0)
const night = (now: number): NightState => ({ now, quiet: true, locked: true, idleMs: 0, onMains: true, blockRunning: false, notificationState: 'accepts', enabled: true, helperRunning: true })
const input = (now: number, peers: PeerVersions[]): NightInput => ({ me: 'pca', ready: '1.48.0', peers, unknownTimerEvents: false, waitFrom: null, waitMs: 0, state: night(now) })

/** The phone's presence as the host keeps it: no `versions` (folder.ts), last seen a week ago. */
const phone: Presence = {
  format: 1, computer: 'iphone-a1b2c3', name: 'iPhone', windowsId: null, appVersion: '1.48.0', rulesVersion: 1, versions: [], installing: null,
  lastPresence: T0 - 7 * 24 * H, lastUse: null, lastOutsideInput: null, state: 'idle', locked: false, power: null, seenLeader: null, settled: true,
  lastEvents: {}, writtenAt: T0 - 7 * 24 * H, device: 'phone'
}

/** The phone's file read by a PC before the phone (1.47): no `device` known, mapped to PeerVersions without it. */
function asOldPcSeesIt(p: Presence): PeerVersions {
  const raw = JSON.parse(JSON.stringify(presenceFile(p))) as Record<string, unknown>
  delete raw.device
  const read = presenceFrom(raw)!
  return { computer: read.computer, appVersion: read.appVersion, versions: read.versions, installing: read.installing }
}

describe('P-1: PC sprzed obsługi telefonu a instalacja w nocy', () => {
  it('bez telefonu PC 1.47 jest pierwszym komputerem (kontrola)', () => {
    expect(nightDecision(input(T0, [])).act).toBe('claim')
  })

  it('telefon z wersją 1.48.0 nie wstrzymuje nocy PC 1.47 (ani pierwszej, ani po 30 dniach)', () => {
    const peer = asOldPcSeesIt(phone)
    for (const days of [0, 1, 7, 30]) {
      const d = nightDecision(input(T0 + days * 24 * H, [peer]))
      expect(d.act).not.toBe('none')
    }
  })
})
