import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MANIFEST_ASSET, SETUP_ASSET } from '@shared/update'

// The guard's answer: its Run entry is switched off in Task Manager (StartupApproved) – answered at once.
const started = vi.hoisted(() => [] as string[])
vi.mock('../../../src/main/update/install', async (importOriginal) => {
  const m = await importOriginal<typeof import('../../../src/main/update/install')>()
  return {
    ...m,
    guardModeAsync: () => Promise.resolve({ ok: true, approved: false }),
    stageInstallAsync: () => Promise.resolve(''),
    startInstall: (i: { trigger: string }) => (started.push(i.trigger), false)
  }
})
const { UpdateController } = await import('../../../src/main/update/controller')

let root = ''
afterEach(() => rmSync(root, { recursive: true, force: true }))

function controller() {
  root = mkdtempSync(join(tmpdir(), 'rd-ak1-'))
  const userData = join(root, 'data')
  const dl = join(userData, 'update', '0.1.1', 'download')
  const helperDir = join(root, 'helper')
  mkdirSync(dl, { recursive: true })
  mkdirSync(helperDir, { recursive: true })
  writeFileSync(join(helperDir, 'rd-guard.exe'), 'strażnik')
  writeFileSync(join(dl, SETUP_ASSET), 'x')
  writeFileSync(join(dl, MANIFEST_ASSET), '{}')
  writeFileSync(join(dl, 'ready.json'), JSON.stringify({ version: '0.1.1', notes: '' }))
  return new UpdateController({
    enabled: true,
    version: '0.1.0',
    userData,
    helperDir,
    fetch: () => Promise.reject(new Error('bez sieci')),
    helperRunning: () => true,
    autostartOn: () => true,
    nightInstall: () => false,
    beforeInstall: () => undefined,
    installFailed: () => undefined,
    lockHeld: () => false,
    quit: () => undefined,
    openExternal: () => undefined,
    broadcast: () => undefined,
    log: () => undefined
  })
}

describe('AK-1 wpis strażnika wyłączony w Menedżerze zadań', () => {
  it('AK-1 start z autostartu (main: init, potem od razu atAutostart) nie oddaje instalacji strażnikowi', () => {
    started.length = 0
    const c = controller()
    // As main() in index.ts: init and atAutostart in the same turn of the loop.
    c.init(null, null)
    c.atAutostart()
    c.updater?.stopAuto()
    // Spec: with the guard's entry switched off the app installs only at the exit and at night.
    expect(started).toEqual([])
  })

  it('AK-1 (kontrola) po odczytaniu odpowiedzi strażnika ta sama ścieżka nie instaluje', async () => {
    started.length = 0
    const c = controller()
    c.init(null, null)
    await new Promise((r) => setTimeout(r, 0))
    c.atAutostart()
    c.updater?.stopAuto()
    expect(started).toEqual([])
  })
})
