// The data folders on the account's OneDrive (D811): every folder holding `rd.json` with its name, its place and its
// devices from `.presence/` (forgotten ones marked), the most recently used first; nothing else is a data folder.
import { describe, expect, it, vi } from 'vitest'
import { GraphClient, idOf, isThrottled } from '../../src/mobile/sync/graph'
import { NetworkError } from '../../src/mobile/sync/http'
import { findDataFolders } from '../../src/mobile/sync/folders'
import { FakeDrive } from './fakeGraph'

const presence = (computer: string, name: string, lastPresence: number | null, writtenAt = 1000) => JSON.stringify({ format: 1, computer, name, appVersion: '1.47.0', rulesVersion: 1, lastPresence, state: 'idle', writtenAt })

function graphOf(drive: FakeDrive): GraphClient {
  return new GraphClient({ http: drive.http, token: async () => drive.token, renew: async () => false, base: drive.base, sleep: async () => undefined })
}

describe('wybór folderu danych na telefonie (D811)', () => {
  it('foldery z rd.json: nazwa, miejsce, urządzenia (najpierw ostatnio obecne), zapomniane oznaczone; najpierw folder używany ostatnio', async () => {
    const drive = new FakeDrive()
    drive.put('Dokumenty/Regulated Day/rd.json', JSON.stringify({ schema: 1, settings: [], forgotten: { 'stary-pc': { lastPresence: 50, at: 60 } } }))
    drive.put('Dokumenty/Regulated Day/.presence/desktop-a1.json', presence('desktop-a1', 'Komputer w domu', 9000))
    drive.put('Dokumenty/Regulated Day/.presence/laptop-b2.json', presence('laptop-b2', 'Laptop', 7000))
    drive.put('Dokumenty/Regulated Day/.presence/stary-pc.json', presence('stary-pc', 'Stary', 50))
    drive.put('Dokumenty/Regulated Day/.presence/zepsuty.json', '{nie json')
    drive.put('Dokumenty/Regulated Day/.presence/.desktop-a1.json.tmp-12', 'half')
    drive.put('Dokumenty/Regulated Day/days/2026/2026-10-21.json', '{}')
    drive.put('Kopia/RD stary/rd.json', JSON.stringify({ schema: 1, settings: [] }))
    drive.put('Kopia/RD stary/.presence/desktop-a1.json', presence('desktop-a1', 'Komputer w domu', 100))
    drive.put('Nowy/rd.json', '{}')
    // Not data folders: another name that holds „rd.json”, a folder named so.
    drive.put('Inne/stare-rd.json', '{}')
    drive.put('Inne/rd.json.bak', '{}')
    drive.mkdirp('Puste/rd.json')
    const found = await findDataFolders(graphOf(drive))
    expect(found.map((f) => [f.name, f.path])).toEqual([
      ['Regulated Day', 'Dokumenty/Regulated Day'],
      ['RD stary', 'Kopia/RD stary'],
      ['Nowy', 'Nowy']
    ])
    expect(found[0]!.id).toBe(idOf(drive.find('Dokumenty/Regulated Day')!.id))
    expect(found[0]!.settingsRead).toBe(true)
    expect(found[0]!.devices).toEqual([
      { id: 'desktop-a1', name: 'Komputer w domu', appVersion: '1.47.0', lastSeen: 9000, forgotten: false },
      { id: 'laptop-b2', name: 'Laptop', appVersion: '1.47.0', lastSeen: 7000, forgotten: false },
      { id: 'stary-pc', name: 'Stary', appVersion: '1.47.0', lastSeen: 50, forgotten: true }
    ])
    // A folder without devices yet: listed, its list empty.
    expect(found[2]!.devices).toEqual([])
  })

  it('zapomniany komputer użyty znowu nie jest już zapomniany; bez obecności liczy się chwila zapisu pliku', async () => {
    const drive = new FakeDrive()
    drive.put('RD/rd.json', JSON.stringify({ schema: 1, settings: [], forgotten: { 'pc-a': { lastPresence: 50, at: 60 }, 'pc-b': { lastPresence: 10, at: 60 } } }))
    drive.put('RD/.presence/pc-a.json', presence('pc-a', 'A', 500))
    drive.put('RD/.presence/pc-b.json', presence('pc-b', 'B', null, 400))
    const [folder] = await findDataFolders(graphOf(drive))
    expect(folder!.devices.map((d) => [d.id, d.lastSeen, d.forgotten])).toEqual([
      ['pc-a', 500, false],
      ['pc-b', 400, true]
    ])
  })

  it('nieczytelny rd.json: folder jest, zapomniane nieznane; nic nie znalezione – pusta lista', async () => {
    const drive = new FakeDrive()
    drive.put('RD/rd.json', '{zepsuty')
    drive.put('RD/.presence/pc-a.json', presence('pc-a', 'A', 5))
    const [folder] = await findDataFolders(graphOf(drive))
    expect(folder).toMatchObject({ name: 'RD', settingsRead: false, devices: [{ id: 'pc-a', forgotten: false }] })
    expect(await findDataFolders(graphOf(new FakeDrive()))).toEqual([])
  })

  it('folder, którego OneDrive jeszcze nie zaindeksował, nie pojawia się (wyszukiwanie z opóźnieniem)', async () => {
    const drive = new FakeDrive()
    const fresh = drive.put('RD/rd.json', '{}')
    drive.hiddenFromSearch.add(fresh.id)
    expect(await findDataFolders(graphOf(drive))).toEqual([])
  })
})

describe('P-45: wyszukiwanie OneDrive odpowiada 5xx', () => {
  it('500 „Error Calling Substrate Search” przy pierwszej próbie: wyszukiwanie ponowione, folder znaleziony', async () => {
    const drive = new FakeDrive()
    drive.put('Dokumenty/Regulated Day/rd.json', JSON.stringify({ schema: 1, settings: [] }))
    drive.failWhen(/\/search\(/, 500)
    const found = await findDataFolders(graphOf(drive))
    expect(found.map((f) => f.path)).toEqual(['Dokumenty/Regulated Day'])
    expect(drive.log.filter((l) => /\/search\(/.test(l))).toHaveLength(2)
  })

  it('502 i 503 też ponawiane; 5xx przy każdej próbie – błąd (ekran daje „Szukaj ponownie”, P-21)', async () => {
    const drive = new FakeDrive()
    drive.put('RD/rd.json', JSON.stringify({ schema: 1, settings: [] }))
    drive.failWhen(/\/search\(/, 502)
    drive.failWhen(/\/search\(/, 503)
    expect((await findDataFolders(graphOf(drive))).map((f) => f.path)).toEqual(['RD'])
    drive.failWhen(/\/search\(/, 500, 99)
    await expect(findDataFolders(graphOf(drive))).rejects.toMatchObject({ status: 500 })
  })
})

// adapted from FI tests/mobile/ictj-find.test.ts @ 8ebcf98 (przegląd R1 i przegląd całości telefonu 1.24.0 – `asked`)
describe('dryf FI #19: trafienie wyszukiwania, którego OneDrive nie da przeczytać albo już bez rd.json', () => {
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

  it('trwała odmowa trafienia (403 – udostępnienie cofnięte, 404, 410, 400, 406, 409, 412) – to trafienie pominięte, poprawny folder dalej na liście', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    for (const status of [403, 404, 410, 400, 406, 409, 412]) {
      const drive = new FakeDrive()
      drive.put('Udostępnione/RD/rd.json', JSON.stringify({ schema: 1, settings: [] }))
      drive.put('Dokumenty/Regulated Day/rd.json', JSON.stringify({ schema: 1, settings: [] }))
      drive.failWhen(new RegExp(`^GET /me/drive/items/${escape(drive.find('Udostępnione/RD')!.id)}$`), status, 99)
      expect((await findDataFolders(graphOf(drive))).map((f) => f.path), String(status)).toEqual(['Dokumenty/Regulated Day'])
    }
  })

  it('trwała odmowa listy obecności (403, 404, 400) – folder na liście bez urządzeń, nie wyrzucony', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    for (const status of [403, 404, 400]) {
      const drive = new FakeDrive()
      drive.put('Zablokowany/rd.json', JSON.stringify({ schema: 1, settings: [] }))
      drive.put('Zablokowany/.presence/pc-a.json', presence('pc-a', 'A', 5))
      drive.put('RD/rd.json', JSON.stringify({ schema: 1, settings: [] }))
      drive.failWhen(new RegExp(`^GET /me/drive/items/${escape(drive.find('Zablokowany/.presence')!.id)}/children`), status, 99)
      const found = await findDataFolders(graphOf(drive))
      expect(found.map((f) => [f.path, f.devices.length]), String(status)).toEqual([
        ['RD', 0],
        ['Zablokowany', 0]
      ])
    }
  })

  it('chwilowa awaria listy obecności (503 bez Retry-After, 500, 423, 408) przerywa szukanie – folder w użyciu nie wygląda na nowy', async () => {
    for (const status of [503, 500, 423, 408]) {
      const drive = new FakeDrive()
      drive.put('RD/rd.json', JSON.stringify({ schema: 1, settings: [] }))
      drive.put('RD/.presence/pc-a.json', presence('pc-a', 'A', 5))
      drive.failWhen(new RegExp(`^GET /me/drive/items/${escape(drive.find('RD/.presence')!.id)}/children`), status, 99)
      await expect(findDataFolders(graphOf(drive)), String(status)).rejects.toMatchObject({ status })
    }
  })

  it('chwilowa awaria OneDrive przy trafieniu (503 bez Retry-After, 500, 423, 408 po ponowieniach) przerywa szukanie – jedyny folder nie znika z listy', async () => {
    for (const status of [503, 500, 423, 408]) {
      const drive = new FakeDrive()
      drive.put('RD/rd.json', JSON.stringify({ schema: 1, settings: [] }))
      drive.failWhen(new RegExp(`^GET /me/drive/items/${escape(drive.find('RD')!.id)}$`), status, 99)
      await expect(findDataFolders(graphOf(drive)), String(status)).rejects.toMatchObject({ status })
    }
  })

  it('rd.json usunięty, a indeks wyszukiwania jeszcze go podaje – folder nie trafia na listę', async () => {
    const drive = new FakeDrive()
    drive.put('Stary/rd.json', JSON.stringify({ schema: 1, settings: [] }))
    drive.put('RD/rd.json', JSON.stringify({ schema: 1, settings: [] }))
    const graph = graphOf(drive)
    const lagging = await graph.search('rd.json')
    drive.remove('Stary/rd.json')
    vi.spyOn(graph, 'search').mockResolvedValue(lagging)
    expect((await findDataFolders(graph)).map((f) => f.path)).toEqual(['RD'])
  })

  it('brak sieci i ograniczenie żądań przy trafieniu przerywają szukanie (nie „pusta lista”)', async () => {
    const drive = new FakeDrive()
    drive.put('RD/rd.json', JSON.stringify({ schema: 1, settings: [] }))
    const id = escape(drive.find('RD')!.id)
    drive.failWhen(new RegExp(`^GET /me/drive/items/${id}$`), 429, 99)
    await expect(findDataFolders(graphOf(drive))).rejects.toSatisfy(isThrottled)
    const graph = graphOf(new FakeDrive())
    vi.spyOn(graph, 'search').mockResolvedValue(await graphOf(drive).search('rd.json'))
    vi.spyOn(graph, 'item').mockRejectedValue(new NetworkError('offline'))
    await expect(findDataFolders(graph)).rejects.toBeInstanceOf(NetworkError)
  })
})
