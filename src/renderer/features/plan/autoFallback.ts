/**
 * TEMPORARY (stream S2u): a local copy of the engine's `autoOf` and `categoryAutoDefaults` (`src/shared/engine/blocks.ts`, stream S2, T5991 / T6000) and
 * of the fields they read, so the screens of „Zaczyna się sam” / „Kończy się sam” compile and are tested before the engine is merged. The coordinator
 * replaces the imports of this file (`AutoFields.tsx`, `CategoryRow.tsx`, the tests) with `@shared/engine/blocks` and deletes it; the semantics are the
 * engine's `selfRunOf` (D1041, D1043): an own value wins, else the subcategory's, else „auto” by the block – a fixed block starts and ends by itself,
 * a block of a session only ends (it waits for „Zacznij”, D192), a flexible one does neither; „Zaczyna się sam” turns „Kończy się sam” on.
 */
import type { CategoryRules } from '@shared/model/categories'
import type { PlanBlock } from '@shared/model/plan'

/** The fields the engine adds to a block (`PlanBlock`, a template's block, a series' block): true / false – its own; null or absent – from the subcategory. */
export type AutoBlock = Pick<PlanBlock, 'fixed'> & { autoStart?: boolean | null; autoEnd?: boolean | null }
/** The fields the engine adds to a subcategory's rules: true / false – set; absent – „auto”. */
export type AutoRules = Pick<CategoryRules, 'kind'> & { autoStart?: boolean; autoEnd?: boolean }

function selfRun(b: Pick<AutoBlock, 'fixed' | 'autoStart' | 'autoEnd'>, rules: AutoRules | undefined): { start: boolean; end: boolean } {
  const session = rules?.kind === 'session'
  const ownStart = typeof b.autoStart === 'boolean' ? b.autoStart : rules?.autoStart
  const ownEnd = typeof b.autoEnd === 'boolean' ? b.autoEnd : rules?.autoEnd
  const start = ownStart ?? (b.fixed && !session)
  return { start, end: start || (ownEnd ?? (b.fixed || session)) }
}

/** The values in force and whether each is the block's own. */
export function autoOf(block: AutoBlock, rules: AutoRules | undefined): { start: boolean; end: boolean; startOwn: boolean; endOwn: boolean } {
  const r = selfRun(block, rules)
  return { ...r, startOwn: typeof block.autoStart === 'boolean', endOwn: typeof block.autoEnd === 'boolean' }
}

/** What a subcategory gives its blocks without values of their own; `fixed` – the block is a fixed one (a session's block never starts by itself). */
export function categoryAutoDefaults(rules: AutoRules | undefined, fixed = false): { start: boolean; end: boolean } {
  return selfRun({ fixed: fixed || rules?.kind === 'session' }, rules)
}
