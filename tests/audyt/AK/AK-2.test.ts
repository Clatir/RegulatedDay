import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { UpdateView } from '@shared/updateView'
import { Updater } from '../../../src/main/update/updater'
import { fakeRelease } from './fakeRelease'

let root = ''
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('AK-2 postęp pobierania w oknach', () => {
  it('AK-2 okna dostają postęp w trakcie pobierania (nie tylko 0 % na początku)', async () => {
    root = mkdtempSync(join(tmpdir(), 'rd-ak2-'))
    const rel = fakeRelease()
    const states: UpdateView[] = []
    const u = new Updater({
      currentVersion: '0.1.0',
      updateDir: join(root, 'update'),
      fetch: rel.fetch,
      apiBase: 'https://example.test/api',
      allowInsecure: false,
      log: () => undefined,
      onState: (v) => states.push(v),
      note: () => null,
      nightInstall: () => false
    })
    await u.check(true)
    await u.download()
    expect(u.view().phase).toBe('ready')
    // What the windows saw while downloading (onState → broadcast → Banners.tsx).
    const seen = states.filter((v) => v.phase === 'downloading').map((v) => v.progress?.received ?? 0)
    expect(seen.length).toBeGreaterThan(0)
    // Somewhere between the start and the end some progress must have been sent.
    expect(Math.max(...seen)).toBeGreaterThan(0)
  })
})
