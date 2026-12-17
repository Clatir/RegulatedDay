/**
 * D1083 (replaces the two switches of D1041–D1043): „Zaczyna i kończy się sam” – the one switch of a block (its panel in „Dziś”, „Szablony”, a series,
 * the phone's sheet: one component, `AutoFields`) and of a subcategory (`CategoryAutoFields`, a row of „Kategorie”: the default of its blocks without a
 * value of their own). „tak” – the block starts at its hour and ends at its planned end by itself, „nie” – neither (it waits for „Zacznij” and asks
 * „Dalej?”). A block's switch is „jak podkategoria” (the value is the subcategory's – the engine's `autoOf`; the way back after its own value is that
 * choice, which writes `null`), „tak” or „nie”; a subcategory's – „domyślnie” (as before 1.64, by the block: `categoryAutoDefaults` – a session only
 * ends by itself, the one way that is no setting), „tak” or „nie”.
 */
import { Field, Segmented } from '../../components/ui'
import { autoOf, categoryAutoDefaults } from '@shared/engine/blocks'
import type { CategoryRules } from '@shared/model/categories'
import type { PlanBlock } from '@shared/model/plan'

type AutoBlock = Pick<PlanBlock, 'fixed' | 'autoStart'>
type AutoRules = Pick<CategoryRules, 'kind' | 'autoStart'>

export const AUTO_RUN_NAME = 'Zaczyna i kończy się sam'
/** A block that has begun: its start is history, the switch changes its end alone (D1083). */
export const AUTO_BEGUN_REASON = 'Blok już się zaczął – zmiana dotyczy tylko końca.'

/** What a screen writes: a boolean – the block's own value (a subcategory's), null – none again (the subcategory's, „domyślnie”). */
export interface AutoPatch {
  autoStart: boolean | null
}

type Mode = 'inherit' | 'yes' | 'no'
const MODE_VALUE: Record<Mode, boolean | null> = { inherit: null, yes: true, no: false }
const modeOf = (own: boolean | null | undefined): Mode => (typeof own === 'boolean' ? (own ? 'yes' : 'no') : 'inherit')

/** What the values in force are in words: „tak”, „nie”, or a session's default – it ends by itself and starts after „Zacznij”. */
function runWords(a: { start: boolean; end: boolean }): string {
  return a.start ? 'tak' : a.end ? 'kończy się sam, zaczyna po „Zacznij”' : 'nie'
}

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
 * The field of a block's panel. `rules` – its subcategory's (the value it has none of its own comes from there); `begun` – the block has begun
 * (running, paused or over): the switch then changes only its end (D1083: „tak” – it ends by itself at its planned end, „nie” – it asks „Dalej?”);
 * `readOnly` – a panel that cannot change.
 */
export function AutoFields({ block, rules, onChange, readOnly = false, begun = false, labelWidth = 92 }: { block: AutoBlock; rules: AutoRules | undefined; onChange: (patch: AutoPatch) => void; readOnly?: boolean; begun?: boolean; labelWidth?: number }) {
  const { own } = autoOf(block, rules)
  // What the block would have with no value of its own – the way back says it.
  const given = runWords(autoOf({ fixed: block.fixed }, rules))
  const hint = `${begun ? `${AUTO_BEGUN_REASON} ` : ''}${own ? 'Podkategoria' : 'Jak podkategoria'}: ${given}.`
  return (
    <Field label={AUTO_RUN_NAME} labelWidth={labelWidth} hint={hint} data-testid="block-auto-start-field">
      <AutoChoice value={modeOf(block.autoStart)} inheritLabel="jak podkategoria" onChange={(autoStart) => onChange({ autoStart })} name={AUTO_RUN_NAME} testId="block-auto-start" disabled={readOnly} />
    </Field>
  )
}

/** What a subcategory with no value set gives its blocks, in words: one sentence for a kind that does not tell fixed from flexible (a session), else both. */
export function autoDefaultText(rules: Pick<AutoRules, 'kind'>): string {
  const fixed = categoryAutoDefaults({ kind: rules.kind }, true)
  const flex = categoryAutoDefaults({ kind: rules.kind }, false)
  const words = (a: { start: boolean; end: boolean }, short: boolean): string => (a.start ? 'zaczyna się i kończy sam' : a.end ? 'kończy się sam, zaczyna po „Zacznij”' : short ? 'nie' : 'nie zaczyna się ani nie kończy sam')
  return fixed.start === flex.start && fixed.end === flex.end ? `Domyślnie: blok ${words(fixed, false)}.` : `Domyślnie: blok stały ${words(fixed, false)}, elastyczny ${words(flex, true)}.`
}

/**
 * The switch of a subcategory's row in „Kategorie”: the default of its blocks without a value of their own (a block's panel may change it). `onChange`
 * saves from today on, as the other defaults of the row (D662, D711).
 */
export function CategoryAutoFields({ rules, onChange }: { rules: AutoRules; onChange: (patch: AutoPatch) => void }) {
  const text = autoDefaultText(rules)
  return (
    <span
      className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted"
      data-testid="field-auto-run"
      data-hint={`Domyślnie dla bloków tej podkategorii (blok może mieć swoje) – zmiana od dziś. „Tak” – blok zaczyna się o swojej godzinie i kończy o planowanym końcu, „nie” – czeka na „Zacznij” i pyta „Dalej?”. ${text}`}
      title={text}
    >
      <span className="flex items-center gap-1">
        {AUTO_RUN_NAME}:
        <AutoChoice value={modeOf(rules.autoStart)} inheritLabel="domyślnie" onChange={(autoStart) => onChange({ autoStart })} name={`Podkategoria: ${AUTO_RUN_NAME}`} testId="category-auto-start" disabled={false} />
      </span>
    </span>
  )
}
