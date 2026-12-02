/**
 * D810: a device of the folder with a newer version of the app than this one (the phone warns of it and saves on). Versions by semver,
 * forgotten and stale devices left out, a version that does not parse never counts.
 */
import { describe, expect, it } from 'vitest'
import type { Presence } from '@shared/sync/presence'
import { newerVersionPeer } from '@shared/sync/versions'

const T = 50_000_000
const dev = (computer: string, appVersion: string, o: { fileSeenAt?: number; forgotten?: boolean; device?: 'pc' | 'phone'; name?: string } = {}) => ({
  presence: { computer, name: o.name ?? computer, appVersion, device: o.device ?? 'pc', state: 'idle' } as Presence,
  fileSeenAt: o.fileSeenAt ?? T - 60_000,
  ...(o.forgotten != null ? { forgotten: o.forgotten } : {})
})

describe('nowsza wersja na innym urządzeniu (D810)', () => {
  it('PC z nowszą wersją – jest; ta sama albo starsza – nie ma', () => {
    expect(newerVersionPeer({ appVersion: '1.48.0' }, [dev('pca', '1.49.0', { name: 'PC A' })], T)).toEqual({ computer: 'pca', name: 'PC A', device: 'pc', appVersion: '1.49.0' })
    expect(newerVersionPeer({ appVersion: '1.48.0' }, [dev('pca', '1.48.0'), dev('pcb', '1.47.2')], T)).toBeNull()
  })

  it('porównanie semver, nie tekstu: 1.10.0 jest nowsze niż 1.9.3; wydanie nowsze niż beta tej samej wersji', () => {
    expect(newerVersionPeer({ appVersion: '1.9.3' }, [dev('pca', '1.10.0')], T)?.appVersion).toBe('1.10.0')
    expect(newerVersionPeer({ appVersion: '1.10.0' }, [dev('pca', '1.9.3')], T)).toBeNull()
    expect(newerVersionPeer({ appVersion: '1.48.0-beta.2' }, [dev('pca', '1.48.0')], T)?.appVersion).toBe('1.48.0')
  })

  it('z kilku – najnowsza (remis – niższy identyfikator); telefon z nowszą też się liczy', () => {
    const r = newerVersionPeer({ appVersion: '1.48.0' }, [dev('pcb', '1.49.1'), dev('pca', '1.49.1'), dev('iphone-a1b2c3', '1.49.0', { device: 'phone' })], T)
    expect(r?.computer).toBe('pca')
    expect(newerVersionPeer({ appVersion: '1.48.0' }, [dev('iphone-a1b2c3', '1.49.0', { device: 'phone', name: 'mój' })], T)).toEqual({ computer: 'iphone-a1b2c3', name: 'iPhone', device: 'phone', appVersion: '1.49.0' })
  })

  it('pomija zapomniane i nieświeże (plik niezmieniony od 10 min tym zegarem)', () => {
    expect(newerVersionPeer({ appVersion: '1.48.0' }, [dev('pca', '1.49.0', { forgotten: true })], T)).toBeNull()
    expect(newerVersionPeer({ appVersion: '1.48.0' }, [dev('pca', '1.49.0', { fileSeenAt: T - 10 * 60_000 })], T)).toBeNull()
    expect(newerVersionPeer({ appVersion: '1.48.0' }, [dev('pca', '1.49.0', { fileSeenAt: T - 10 * 60_000 + 1 })], T)?.computer).toBe('pca')
  })

  it('wersja, której nie da się odczytać, nigdy się nie liczy (także własna)', () => {
    expect(newerVersionPeer({ appVersion: '1.48.0' }, [dev('pca', 'nowa')], T)).toBeNull()
    expect(newerVersionPeer({ appVersion: '?' }, [dev('pca', '9.0.0')], T)).toBeNull()
  })
})
