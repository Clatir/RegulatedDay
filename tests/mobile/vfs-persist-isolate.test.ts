// Review of TELN1 group 1 (P-3): one entry IndexedDB keeps refusing (a file too large for what is left, a broken record) never
// takes the other writes of the mirror down with it – a failed path goes again in a transaction of its own, a few times with
// the next writes, then only when asked (`flushed()`, a change of it).
import { describe, expect, it } from 'vitest'
import { MemoryPersistence, Vfs, type StoredEntry } from '../../src/mobile/vfs/vfs'

/** IndexedDB refusing every transaction that holds one path (the rest it keeps). */
class Refusing extends MemoryPersistence {
  refused = 0
  constructor(public bad: string) {
    super()
  }
  override async write(puts: readonly StoredEntry[], deletes: readonly string[]): Promise<void> {
    if (puts.some((p) => p.path === this.bad) || deletes.includes(this.bad)) {
      this.refused++
      throw new Error('QuotaExceededError')
    }
    return super.write(puts, deletes)
  }
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0))

async function mirror(p: Refusing): Promise<Vfs> {
  const vfs = new Vfs(p, { synced: (x) => x.startsWith('/rd/') })
  await vfs.load()
  vfs.mkdirSync('/rd', { recursive: true })
  return vfs
}

describe('P-3: jeden wpis odrzucany przez IndexedDB', () => {
  it('nie blokuje zapisu innych plików – trafiają do bazy, flushed() mówi tylko o nim', async () => {
    const p = new Refusing('/rd/big.json')
    const vfs = await mirror(p)
    await expect(vfs.writeFile('/rd/big.json', 'x'.repeat(100))).rejects.toThrow('QuotaExceededError')
    // Later writes of other files (the journal, a record): each kept, its own caller told of no failure.
    await expect(vfs.writeFile('/rd/a.json', '1')).resolves.toBeUndefined()
    vfs.writeFileSync('/rd/b.json', '2')
    await expect(vfs.flushed()).rejects.toThrow('QuotaExceededError')
    expect([...p.entries.keys()].sort()).toEqual(['/rd/a.json', '/rd/b.json'])
  })

  it('ponawiany kilka razy z kolejnymi zapisami, potem tylko na żądanie (flushed, jego zmiana)', async () => {
    const p = new Refusing('/rd/big.json')
    const vfs = await mirror(p)
    vfs.writeFileSync('/rd/big.json', 'x')
    await tick()
    await tick()
    for (let i = 0; i < 10; i++) await vfs.writeFile(`/rd/f${i}.json`, String(i))
    // The first write and two more tries – not one per later write.
    expect(p.refused).toBe(3)
    expect(p.entries.size).toBe(10)
    // Asked for: tried again (the storage may work now).
    await expect(vfs.flushed()).rejects.toThrow('QuotaExceededError')
    expect(p.refused).toBeGreaterThan(3)
    // The storage works again: the next ask keeps it.
    const before = p.refused
    p.bad = '/none'
    await vfs.flushed()
    expect(p.entries.has('/rd/big.json')).toBe(true)
    expect(p.refused).toBe(before)
  })
})
