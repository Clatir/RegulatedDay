/**
 * The data folder of the main window (fixes after the review of E3): the quit stops a folder that opens after its wait
 * and arms no retry, a folder chosen while another one is still opening is the one that opens, a backup before an update
 * that failed is made at the next opening, a computer whose own settings cannot be read is never shown the wizard, and a
 * day file changed on another computer reaches the window.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { logicalDayOf } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { nodeFs, type DataFs } from '../../src/main/data/fsio'
import { CHANGED_SLOW_MS, DataHub, logValue, questionFields, type HubOptions } from '../../src/main/data/hub'
import { STOP_TIMEOUT_MS, type DataService, type ServiceOptions } from '../../src/main/data/service'

let root: string
let dirA: string
let dirB: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-hub-'))
  dirA = join(root, 'a')
  dirB = join(root, 'b')
  mkdirSync(dirA, { recursive: true })
  mkdirSync(dirB, { recursive: true })
})
afterEach(() => {
  vi.useRealTimers()
  rmSync(root, { recursive: true, force: true })
})

function deferred<T>() {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((a, b) => {
    resolve = a
    reject = b
  })
  return { promise, resolve, reject }
}

/** A service that only counts its stops (the folder's own work is not what these tests look at). */
function fakeService(stops: string[], dir: string): DataService {
  return { stop: async () => void stops.push(dir), refreshGuardPlan: async () => undefined, hint: () => undefined } as unknown as DataService
}

function hubWith(extra: Partial<HubOptions> = {}) {
  const logs: string[] = []
  const o = { changes: 0 }
  const hub = new DataHub({
    userData: join(root, 'appdata'),
    computer: () => 'pca',
    computerName: 'PC A',
    appVersion: '0.3.0',
    runId: `run-${Math.random()}`,
    holidays: marketDay,
    idleSeconds: () => 0,
    log: (level, msg) => logs.push(`${level} ${msg}`),
    writeGuardPlan: false,
    extraBackupDir: () => null,
    previousVersion: () => null,
    onChange: () => void o.changes++,
    ...extra
  })
  return { hub, logs, o }
}

describe('folder danych okna głównego (DataHub)', () => {
  it('1.43.0: sprawdzenie zmian dla okien dłuższe niż 2 s – wpis w logu (bez danych); krótkie – nic', async () => {
    const { hub, logs } = hubWith()
    const clock = vi.spyOn(performance, 'now')
    try {
      clock.mockReturnValueOnce(1000).mockReturnValueOnce(1000 + CHANGED_SLOW_MS + 500)
      await hub.changed()
      expect(logs).toEqual([`warn sprawdzenie zmian danych dla okien trwało ${CHANGED_SLOW_MS + 500} ms`])
      clock.mockReturnValueOnce(1000).mockReturnValueOnce(1200)
      await hub.changed()
      expect(logs.length).toBe(1)
    } finally {
      clock.mockRestore()
      await hub.close('quit')
    }
  })

  it('kontrola high: sprawdzenie, które się nie zaczęło (kolejka przed nim padła) – bez wpisu o czasie', async () => {
    const { hub, logs } = hubWith()
    const clock = vi.spyOn(performance, 'now').mockReturnValue(CHANGED_SLOW_MS * 5)
    try {
      ;(hub as unknown as { signing: Promise<void> }).signing = Promise.reject(new Error('wcześniejsze sprawdzenie'))
      await hub.changed()
      expect(logs).toEqual([])
    } finally {
      clock.mockRestore()
      await hub.close('quit')
    }
  })

  it('przegląd xhigh r4: czas sprawdzenia liczony od jego własnego początku – czekanie w kolejce za wolnym nie jest jego', async () => {
    const { hub, logs } = hubWith()
    let now = 0
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now)
    const sign = vi.spyOn(hub as unknown as { signature: () => Promise<string> }, 'signature')
    try {
      sign.mockImplementationOnce(async () => ((now += CHANGED_SLOW_MS + 1000), 'a')).mockImplementationOnce(async () => ((now += 100), 'b'))
      await Promise.all([hub.changed(), hub.changed()])
      expect(logs).toEqual([`warn sprawdzenie zmian danych dla okien trwało ${CHANGED_SLOW_MS + 1000} ms`])
    } finally {
      clock.mockRestore()
      sign.mockRestore()
      await hub.close('quit')
    }
  })

  it('zamknięcie aplikacji w trakcie długiego otwierania: folder otwarty po jego czasie zostaje zamknięty', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const gate = deferred<void>()
    const stops: string[] = []
    let started = 0
    const { hub } = hubWith({ start: async (o: ServiceOptions) => (started++, await gate.promise, fakeService(stops, o.dataDir)) })
    const opened = hub.open(dirA)
    await vi.waitFor(() => expect(started).toBe(1))
    const closed = hub.close('quit')
    await vi.advanceTimersByTimeAsync(STOP_TIMEOUT_MS)
    await closed
    // The folder answers only now (after the quit's wait): it is stopped at once, never left running.
    gate.resolve()
    expect(await opened).toBe(false)
    expect(stops).toEqual([dirA])
    expect(hub.service).toBeNull()
    expect(await hub.open(dirA)).toBe(false)
    expect(started).toBe(1)
  })

  it('zamknięcie aplikacji w trakcie otwierania, które potem się nie udaje: żadnych ponowień', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const gate = deferred<void>()
    let started = 0
    const { hub } = hubWith({ start: async () => (started++, await gate.promise, Promise.reject(new Error('EBUSY'))) })
    const opened = hub.open(dirA)
    await vi.waitFor(() => expect(started).toBe(1))
    const closed = hub.close('quit')
    await vi.advanceTimersByTimeAsync(STOP_TIMEOUT_MS)
    await closed
    gate.resolve()
    expect(await opened).toBe(false)
    await vi.advanceTimersByTimeAsync(5 * 60_000)
    // A retry would be opening now (its look at the folder is real I/O: given time to end).
    expect(hub.status).toBe('failed')
    for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r))
    expect(started).toBe(1)
  })

  it('inny folder wybrany w trakcie otwierania poprzedniego: otwiera się ten nowy', async () => {
    const gate = deferred<void>()
    const stops: string[] = []
    const starts: string[] = []
    const { hub } = hubWith({
      start: async (o: ServiceOptions) => {
        starts.push(o.dataDir)
        if (o.dataDir === dirA) await gate.promise
        return fakeService(stops, o.dataDir)
      }
    })
    const a = hub.open(dirA)
    await vi.waitFor(() => expect(starts).toEqual([dirA]))
    const b = hub.open(dirB)
    gate.resolve()
    expect(await a).toBe(true)
    expect(await b).toBe(true)
    expect(starts).toEqual([dirA, dirB])
    expect(stops).toEqual([dirA])
    expect(hub.folder).toBe(dirB)
    expect(hub.status).toBe('open')
    // The same folder again while it is open: nothing is reopened.
    expect(await hub.open(dirB)).toBe(true)
    expect(starts).toEqual([dirA, dirB])
  })

  it('kopia przed aktualizacją, która się nie udała, powstaje przy następnym otwarciu', async () => {
    const stops: string[] = []
    const { hub, logs } = hubWith({ previousVersion: () => '0.2.0', start: async (o: ServiceOptions) => fakeService(stops, o.dataDir) })
    // backups/ is a file in the first folder: the backup cannot be made there.
    writeFileSync(join(dirA, 'backups'), 'x')
    writeFileSync(join(dirA, paths.settings), '{"schema":1}')
    writeFileSync(join(dirB, paths.settings), '{"schema":1}')
    expect(await hub.open(dirA)).toBe(true)
    expect(logs.some((l) => l.startsWith('error kopia przed aktualizacją'))).toBe(true)
    expect(await hub.open(dirB)).toBe(true)
    expect(logs.some((l) => l.startsWith('info kopia przed aktualizacją 0.2.0 → 0.3.0'))).toBe(true)
  })

  it('folder liczy się jako tej wersji dopiero z kopią przed aktualizacją – inaczej następne uruchomienie ją robi (A3-17)', async () => {
    const stops: string[] = []
    const opened: string[] = []
    const { hub } = hubWith({ previousVersion: () => '0.2.0', dataOpened: (v: string) => opened.push(v), start: async (o: ServiceOptions) => fakeService(stops, o.dataDir) })
    writeFileSync(join(dirA, 'backups'), 'x')
    writeFileSync(join(dirA, paths.settings), '{"schema":1}')
    writeFileSync(join(dirB, paths.settings), '{"schema":1}')
    expect(await hub.open(dirA)).toBe(true)
    expect(opened).toEqual([])
    expect(await hub.open(dirB)).toBe(true)
    expect(opened).toEqual(['0.3.0'])
  })

  it('bez otwartego folderu telefon jest w widoku i na liście „iPhone” z urządzeniem; PC – swoją nazwą (D800, T4018)', async () => {
    const { hub } = hubWith({ computer: () => 'iphone-a1b2c3', computerName: 'iPhone Testowy', device: 'phone' })
    expect((await hub.view()).computers).toEqual([{ id: 'iphone-a1b2c3', name: 'iPhone', device: 'phone' }])
    expect(await hub.computerList()).toEqual([{ id: 'iphone-a1b2c3', name: 'iPhone', self: true, seenAt: null, state: 'used', forgotten: false, lastPresence: null, device: 'phone' }])
    const pc = hubWith().hub
    expect((await pc.view()).computers).toEqual([{ id: 'pca', name: 'PC A', device: 'pc' }])
    expect((await pc.computerList())[0]).toMatchObject({ id: 'pca', name: 'PC A', device: 'pc' })
  })

  it('ustawienia komputera nieczytelne: folder nieznany (nie kreator); odczytane bez folderu – kreator', () => {
    const { hub } = hubWith()
    hub.unknownFolder('config.json nieczytelny')
    expect(hub.status).toBe('failed')
    expect(hub.folder).toBeNull()
    hub.noFolder()
    expect(hub.status).toBe('none')
    // A computer whose folder is known is never turned into one without it.
    const known = hubWith().hub
    known.expect(dirA)
    known.unknownFolder('x')
    known.noFolder()
    expect(known.status).toBe('opening')
  })

  it('dane wspólne pierwszego komputera: przed otwarciem folderu, rd.json na końcu, nic nie jest nadpisywane', async () => {
    const dir = join(root, 'first')
    const records = [
      { rel: paths.settings, value: { schema: 1, people: [{ id: 'p1', name: 'Mama' }] } },
      { rel: paths.record('template', 'zwykly'), value: { schema: 1, id: 'zwykly' } },
      { rel: paths.record('template', 'sobota'), value: { schema: 1, id: 'sobota' } }
    ]
    const order: string[] = []
    const fs: DataFs = { ...nodeFs, writeAtomic: (p, t) => (order.push(p.slice(dir.length + 1).replace(/\\/g, '/')), nodeFs.writeAtomic(p, t)) }
    await DataHub.createFirst(dir, records, 'pca', 1000, fs)
    expect(order).toEqual([paths.record('template', 'zwykly'), paths.record('template', 'sobota'), paths.settings])
    expect(JSON.parse(readFileSync(join(dir, paths.settings), 'utf8'))).toMatchObject({ people: [{ name: 'Mama' }], updatedAt: 1000, updatedBy: 'pca' })
    // „Zakończ” again after a failed one: the same files are skipped.
    order.length = 0
    await DataHub.createFirst(dir, records, 'pca', 2000, fs)
    expect(order).toEqual([])
    // Another computer's data still coming through OneDrive (rd.json not yet here): never written over.
    const other = join(root, 'other')
    mkdirSync(join(other, 'templates'), { recursive: true })
    writeFileSync(join(other, paths.record('template', 'sobota')), JSON.stringify({ schema: 1, id: 'sobota', note: 'z laptopa' }))
    await expect(DataHub.createFirst(other, records, 'pca', 1000)).rejects.toThrow(/jest już templates\/sobota\.json/)
    expect(JSON.parse(readFileSync(join(other, paths.record('template', 'sobota')), 'utf8')).note).toBe('z laptopa')
    expect(existsSync(join(other, paths.settings))).toBe(false)
  })

  it('„Koszt ▸” paska (D585, T2503): zapis przez hub – okno dostaje zmianę od razu; nic niezapisane – nic nie mówi', async () => {
    const { hub, o } = hubWith()
    expect(await hub.open(dirA)).toBe(true)
    try {
      const now = hub.service!.folder.clock.now()
      const today = logicalDayOf(now)
      expect((await hub.timer({ a: 'startNew', block: 'x', categoryId: 'inne', durationMin: 60, day: today, confirm: true })).ok).toBe(true)
      // The checks already going (the start's, the click's – not awaited by `timer`) end first: one still going after the count settled
      // told the window later of its own changes (+1 in CI under load, T2995). From here the folder's checks only counted, never run –
      // its own check would tell the window of its own changes, and the count is of the hub's.
      await hub.service!.tick()
      const tick = vi.spyOn(hub.service!, 'tick').mockResolvedValue(undefined)
      for (let before = -1; before !== o.changes; ) {
        before = o.changes
        await hub.changed()
      }
      const n = o.changes
      // As a click of the timer: the leader's check at once (the ends a close interrupted, laid first by the write).
      const asked = tick.mock.calls.length
      expect(await hub.barCost({ day: today, block: 'x', op: { k: 'step', pool: 'head', by: 1 }, at: hub.service!.folder.clock.now() })).toEqual({ ok: true, wrote: true })
      expect(tick).toHaveBeenCalledTimes(asked + 1)
      await vi.waitFor(() => expect(o.changes).toBe(n + 1))
      expect(await hub.barCost({ day: today, block: 'x', op: { k: 'set', pool: 'head', value: 200 }, at: hub.service!.folder.clock.now() })).toEqual({ ok: true, wrote: true })
      await vi.waitFor(() => expect(o.changes).toBe(n + 2))
      // At the end of the range: nothing written, the window told nothing.
      expect(await hub.barCost({ day: today, block: 'x', op: { k: 'step', pool: 'head', by: 1 }, at: hub.service!.folder.clock.now() })).toEqual({ ok: true, wrote: false })
      await hub.changed()
      expect(o.changes).toBe(n + 2)
    } finally {
      await hub.close('quit')
    }
  })

  it('„Koszt ▸” przy zamkniętym folderze: odmowa z powodem, bez wyjątku', async () => {
    const { hub } = hubWith()
    expect(await hub.barCost({ day: '2026-11-24', block: 'x', op: { k: 'reset' }, at: Date.now() })).toEqual({ ok: false, why: 'folder danych nie jest otwarty' })
  })

  it('plik dzisiejszego dnia zmieniony na innym komputerze: okno dostaje zmianę', async () => {
    const { hub, o } = hubWith()
    expect(await hub.open(dirA)).toBe(true)
    try {
      await vi.waitFor(() => expect(o.changes).toBeGreaterThan(0))
      // The folder's check from the opening still going ends first, then the folder's checks are only counted, never run: one ending
      // after the count settled told the window later of its own changes (+1 in CI under load, T3172 – as T2995).
      await hub.service!.tick()
      vi.spyOn(hub.service!, 'tick').mockResolvedValue(undefined)
      // Settled: a check with nothing new tells the window nothing (each check waited for – no fixed delays).
      for (let before = -1; before !== o.changes; ) {
        before = o.changes
        await hub.changed()
      }
      const n = o.changes
      const today = logicalDayOf(hub.service!.folder.clock.now())
      mkdirSync(join(dirA, paths.day(today), '..'), { recursive: true })
      writeFileSync(join(dirA, paths.day(today)), JSON.stringify({ schema: 1, date: today, wakeMin: 7 * 60 }))
      await hub.changed()
      expect(o.changes).toBe(n + 1)
      // Told once: the next check finds nothing new.
      await hub.changed()
      expect(o.changes).toBe(n + 1)
    } finally {
      await hub.close('quit')
    }
  })

  it('widok danych mówi oknu, czy trwa okres kalibracji (energia okna liczy się jak paska)', async () => {
    const { hub } = hubWith()
    expect(await hub.open(dirA)).toBe(true)
    try {
      expect((await hub.view()).calibration).toBe(false)
      // A day closed by the ritual yesterday (its grade): the period started, it lasts.
      const yesterday = addDays(logicalDayOf(hub.service!.folder.clock.now()), -1)
      mkdirSync(join(dirA, 'grades', yesterday.slice(0, 4)), { recursive: true })
      writeFileSync(join(dirA, paths.grades(yesterday.slice(0, 4), 'lap')), `${JSON.stringify({ day: yesterday, v: 1, know: { lap: 3 }, grade: { closed: 'ritual', dayType: 'zwykly' } })}\n`)
      const fresh = hubWith()
      expect(await fresh.hub.open(dirA)).toBe(true)
      try {
        expect((await fresh.hub.view()).calibration).toBe(true)
      } finally {
        await fresh.hub.close('quit')
      }
    } finally {
      await hub.close('quit')
    }
  })

  it('widok danych: folder jest, kopie jeszcze nieznane – bez ostrzeżenia; po spojrzeniu na kopie – stan z folderu (A3-06, A3-07)', async () => {
    // A folder set up long ago, its newest daily backup from long ago too.
    writeFileSync(join(dirA, 'rd.json'), JSON.stringify({ schema: 1, setup: { at: Date.parse('2026-01-01T10:00:00Z'), by: 'pca' } }))
    mkdirSync(join(dirA, 'backups', 'daily'), { recursive: true })
    writeFileSync(join(dirA, 'backups', 'daily', '2026-01-02.zip'), 'zip')
    const { hub } = hubWith()
    expect(await hub.open(dirA)).toBe(true)
    try {
      const before = await hub.view()
      expect(before.away).toBe(false)
      if (!hub.service!.backup.known) expect(before.backup.stale).toBe(false)
      await hub.service!.tick()
      expect((await hub.view()).backup).toMatchObject({ lastOk: '2026-01-02', stale: true, failed: null })
    } finally {
      await hub.close('quit')
    }
  })
})

describe('pytanie „usunąłeś tutaj, zmieniono tam” pokazuje zmiany (A3-09, przegląd 0.25.0)', () => {
  it('pola: jak rekord wyglądał, gdy go usuwałeś, i jaki jest teraz – bez pól księgowych', () => {
    const base = { id: 'r1', person: 'mama', estimateMin: 15, note: '', updatedAt: 1 }
    const now = { id: 'r1', person: 'mama', estimateMin: 30, note: 'leki', updatedAt: 2 }
    const edit = { id: 'e1', rel: 'requests/r1.json', at: 5, schema: 1, edits: [], remove: true, base }
    expect(questionFields(edit, { id: 'e1', status: 'changedElsewhere' }, now)).toEqual([
      { path: ['estimateMin'], mine: 15, theirs: 30 },
      { path: ['note'], mine: '', theirs: 'leki' }
    ])
  })
})

describe('kliknięcie timera przez hub (N1, D621, T2862)', () => {
  it('odmowa „moved” – także próby (koszt kroku „Przedłuż”) – niesie kod i blok z przodu', async () => {
    const refusal = { ok: false, why: 'w międzyczasie zaczął się inny blok', confirm: null, code: 'moved', front: 'b' }
    const folder = { timerClick: async () => refusal }
    const service = { folder, stop: async () => undefined, refreshGuardPlan: async () => undefined, hint: () => undefined, tick: async () => undefined } as unknown as DataService
    const { hub } = hubWith({ start: async () => service })
    writeFileSync(join(dirA, paths.settings), '{"schema":1}')
    expect(await hub.open(dirA)).toBe(true)
    expect(await hub.timer({ a: 'extend', minutes: 30, probe: true })).toMatchObject({ ok: false, code: 'moved', front: 'b' })
    expect(await hub.timer({ a: 'next' })).toMatchObject({ ok: false, code: 'moved', front: 'b' })
  })
})

describe('odpowiedź wiersza rytuału niesie id zdarzeń (D1075)', () => {
  it('udana odpowiedź: `wrote` – dzień i id zdarzeń, do „Cofnij” przez undoConfirmPast', async () => {
    const folder = { ritualAnswer: async () => ({ ok: true, events: [], confirm: null, written: ['pca-5', 'pca-6'] }) }
    const service = { folder, stop: async () => undefined, refreshGuardPlan: async () => undefined, hint: () => undefined, tick: async () => undefined } as unknown as DataService
    const { hub } = hubWith({ start: async () => service })
    writeFileSync(join(dirA, paths.settings), '{"schema":1}')
    expect(await hub.open(dirA)).toBe(true)
    expect(await hub.ritualAnswer('2026-12-04', 'ritual:2026-12-04:skipped:abc', 'happened', null, null)).toEqual({ ok: true, why: null, confirm: null, wrote: { day: '2026-12-04', ids: ['pca-5', 'pca-6'] } })
  })
})

describe('odmowy działań dnia przez hub (T5200, T5201)', () => {
  it('odmowa niesie kod do okna i zostawia ślad w main.log: działanie, dzień, identyfikatory, wybór, powód, kod – bez nazw bloków', async () => {
    const row = 'ritual:2026-12-04:skipped:abc'
    const gone = { ok: false, why: 'tego wiersza już nie ma', confirm: null, code: 'gone', detail: 'wiersze teraz: ritual:2026-12-04:workEnd' }
    const folder = {
      ritualAnswer: async () => gone,
      closeDay: async () => ({ ok: false, why: 'ten dzień jest już zamknięty', confirm: null, code: 'closed' }),
      undoClose: async () => ({ ok: false, why: 'nie ma już tego zamknięcia w logu dnia', confirm: null }),
      confirmPast: async () => ({ ok: false, why: 'tych bloków nie ma już do potwierdzenia', confirm: null, code: 'gone', taken: [], skipped: ['a', 'b'] }),
      undoConfirmPast: async () => ({ ok: false, why: 'tych zdarzeń nie ma już w logu dnia', confirm: null, restored: [], kept: [] }),
      groupLog: async () => ({ ok: false, why: 'odwołać i zaparkować można tylko dzisiejsze bloki', confirm: null, taken: [], skipped: [] }),
      undoGroupLog: async () => ({ ok: true, events: [], confirm: null, written: [], restored: [], kept: [] })
    }
    const service = { folder, stop: async () => undefined, refreshGuardPlan: async () => undefined, hint: () => undefined, tick: async () => undefined } as unknown as DataService
    const { hub, logs } = hubWith({ start: async () => service })
    writeFileSync(join(dirA, paths.settings), '{"schema":1}')
    expect(await hub.open(dirA)).toBe(true)
    try {
      logs.length = 0
      expect(await hub.ritualAnswer('2026-12-04', row, 'cancel', null, null)).toEqual({ ok: false, why: 'tego wiersza już nie ma', confirm: null, code: 'gone' })
      expect(await hub.closeDay('2026-12-04', 'ritual')).toMatchObject({ ok: false, code: 'closed', written: [] })
      expect(await hub.undoClose('2026-12-04', ['pca-1'])).not.toHaveProperty('code')
      expect(await hub.confirmPast('2026-12-04', ['a', 'b'])).toMatchObject({ ok: false, code: 'gone', written: [], taken: [], skipped: [] })
      await hub.undoConfirmPast('2026-12-04', ['pca-2', 'pca-3'])
      await hub.groupLog('2026-12-03', 'cancel', ['a'])
      await hub.undoGroupLog('2026-12-04', ['pca-4'])
      expect(logs).toEqual([
        `info działanie dnia odrzucone: ritualAnswer 2026-12-04 wiersz=${row} wybór=cancel – tego wiersza już nie ma (kod gone); wiersze teraz: ritual:2026-12-04:workEnd`,
        'info działanie dnia odrzucone: closeDay 2026-12-04 sposób=ritual – ten dzień jest już zamknięty (kod closed)',
        'info działanie dnia odrzucone: undoClose 2026-12-04 zdarzenia=pca-1 – nie ma już tego zamknięcia w logu dnia',
        'info działanie dnia odrzucone: confirmPast 2026-12-04 bloki=a,b – tych bloków nie ma już do potwierdzenia (kod gone)',
        'info działanie dnia odrzucone: undoConfirmPast 2026-12-04 zdarzenia=pca-2,pca-3 – tych zdarzeń nie ma już w logu dnia',
        'info działanie dnia odrzucone: groupLog 2026-12-03 rodzaj=cancel bloki=a – odwołać i zaparkować można tylko dzisiejsze bloki'
      ])
    } finally {
      await hub.close('quit')
    }
  })

  it('wartości od wołającego w linii odmowy (T5208): nowa linia – spacja, bez znaków sterujących, każda najwyżej 120 znaków, powód i dopisek – 600', async () => {
    const folder = {
      ritualAnswer: async () => ({ ok: false, why: `tego wiersza już nie ma\n${'w'.repeat(700)}`, confirm: null, code: 'gone', detail: `wiersze teraz: ${'d'.repeat(10_000)}` }),
      confirmPast: async () => ({ ok: false, why: 'tych bloków nie ma już do potwierdzenia', confirm: null, code: 'gone', taken: [], skipped: [] })
    }
    const service = { folder, stop: async () => undefined, refreshGuardPlan: async () => undefined, hint: () => undefined, tick: async () => undefined } as unknown as DataService
    const { hub, logs } = hubWith({ start: async () => service })
    writeFileSync(join(dirA, paths.settings), '{"schema":1}')
    expect(await hub.open(dirA)).toBe(true)
    try {
      logs.length = 0
      // One clean-up with the trace of a red toast (`oneLine`): a line break (also U+2028) – a space, ESC and the other control characters – gone.
      const row = `ritual:x\ninfo podrobiona\u2028linia\u0007${'r'.repeat(10_000)}`
      await hub.ritualAnswer('2026-12-04\r\n', row, 'cancel\u001b[31m', null, null)
      await hub.confirmPast('2026-12-04', [`a\nb${'i'.repeat(200)}`])
      expect(logs).toHaveLength(2)
      for (const l of logs) expect(l).not.toMatch(/[\u0000-\u001f\u007f\u2028\u2029]/)
      const [answer, confirm] = logs as [string, string]
      expect(answer.startsWith('info działanie dnia odrzucone: ritualAnswer 2026-12-04 wiersz=ritual:x info podrobiona linia')).toBe(true)
      expect(answer).toContain(` wiersz=ritual:x info podrobiona linia${'r'.repeat(120 - 'ritual:x info podrobiona linia'.length - 1)}… wybór=cancel[31m – tego wiersza już nie ma`)
      expect(answer).toContain(`– tego wiersza już nie ma ${'w'.repeat(600 - 'tego wiersza już nie ma '.length - 1)}… (kod gone); wiersze teraz: ${'d'.repeat(600 - 'wiersze teraz: '.length - 1)}…`)
      expect(answer.endsWith('…')).toBe(true)
      expect(confirm).toBe(`info działanie dnia odrzucone: confirmPast 2026-12-04 bloki=a b${'i'.repeat(116)}… – tych bloków nie ma już do potwierdzenia (kod gone)`)
    } finally {
      await hub.close('quit')
    }
  })

  it('wartość od wołającego tnie się przed czyszczeniem (T5208): najwyżej 4 × limit znaków trafia do `oneLine`', () => {
    expect(logValue('a\nb', 10)).toBe('a b')
    // Only the first 40 characters are read: spaces – nothing is left of them.
    expect(logValue(`${' '.repeat(1000)}x`, 10)).toBe('')
    expect(logValue(`${'w'.repeat(39)}\n${'x'.repeat(1000)}`, 10)).toBe(`${'w'.repeat(9)}…`)
  })

  it('długa lista identyfikatorów w logu – najwyżej 20 i „+N”', async () => {
    const folder = { confirmPast: async () => ({ ok: false, why: 'tych bloków nie ma już do potwierdzenia', confirm: null, code: 'gone', taken: [], skipped: [] }) }
    const service = { folder, stop: async () => undefined, refreshGuardPlan: async () => undefined, hint: () => undefined, tick: async () => undefined } as unknown as DataService
    const { hub, logs } = hubWith({ start: async () => service })
    writeFileSync(join(dirA, paths.settings), '{"schema":1}')
    expect(await hub.open(dirA)).toBe(true)
    try {
      logs.length = 0
      await hub.confirmPast('2026-12-04', Array.from({ length: 23 }, (_, i) => `b${i}`))
      expect(logs).toEqual([`info działanie dnia odrzucone: confirmPast 2026-12-04 bloki=${Array.from({ length: 20 }, (_, i) => `b${i}`).join(',')},+3 – tych bloków nie ma już do potwierdzenia (kod gone)`])
    } finally {
      await hub.close('quit')
    }
  })
})

