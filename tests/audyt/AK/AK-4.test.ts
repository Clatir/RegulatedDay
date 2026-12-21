import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MANIFEST_ASSET, SETUP_ASSET } from '@shared/update'

const started = vi.hoisted(() => [] as string[])
vi.mock('../../../src/main/update/install', async (importOriginal) => {
  const m = await importOriginal<typeof import('../../../src/main/update/install')>()
  return { ...m, stageInstallAsync: () => Promise.resolve(''), startInstall: (i: { trigger: string }) => (started.push(i.trigger), false) }
})
const { UpdateController } = await import('../../../src/main/update/controller')

let root = ''
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('AK-4 task.json, którego nie da się odczytać, przy wyjściu', () => {
  it('AK-4 onQuit (will-quit) nie rzuca, gdy odczyt task.json zawodzi (inny błąd niż ENOENT)', () => {
    root = mkdtempSync(join(tmpdir(), 'rd-ak4-'))
    const userData = join(root, 'data')
    const dl = join(userData, 'update', '0.1.1', 'download')
    const helperDir = join(root, 'helper')
    mkdirSync(dl, { recursive: true })
    mkdirSync(helperDir, { recursive: true })
    writeFileSync(join(dl, SETUP_ASSET), 'x')
    writeFileSync(join(dl, MANIFEST_ASSET), '{}')
    writeFileSync(join(dl, 'ready.json'), JSON.stringify({ version: '0.1.1', notes: '' }))
    // A task.json that cannot be read (stands in for EBUSY / EPERM on Windows: EISDIR, also no ENOENT).
    mkdirSync(join(userData, 'update', '0.1.1', 'task.json'))
    const c = new UpdateController({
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
    c.init(null, null)
    c.updater?.stopAuto()
    // will-quit calls onQuit before helper.stop(), worker.stop() and life.close('quit'): a throw skips them all.
    expect(() => c.onQuit(false, false)).not.toThrow()
  })
})
