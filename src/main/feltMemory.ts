/**
 * The bar's memory of „Jak poszło?” (D911, T5061, T5066, T5068): what this computer's bar holds of the questions – never written anywhere, gone with a
 * restart of the app. Kept per day of the block asked of (`<dzień>:<blok>` – the id of the line without its kind) – the bar goes from the day before
 * to today and back (D715) and today's bar asks of the day before's block ended after 04:00 (T5067) – and dropped only for days older than yesterday.
 * - „×” (`skip`) puts the question of a block away; „Oceń jednak” (`unskip`) brings it back.
 * - „Zmień” (`change`) asks again of a block the log rates – until the question goes to another block (`saw`).
 * - A question the bar showed and the end of a later block took the place of (`saw`) never comes back – also when that later block begins again
 *   or its end is taken back (T5066). T6135: the bar's choice goes ahead to a block ended later than the one noted as shown (`chose`) – also when no
 *   question of it stands (rated – also elsewhere and seen first with its rating –, skipped, „mniej pytań”, a stable category): it takes that place
 *   all the same. A choice going back to a block ended earlier (the end of a later block taken back) takes nothing – the one noted stays.
 * - D930 (T5171): the question „Oceń jednak” / „Zmień” brought back and the instant of that click (`back`) – its 10 min count from it, not from its
 *   block's end; forgotten once the question goes to another block.
 */
import type { FeltBack } from '@shared/widget'
import { addDays } from '@shared/time/zone'

export class FeltMemory {
  private readonly skipped = new Map<string, Set<string>>()
  private readonly passed = new Map<string, Set<string>>()
  private again: string | null = null
  /** The block noted as shown (`<dzień>:<blok>`) and its end (`endAt`, ms – the choice's order, `feltChoice`). */
  private shown: { key: string; endAt: number } | null = null
  private back: FeltBack | null = null

  /** Forgets the days older than the day before `today` (the bar's logical today). */
  prune(today: string): void {
    const from = addDays(today, -1)
    for (const m of [this.skipped, this.passed]) for (const day of [...m.keys()]) if (day < from) m.delete(day)
    if (this.again && dayOf(this.again) < from) this.again = null
    if (this.shown && dayOf(this.shown.key) < from) this.shown = null
    if (this.back && dayOf(this.back.key) < from) this.back = null
  }

  /** What the bar's view asks with (`EngineInput.felt`): the keys `<dzień>:<blok>`. */
  input(): { skipped: ReadonlySet<string>; passed: ReadonlySet<string>; again: string | null; back: FeltBack | null } {
    return { skipped: keysOf(this.skipped), passed: keysOf(this.passed), again: this.again, back: this.back }
  }

  /**
   * The question the view counted shows (`key`, its block ended at `endAt`): a question of another block than the one noted before – that one is
   * passed for good, and „Zmień” / „Oceń jednak” of another block is forgotten.
   */
  saw(key: string, endAt: number): void {
    if (this.shown != null && this.shown.key !== key) add(this.passed, this.shown.key)
    if (this.again != null && this.again !== key) this.again = null
    if (this.back != null && this.back.key !== key) this.back = null
    this.shown = { key, endAt }
  }

  /**
   * T6135: the block the bar asks of now (`key`, ended at `endAt`) while the view shows no question of it: as `saw` when it ended later than the block
   * noted as shown, or nothing was noted yet; one ended earlier or at the same instant (a later end taken back) – nothing. The same block – its end noted.
   */
  chose(key: string, endAt: number): void {
    if (this.shown?.key === key) this.shown = { key, endAt }
    else if (this.shown == null || endAt > this.shown.endAt) this.saw(key, endAt)
  }

  skip(key: string): void {
    add(this.skipped, key)
  }

  /** „Oceń jednak” at `at` (ms, the bar's clock): the question of `key` back on this bar – for 10 min from now (D930). */
  unskip(key: string, at: number): void {
    this.skipped.get(dayOf(key))?.delete(blockOf(key))
    this.back = { key, at }
  }

  /** „Zmień” at `at` (ms): the question of `key` again on this bar, though the log rates it – for 10 min from now (D930). */
  change(key: string, at: number): void {
    this.unskip(key, at)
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
