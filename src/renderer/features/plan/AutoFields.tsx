/**
 * D1041–D1043: „Zaczyna się sam” and „Kończy się sam” – the two switches of a block (its panel in „Dziś”, „Szablony”, a series, the phone's sheet: one
 * component, `AutoFields`) and of a subcategory (`CategoryAutoFields`, a row of „Kategorie”: the default of its blocks without a value of their own).
 * A block's switch is „jak podkategoria” (the value is the subcategory's – the engine's `autoOf`; the way back after its own value is that choice,
 * which writes `null`), „tak” or „nie”; a subcategory's – „domyślnie” (as before 1.64, by the block: `categoryAutoDefaults`), „tak” or „nie”.
 * „Zaczyna się sam” on turns „Kończy się sam” on and locks it there (D1041): the switch shows „tak”, disabled, with the reason.
 */
import { Field, Segmented } from '../../components/ui'
import { autoOf, categoryAutoDefaults } from '@shared/engine/blocks'
import type { CategoryRules } from '@shared/model/categories'
import type { PlanBlock } from '@shared/model/plan'

type AutoBlock = Pick<PlanBlock, 'fixed' | 'autoStart' | 'autoEnd'>
type AutoRules = Pick<CategoryRules, 'kind' | 'autoStart' | 'autoEnd'>

export const AUTO_START_NAME = 'Zaczyna się sam'
export const AUTO_END_NAME = 'Kończy się sam'
/** Why „Kończy się sam” cannot be turned off while „Zaczyna się sam” is on. */
export const AUTO_LOCK_REASON = 'Zaczyna się sam, więc kończy się też sam.'
/** Why a block that has begun has no „Zaczyna się sam” to change. */
export const AUTO_BEGUN_REASON = 'Blok już się zaczął.'

/** What a screen writes: a boolean – the block's own value (a subcategory's), null – none again (the subcategory's, „domyślnie”). */
export interface AutoPatch {
  autoStart?: boolean | null
  autoEnd?: boolean | null
}

type Mode = 'inherit' | 'yes' | 'no'
const MODE_VALUE: Record<Mode, boolean | null> = { inherit: null, yes: true, no: false }
const modeOf = (own: boolean | null | undefined): Mode => (typeof own === 'boolean' ? (own ? 'yes' : 'no') : 'inherit')
const yesNo = (v: boolean): string => (v ? 'tak' : 'nie')

function AutoChoice({ value, inheritLabel, onChange, name, testId, disabled }: { value: Mode; inheritLabel: string; onChange: (v: boolean | null) => void; name: string; testId: string; disabled: boolean }) {
  const options: Array<{ value: Mode; label: string }> = [
    { value: 'inherit', label: inheritLabel },
    { value: 'yes', label: 'tak' },
    { value: 'no', label: 'nie' }
  ]
  return (
    <Segmented
      value={value}
      options={options.map((o) => ({ ...o, disabled }))}
      onChange={(v) => {
        if (!disabled) onChange(MODE_VALUE[v])
      }}
      aria-label={name}
      data-testid={testId}
    />
  )
}

/**
 * The two fields of a block's panel. `rules` – its subcategory's (the values it has none of its own come from there); `begun` – the block has begun
 * (running, paused or over): „Zaczyna się sam” is history then; `readOnly` – a panel that cannot change.
 */
export function AutoFields({ block, rules, onChange, readOnly = false, begun = false, labelWidth = 92 }: { block: AutoBlock; rules: AutoRules | undefined; onChange: (patch: AutoPatch) => void; readOnly?: boolean; begun?: boolean; labelWidth?: number }) {
  const now = autoOf(block, rules)
  // What the block would have with no value of its own – the way back says it.
  const given = autoOf({ fixed: block.fixed }, rules)
  const startHint = begun ? AUTO_BEGUN_REASON : now.startOwn ? `Podkategoria: ${yesNo(given.start)}.` : `Jak podkategoria: ${yesNo(given.start)}.`
  const endHint = now.start ? AUTO_LOCK_REASON : now.endOwn ? `Podkategoria: ${yesNo(given.end)}.` : `Jak podkategoria: ${yesNo(given.end)}.`
  return (
    <>
      <Field label={AUTO_START_NAME} labelWidth={labelWidth} hint={startHint} data-testid="block-auto-start-field">
        <AutoChoice value={modeOf(block.autoStart)} inheritLabel="jak podkategoria" onChange={(autoStart) => onChange({ autoStart })} name={AUTO_START_NAME} testId="block-auto-start" disabled={readOnly || begun} />
      </Field>
      <Field label={AUTO_END_NAME} labelWidth={labelWidth} hint={endHint} data-testid="block-auto-end-field">
        {/* D1041: locked on while the start is by itself – whatever the field holds, the block ends by itself. */}
        <AutoChoice value={now.start ? 'yes' : modeOf(block.autoEnd)} inheritLabel="jak podkategoria" onChange={(autoEnd) => onChange({ autoEnd })} name={AUTO_END_NAME} testId="block-auto-end" disabled={readOnly || now.start} />
      </Field>
    </>
  )
}

/** What a subcategory with no value set gives its blocks, in words: one sentence for a kind that does not tell fixed from flexible (a session), else both. */
export function autoDefaultText(rules: Pick<AutoRules, 'kind'>): string {
  const fixed = categoryAutoDefaults({ kind: rules.kind }, true)
  const flex = categoryAutoDefaults({ kind: rules.kind }, false)
  const words = (a: { start: boolean; end: boolean }): string => (a.start ? 'zaczyna się i kończy sam' : a.end ? 'zaczyna się po „Zacznij”, kończy sam' : 'nie zaczyna się ani nie kończy sam')
  return fixed.start === flex.start && fixed.end === flex.end ? `Domyślnie: blok ${words(fixed)}.` : `Domyślnie: blok stały ${words(fixed)}, elastyczny ${words(flex)}.`
}

/**
 * The two switches of a subcategory's row in „Kategorie”: the default of its blocks without a value of their own (a block's panel may change it). `onChange`
 * saves from today on, as the other defaults of the row (D662, D711).
 */
export function CategoryAutoFields({ rules, onChange }: { rules: AutoRules; onChange: (patch: AutoPatch) => void }) {
  const lockedOn = rules.autoStart === true
  const text = autoDefaultText(rules)
  return (
    <span
      className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted"
      data-testid="field-auto-run"
      data-hint={`Domyślnie dla bloków tej podkategorii (blok może mieć swoje) – zmiana od dziś. ${text} „Zaczyna się sam” włącza „Kończy się sam”.`}
      title={text}
    >
      <span className="flex items-center gap-1">
        {AUTO_START_NAME}:
        <AutoChoice value={modeOf(rules.autoStart)} inheritLabel="domyślnie" onChange={(autoStart) => onChange({ autoStart })} name={`Podkategoria: ${AUTO_START_NAME}`} testId="category-auto-start" disabled={false} />
      </span>
      <span className="flex items-center gap-1" title={lockedOn ? AUTO_LOCK_REASON : undefined}>
        {AUTO_END_NAME}:
        <AutoChoice value={lockedOn ? 'yes' : modeOf(rules.autoEnd)} inheritLabel="domyślnie" onChange={(autoEnd) => onChange({ autoEnd })} name={`Podkategoria: ${AUTO_END_NAME}`} testId="category-auto-end" disabled={lockedOn} />
      </span>
    </span>
  )
}
