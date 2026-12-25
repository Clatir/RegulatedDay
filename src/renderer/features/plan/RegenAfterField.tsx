/**
 * D711–D713: „Regeneracja po bloku: auto / zawsze / nigdy” – one switch for a block (its panel in „Dziś”, a new block, „Szablony”, a series; the window of
 * a tile's cost and a new block of „Tydzień” and „3 dni”), a routine, a variant and a subcategory (the default of their blocks without one of their own –
 * `regenAfterOf`).
 */
import { regenAfterSource } from '@shared/engine/decompress'
import { REGEN_AFTER, REGEN_AFTER_LABEL, type CategoryRules, type RegenAfter } from '@shared/model/categories'
import type { PlanBlock } from '@shared/model/plan'
import type { Routine } from '@shared/model/routines'
import { Segmented } from '../../components/ui'

/** The field's name wherever it stands. */
export const REGEN_AFTER_NAME = 'Regeneracja po bloku'

/** What the field of a block says when its value is not its own: „Jak rutyna.”, „Jak wariant.”, „Jak podkategoria.”. */
export const regenAfterFromText = (from: 'routine' | 'variant' | 'category'): string => (from === 'routine' ? 'Jak rutyna.' : from === 'variant' ? 'Jak wariant.' : 'Jak podkategoria.')

/** A block's switch as shown: its value (own, else its routine's, variant's, subcategory's, else „auto”) and the words of where it comes from (none of a routine
 * while „Rutyny” are put away, D1130 – the value stays). */
export function regenAfterOfBlock(b: Pick<PlanBlock, 'regenAfter' | 'routine' | 'variantId'>, rules: CategoryRules | undefined, routines: readonly Routine[], routinesOn = true): { mode: RegenAfter; hint?: string } {
  const r = b.routine ? routines.find((x) => x.id === b.routine) : undefined
  const src = regenAfterSource(b, rules, r?.regenAfter ? { [r.id]: r.regenAfter } : undefined)
  return src && src.from !== 'own' && (routinesOn || src.from !== 'routine') ? { mode: src.mode, hint: regenAfterFromText(src.from) } : { mode: src?.mode ?? 'auto' }
}

export function RegenAfterChoice({ value, onChange, testId, disabled = false }: { value: RegenAfter; onChange: (v: RegenAfter) => void; testId: string; disabled?: boolean }) {
  return (
    <Segmented
      value={value}
      options={REGEN_AFTER.map((v) => ({ value: v, label: REGEN_AFTER_LABEL[v], disabled }))}
      onChange={(v) => {
        if (!disabled) onChange(v)
      }}
      aria-label={REGEN_AFTER_NAME}
      data-testid={testId}
    />
  )
}
