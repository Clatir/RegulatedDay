// A refused write of config.json (an antivirus or a backup tool holds it – FI US.33, AP-28; dryf #1): the change works at
// once and is written later, and the changes held while the file could not be read (FI B114) are never lost.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConfigStore } from '../../src/main/config'

const atomic = vi.hoisted(() => ({ refuse: 0 }))

vi.mock('../../src/main/datastore/atomic', async (original) => {
  const real = await original<typeof import('../../src/main/datastore/atomic')>()
  return {
    ...real,
    // The next `refuse` writes are refused as by a file held longer than the retries of `withRetry`.
    writeFileAtomic: async (target: string, data: string | Uint8Array) => {
      if (atomic.refuse > 0) {
        atomic.refuse--
        throw Object.assign(new Error(`EBUSY: resource busy or locked, rename -> '${target}'`), { code: 'EBUSY' })
      }
      return real.writeFileAtomic(target, data)
    }
  }
})

let dir = ''
const file = () => join(dir, 'config.json')
const zoomOnDisk = () => (JSON.parse(readFileSync(file(), 'utf8')) as { prefs?: { zoom?: number } }).prefs?.zoom

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'rd-config-retry-'))
  atomic.refuse = 0
})
afterEach(() => {
  atomic.refuse = 0
  rmSync(dir, { recursive: true, force: true })
})

describe('config.json: odrzucony zapis (US.33) i zmiany odłożone (B114)', () => {
  it('zmiana odrzucona przez zapis działa od razu i trafia na dysk przy ponowieniu, bez kolejnej zmiany', async () => {
    writeFileSync(file(), `${JSON.stringify({ format: 1, prefs: { zoom: 1 }, nieznane: 'zostaje' })}\n`)
    const store = new ConfigStore(dir, 0, 20)
    await store.load()
    atomic.refuse = 1
    await expect(store.update({ prefs: { ...store.get().prefs, zoom: 1.25 } })).rejects.toThrow(/EBUSY/)
    expect(store.get().prefs.zoom).toBe(1.25)
    await expect.poll(zoomOnDisk, { timeout: 5000 }).toBe(1.25)
    expect((JSON.parse(readFileSync(file(), 'utf8')) as { nieznane: string }).nieznane).toBe('zostaje')
  })

  it('zamknięcie (flush) próbuje odrzucony zapis jeszcze raz, nie czekając na ponowienie', async () => {
    writeFileSync(file(), `${JSON.stringify({ format: 1, prefs: { zoom: 1 } })}\n`)
    const store = new ConfigStore(dir, 0, 60_000)
    await store.load()
    atomic.refuse = 1
    await expect(store.update({ prefs: { ...store.get().prefs, zoom: 1.25 } })).rejects.toThrow(/EBUSY/)
    await store.flush()
    expect(zoomOnDisk()).toBe(1.25)
  })

  it('zapis odrzucony po udanym odczycie nie gubi zmian z czasu, gdy plik był nieczytelny', async () => {
    // A folder in its place: the read fails with something other than „no file”, as with a file held by an antivirus.
    mkdirSync(file())
    const store = new ConfigStore(dir, 0, 20)
    await store.load()
    expect(store.loadFailed).not.toBeNull()
    await store.update({ prefs: { ...store.get().prefs, zoom: 1.25 } })
    // The first write after the read is refused.
    atomic.refuse = 1
    let read: number | null = null
    store.retryLoad(20, (c) => (read = c.prefs.zoom))
    rmSync(file(), { recursive: true })
    writeFileSync(file(), `${JSON.stringify({ format: 1, prefs: { zoom: 1 } })}\n`)
    await expect.poll(() => read, { timeout: 5000 }).toBe(1.25)
    expect(store.get().prefs.zoom).toBe(1.25)
    await expect.poll(zoomOnDisk, { timeout: 5000 }).toBe(1.25)
    expect(atomic.refuse).toBe(0)
  })

  it('zmiany odłożone zostają w pamięci, gdy ponowny odczyt znowu się nie udaje', async () => {
    mkdirSync(file())
    const store = new ConfigStore(dir, 0, 20)
    await store.load()
    await store.update({ prefs: { ...store.get().prefs, zoom: 1.25 } })
    await store.load()
    expect(store.loadFailed).not.toBeNull()
    expect(store.get().prefs.zoom).toBe(1.25)
  })
})
