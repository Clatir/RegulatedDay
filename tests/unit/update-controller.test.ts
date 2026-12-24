import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MANIFEST_ASSET, SETUP_ASSET } from '@shared/update'

// The guard's answer to „--run-entry query”, given by each test when it wants (a real one takes hundreds of ms).
const guard = vi.hoisted(() => ({ answer: null as null | ((r: Record<string, unknown>) => void) }))
// Every installation handed to an owner, by its trigger (none starts: the app goes on).
const started = vi.hoisted(() => [] as string[])
vi.mock('../../src/main/update/install', async (importOriginal) => {
  const m = await importOriginal<typeof import('../../src/main/update/install')>()
  return {
    ...m,
    guardModeAsync: () => new Promise<Record<string, unknown>>((resolve) => void (guard.answer = resolve)),
    stageInstallAsync: () => Promise.resolve(''),
    startInstall: (i: { trigger: string }) => (started.push(i.trigger), false)
  }
})
// task.json held by an antivirus or the indexer longer than the reader's retries (EBUSY on Windows).
const busy = vi.hoisted(() => new Set<string>())
vi.mock('../../src/main/update/files', async (importOriginal) => {
  const m = await importOriginal<typeof import('../../src/main/update/files')>()
  return {
    ...m,
    readSharedSync: (path: string) => {
      if (busy.has(path)) throw Object.assign(new Error(`EBUSY: resource busy or locked, open '${path}'`), { code: 'EBUSY' })
      return m.readSharedSync(path)
    }
  }
})
const { GUARD_ANSWER_MS, UpdateController } = await import('../../src/main/update/controller')

let root = ''
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-controller-'))
  started.length = 0
  busy.clear()
  guard.answer = null
})
afterEach(() => {
  vi.useRealTimers()
  rmSync(root, { recursive: true, force: true, maxRetries: 5 })
})

/** A controller of 0.1.0 with a ready download of 0.1.1 and the guard's program beside it. */
function controller(o: { before?: { n: number }; logs?: string[]; notesClosed?: () => void } = {}) {
  const userData = join(root, 'data')
  const dl = join(userData, 'update', '0.1.1', 'download')
  const helperDir = join(root, 'helper')
  mkdirSync(dl, { recursive: true })
  mkdirSync(helperDir, { recursive: true })
  writeFileSync(join(helperDir, 'rd-guard.exe'), 'strażnik')
  writeFileSync(join(dl, SETUP_ASSET), 'x')
  writeFileSync(join(dl, MANIFEST_ASSET), '{}')
  writeFileSync(join(dl, 'ready.json'), JSON.stringify({ version: '0.1.1', notes: '' }))
  const c = new UpdateController({
    enabled: true,
    version: '0.1.0',
    userData,
    helperDir,
    fetch: () => Promise.reject(new Error('bez sieci')),
    helperRunning: () => true,
    autostartOn: () => true,
    nightInstall: () => false,
    ...(o.notesClosed ? { notesClosed: o.notesClosed } : {}),
    beforeInstall: () => void (o.before && o.before.n++),
    installFailed: () => undefined,
    lockHeld: () => false,
    quit: () => undefined,
    openExternal: () => undefined,
    broadcast: () => undefined,
    log: (_level, msg) => void o.logs?.push(msg)
  })
  return { c, taskFile: join(userData, 'update', '0.1.1', 'task.json') }
}

describe('start z autostartu a wpis strażnika wyłączony w Menedżerze zadań (AK-1)', () => {
  it('odpowiedź strażnika przychodzi po starcie (main: init, zaraz atAutostart): instalacja nie jest oddana strażnikowi', async () => {
    const { c } = controller()
    c.init(null, null)
    const handed = c.atAutostart()
    // The guard answers only now – as rd-guard.exe, whose .NET start takes a moment.
    guard.answer?.({ ok: true, approved: false })
    // Spec: with the guard's entry switched off the app installs only at the exit and at night.
    expect(await handed).toBe(false)
    expect(started).toEqual([])
    c.updater?.stopAuto()
  })

  it('wpis włączony: ta sama ścieżka oddaje instalację strażnikowi przy starcie Windows', async () => {
    const { c } = controller()
    c.init(null, null)
    const handed = c.atAutostart()
    guard.answer?.({ ok: true, approved: true })
    await handed
    expect(started).toEqual(['logon'])
    c.updater?.stopAuto()
  })

  it('start zakończony w czasie czekania (wyjście): nic nie jest oddane', async () => {
    const { c } = controller()
    c.init(null, null)
    const handed = c.atAutostart(() => true)
    guard.answer?.({ ok: true, approved: true })
    expect(await handed).toBe(false)
    expect(started).toEqual([])
    c.updater?.stopAuto()
  })

  it('strażnik bez odpowiedzi: czekanie najwyżej GUARD_ANSWER_MS, potem jak dotąd', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    const { c } = controller()
    c.init(null, null)
    c.updater?.stopAuto()
    const handed = c.atAutostart()
    await vi.advanceTimersByTimeAsync(GUARD_ANSWER_MS - 1)
    expect(started).toEqual([])
    await vi.advanceTimersByTimeAsync(1)
    await handed
    expect(started).toEqual(['logon'])
  })
})

describe('task.json, którego nie da się teraz odczytać (AK-4)', () => {
  it('wyjście (will-quit) nie rzuca i nic nie instaluje – zapis zamknięcia po nim zawsze się wykona', () => {
    const before = { n: 0 }
    const logs: string[] = []
    const { c, taskFile } = controller({ before, logs })
    busy.add(taskFile)
    c.init(null, null)
    c.updater?.stopAuto()
    expect(() => c.onQuit(false, false)).not.toThrow()
    expect(before.n).toBe(0)
    expect(started).toEqual([])
    expect(logs.filter((m) => m.startsWith('plik zadania 0.1.1 nieczytelny'))).toHaveLength(1)
  })

  it('start z autostartu i noc: bez instalacji; kliknięcie „Zainstaluj teraz” idzie dalej (zapisze zadanie od nowa)', async () => {
    const logs: string[] = []
    const { c, taskFile } = controller({ logs })
    busy.add(taskFile)
    c.init(null, null)
    c.updater?.stopAuto()
    const handed = c.atAutostart()
    guard.answer?.({ ok: true, approved: true })
    expect(await handed).toBe(false)
    expect(c.automaticReady()).toBeNull()
    expect(started).toEqual([])
    c.install('now', 'visible')
    expect(started).toEqual(['now'])
    // Logged once while it stays unreadable (the night asks every minute).
    expect(logs.filter((m) => m.startsWith('plik zadania 0.1.1 nieczytelny'))).toHaveLength(1)
    // Readable again: the night may install it.
    busy.clear()
    expect(c.automaticReady()).toBe('0.1.1')
  })
})

describe('„×” linii „Co nowego” (D1099)', () => {
  it('zdejmuje linię i zapisuje zamknięcie na tym komputerze', async () => {
    const closed = vi.fn()
    const { c } = controller({ notesClosed: closed })
    c.updater!.whatsNew = { version: '0.1.0', notes: 'x' }
    await c.action('dismissNotes')
    expect(c.updater!.whatsNew).toBeNull()
    expect(closed).toHaveBeenCalledOnce()
  })
})
