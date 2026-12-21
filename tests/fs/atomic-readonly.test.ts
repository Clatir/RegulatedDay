// A file with the attribute „read-only” (copied from a medium, set in Explorer, restored by a tool – dryf #13, FI a00bea4):
// `writeFileAtomic` says so at once and plainly, never 8 retries of `rename` that end in a „file busy”; an append to a log
// says the same after its retries. The attribute is read from the file's mode (Windows: every write bit clear), and the
// refusals root would never get are given by a fake – so the tests hold under any user, root too.
import { chmodSync, mkdtempSync, promises, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nodeFs } from '../../src/main/data/fsio'
import { writeFileAtomic } from '../../src/main/datastore/atomic'

let dir = ''

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'rd-atomic-ro-'))
})
afterEach(() => {
  vi.restoreAllMocks()
  for (const name of readdirSync(dir)) chmodSync(join(dir, name), 0o644)
  rmSync(dir, { recursive: true, force: true })
})

const failure = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e as NodeJS.ErrnoException & { cause?: unknown })

describe('writeFileAtomic: plik docelowy tylko do odczytu', () => {
  it('błąd od razu, bez ponowień zamiany, z kodem EPERM i polskim komunikatem; plik bez zmian, plik tymczasowy usunięty', async () => {
    const target = join(dir, 'rd.json')
    writeFileSync(target, 'stary')
    chmodSync(target, 0o444)
    const rename = vi.spyOn(promises, 'rename')
    const e = await failure(writeFileAtomic(target, 'nowy'))
    expect(e?.code).toBe('EPERM')
    expect(e?.message).toBe(`Plik ${target} ma atrybut „tylko do odczytu” – zdejmij go we właściwościach pliku.`)
    expect(rename).not.toHaveBeenCalled()
    expect(readFileSync(target, 'utf8')).toBe('stary')
    expect(readdirSync(dir)).toEqual(['rd.json'])
  })

  it('atrybut ustawiony w trakcie: odmowa zamiany (EPERM) rozpoznana po ponowieniach, z tym samym komunikatem', async () => {
    const target = join(dir, 'rekord.json')
    writeFileSync(target, 'stary')
    // Windows refuses to replace a read-only file: the attribute comes between the check and the replacement.
    vi.spyOn(promises, 'rename').mockImplementation(async () => {
      chmodSync(target, 0o444)
      throw Object.assign(new Error(`EPERM: operation not permitted, rename -> '${target}'`), { code: 'EPERM' })
    })
    const e = await failure(writeFileAtomic(target, 'nowy'))
    expect(e?.code).toBe('EPERM')
    expect(e?.message).toBe(`Plik ${target} ma atrybut „tylko do odczytu” – zdejmij go we właściwościach pliku.`)
    expect((e?.cause as NodeJS.ErrnoException | undefined)?.code).toBe('EPERM')
    expect(readdirSync(dir)).toEqual(['rekord.json'])
  })

  it('zwykły plik i plik, którego jeszcze nie ma – zapis jak dotąd', async () => {
    const target = join(dir, 'a.json')
    await writeFileAtomic(target, 'pierwszy')
    await writeFileAtomic(target, 'drugi')
    expect(readFileSync(target, 'utf8')).toBe('drugi')
  })
})

describe('dopisanie do logu (nodeFs.append): plik tylko do odczytu – ten sam komunikat (D1042)', () => {
  it('odmowa dopisania (EPERM) przy pliku tylko do odczytu – po ponowieniach polski komunikat zamiast „operation not permitted”', async () => {
    const log = join(dir, 'pc1.jsonl')
    writeFileSync(log, '{}\n')
    chmodSync(log, 0o444)
    // Windows refuses to open a read-only file for writing (the test's user may be root: the refusal is given).
    vi.spyOn(promises, 'appendFile').mockRejectedValue(Object.assign(new Error(`EPERM: operation not permitted, open '${log}'`), { code: 'EPERM' }))
    const e = await failure(nodeFs.append(log, '{"n":2}\n'))
    expect(e?.code).toBe('EPERM')
    expect(e?.message).toBe(`Plik ${log} ma atrybut „tylko do odczytu” – zdejmij go we właściwościach pliku.`)
  })

  it('odmowa przy zwykłym pliku (blokada) – błąd systemu jak dotąd', async () => {
    const log = join(dir, 'pc2.jsonl')
    writeFileSync(log, '{}\n')
    vi.spyOn(promises, 'appendFile').mockRejectedValue(Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' }))
    const e = await failure(nodeFs.append(log, '{"n":2}\n'))
    expect(e?.message).toBe('EBUSY: resource busy or locked')
  })
})
