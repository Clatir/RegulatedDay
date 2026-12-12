/**
 * The variants of a subcategory in „Kategorie” (D510): each its name, its cost – four numbers (D524, each named by its pool – D525), or
 * „jak podkategoria” (the subcategory's, also after it changes) –, its place – one of the three, or „jak podkategoria” –, „Usuń” (an archive:
 * out of the choice, kept in the history) and „+ Wariant”. The variants are dated settings: every change is made in the turn of the save
 * from the settings in force from the date of „Od kiedy” (`saveVariants`, T1310, T1314); a change that changes nothing writes nothing. The
 * sections' „Sposoby regeneracji” of before D510 are the variants of „Regeneracja” here.
 */
import { useState } from 'react'
import type { CategoryRules, Place, Variant } from '@shared/model/categories'
import { addVariant, archiveVariant, changeVariant, VARIANT_NAME_MAX, type VariantEntry } from '@shared/model/categoryTree'
import { newId } from '@shared/model/ids'
import { Choice, TextField } from '../../components/fields'
import { Toggle, cx } from '../../components/ui'
import { useBusy } from '../../lib/busy'
import { variantKey } from '@shared/model/categoryGroup'
import { saveVariants } from './categoryTreeEdits'
import { variantKey as itemKey } from '@shared/engine/costWizard'
import { OnScaleButton } from '../costWizard/OnScaleButton'
import { CostNumbers, DefaultLengthField, VARIANT_PLACE_OPTIONS, VARIANT_PLACE_SAME } from './categoryFields'
import { REGEN_AFTER_NAME, RegenAfterChoice } from '../plan/RegenAfterField'
import { useData } from '../../store/data'
import { toast } from '../../store/ui'
import { variantLengthWhen } from '../plan/lengthSourceSave'
import type { TreeRowsOf } from './useTreeSelection'

function VariantRow({ categoryId, rules, v, rows }: { categoryId: string; rules: CategoryRules; v: Variant; rows?: TreeRowsOf }) {
  const edit = (change: (now: readonly Variant[]) => VariantEntry[] | null) => void saveVariants(categoryId, change)
  const today = useData((s) => s.view?.today ?? '')
  const own = v.costs ?? null
  // Its own background (T2715): a selected subcategory's colour does not show through it.
  return (
    <div
      className={cx('flex flex-wrap items-center gap-2 rounded-lg border border-line bg-panel px-2 py-1 data-[selected=true]:border-lamp data-[selected=true]:bg-lamp-soft', v.archived && 'border-dashed')}
      {...rows?.(variantKey(categoryId, v.id))}
      data-testid="variant-row"
      data-variant={v.id}
    >
      <TextField value={v.name} onCommit={(name) => edit((now) => changeVariant(now, v.id, { name }))} required max={VARIANT_NAME_MAX} shellClassName="w-[200px]" aria-label="Nazwa wariantu" data-testid="variant-name" />
      <Toggle checked={own == null} onChange={(same) => edit((now) => changeVariant(now, v.id, { costs: same ? null : { ...rules.costs } }))} label="koszt jak podkategoria" data-testid="variant-costs-same" />
      {own && <CostNumbers wheel="gesture" costs={own} named label={(pool) => `${v.name}: ${pool}`} onCommit={(p, value) => edit((now) => changeVariant(now, v.id, { costs: { ...(now.find((x) => x.id === v.id)?.costs ?? own), [p]: value } }))} />}
      {/* D735 p. 3: the variant on the scale of the others (T3598: also while it costs as its subcategory – the save gives it a cost of its own; an archived one is not on the list). */}
      {!v.archived && <OnScaleButton open={() => ({ target: { kind: 'item', key: itemKey(categoryId, v.id) } })} testId="variant-on-scale" />}
      {/* D662 (T3132): the variant's own default length from today (empty – its subcategory's). */}
      <DefaultLengthField
        value={v.defaultMin}
        label={`${v.name}: długość domyślna`}
        testId="variant-default-length"
        onCommit={(defaultMin) =>
          void (async () => {
            if (!today || !(await saveVariants(categoryId, (now) => changeVariant(now, v.id, { defaultMin }), { from: today, at: Date.now() }))) return
            // A later list of the variants holds another length (the bar „od jutra”, a rename): until when this one stands (as ✎, T1328).
            const when = variantLengthWhen(useData.getState().rd.settings, today, categoryId, v.id, defaultMin)
            if (when !== 'od dziś') toast(`Długość domyślna wariantu „${v.name}” ${when} – od następnego dnia obowiązuje późniejsza zmiana listy wariantów.`, 'info', 8000)
          })()
        }
      />
      {/* D713: „Regeneracja po bloku” of its blocks from today („auto” – as the subcategory). */}
      {rules.kind !== 'regen' && (
        <span className="flex items-center gap-1 text-[12px] text-muted" title="Domyślnie dla bloków tego wariantu („auto” – jak podkategoria) – zmiana od dziś">
          {REGEN_AFTER_NAME}:
          <RegenAfterChoice value={v.regenAfter ?? 'auto'} onChange={(mode) => edit((now) => changeVariant(now, v.id, { regenAfter: mode === 'auto' ? null : mode }))} testId="variant-regen-after" />
        </span>
      )}
      <Choice
        value={v.place ?? VARIANT_PLACE_SAME}
        options={[...VARIANT_PLACE_OPTIONS]}
        onChange={(place) => edit((now) => changeVariant(now, v.id, { place: place === VARIANT_PLACE_SAME ? null : (place as Place) }))}
        className="w-[230px]"
        aria-label="Miejsce wariantu"
        data-testid="variant-place"
      />
      <span className="flex-1" />
      {v.archived ? (
        <button type="button" className="text-[12px] text-muted hover:text-fg" onClick={() => edit((now) => archiveVariant(now, v.id, false))} data-testid="variant-restore">
          Przywróć
        </button>
      ) : (
        <button type="button" className="text-[12px] text-muted hover:text-fg" onClick={() => edit((now) => archiveVariant(now, v.id))} data-testid="variant-remove">
          Usuń
        </button>
      )}
    </div>
  )
}

export function VariantRows({ categoryId, rules, showArchived, rows }: { categoryId: string; rules: CategoryRules; showArchived: boolean; rows?: TreeRowsOf }) {
  const [name, setName] = useState('')
  const [busy, run] = useBusy()
  // The name is taken at once (a second click adds no second variant); it comes back when nothing was saved.
  const add = () =>
    run(async () => {
      const n = name.trim()
      if (!n) return
      setName('')
      const id = newId(10)
      if (!(await saveVariants(categoryId, (now) => addVariant(now, { id, name: n })))) setName(n)
    })
  const list = rules.variants.filter((v) => showArchived || !v.archived)
  return (
    <div className="flex flex-col gap-1.5" data-testid="variants">
      <span className="text-[12px] text-muted">Warianty (koszt i miejsce „jak podkategoria”, dopóki nie ustawisz własnych)</span>
      {list.map((v) => (
        <VariantRow key={v.id} categoryId={categoryId} rules={rules} v={v} rows={rows} />
      ))}
      <div className="flex items-center gap-2">
        <input className="input w-[220px]" value={name} maxLength={VARIANT_NAME_MAX} placeholder="+ Wariant" onChange={(e) => setName(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && void add()} data-testid="variant-new" />
        <button type="button" className="btn" disabled={!name.trim() || busy} onClick={() => void add()} data-testid="variant-add">
          Dodaj
        </button>
      </div>
    </div>
  )
}
