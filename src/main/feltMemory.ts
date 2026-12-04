/**
 * The bar's memory of „Jak poszło?” (D911, T5061, T5066, T5068): what this computer's bar holds of the questions – never written anywhere, gone with a
 * restart of the app. Kept per day of the block asked of (`<dzień>:<blok>` – the id of the line without its kind) – the bar goes from the day before
 * to today and back (D715) and today's bar asks of the day before's block ended after 04:00 (T5067) – and dropped only for days older than yesterday.
 * - „×” (`skip`) puts the question of a block away; „Oceń jednak” (`unskip`) brings it back.
 * - „Zmień” (`change`) asks again of a block the log rates – until the question goes to another block (`saw`).
 * - A question the bar showed and the end of a later block took the place of (`saw`) never comes back – also when that later block begins again
 *   or its end is taken back (T5066).
 */
import { addDays } from '@shared/time/zone'

export class FeltMemory {
  private readonly skipped = new Map<string, Set<string>>()
  private readonly passed = new Map<string, Set<string>>()
  private again: string | null = null
  private shown: string | null = null

  /** Forgets the days older than the day before `today` (the bar's logical today). */
  prune(today: string): void {
    const from = addDays(today, -1)
    for (const m of [this.skipped, this.passed]) for (const day of [...m.keys()]) if (day < from) m.delete(day)
    if (this.again && dayOf(this.again) < from) this.again = null
    if (this.shown && dayOf(this.shown) < from) this.shown = null
  }

  /** What the bar's view asks with (`EngineInput.felt`): the keys `<dzień>:<blok>`. */
  input(): { skipped: ReadonlySet<string>; passed: ReadonlySet<string>; again: string | null } {
    return { skipped: keysOf(this.skipped), passed: keysOf(this.passed), again: this.again }
  }

  /**
   * The question the view counted shows (`key`; null – none on it now): a question of another block than the one shown before – that one is
   * passed for good, and „Zmień” of another block is forgotten.
   */
  saw(key: string | null): void {
    if (key == null) return
    if (this.shown != null && this.shown !== key) add(this.passed, this.shown)
    if (this.again != null && this.again !== key) this.again = null
    this.shown = key
  }

  skip(key: string): void {
    add(this.skipped, key)
  }

  unskip(key: string): void {
    this.skipped.get(dayOf(key))?.delete(blockOf(key))
  }

  /** „Zmień”: the question of `key` again on this bar, though the log rates it. */
  change(key: string): void {
    this.unskip(key)
    this.again = key
  }

  /** The question of `key` answered or closed: „Zmień” of it done. */
  settled(key: string): void {
    if (this.again === key) this.again = null
  }

  isAgain(key: string): boolean {
    return this.again === key
  }
}

const dayOf = (key: string): string => key.slice(0, 10)
const blockOf = (key: string): string => key.slice(11)

function add(m: Map<string, Set<string>>, key: string): void {
  const day = dayOf(key)
  let s = m.get(day)
  if (!s) m.set(day, (s = new Set()))
  s.add(blockOf(key))
}

function keysOf(m: ReadonlyMap<string, ReadonlySet<string>>): ReadonlySet<string> {
  const out = new Set<string>()
  for (const [day, blocks] of m) for (const b of blocks) out.add(`${day}:${b}`)
  return out
}
