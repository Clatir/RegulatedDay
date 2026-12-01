/**
 * D711, D712: „Regeneracja po bloku: auto / zawsze / nigdy” – one switch for a block (its panel: „Dziś”, „Tydzień”, „3 dni”, a new block, „Szablony”,
 * a series), a subcategory and a routine (the default of their blocks without one of their own – `regenAfterOf`).
 */
import { REGEN_AFTER, REGEN_AFTER_LABEL, type RegenAfter } from '@shared/model/categories'
import { Segmented } from '../../components/ui'

/** The field's name wherever it stands. */
export const REGEN_AFTER_NAME = 'Regeneracja po bloku'

/** What the field of a block says when its value is not its own: „Jak podkategoria.”, „Jak rutyna.”. */
export const regenAfterFromText = (from: 'routine' | 'category'): string => (from === 'routine' ? 'Jak rutyna.' : 'Jak podkategoria.')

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
