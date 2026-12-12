/**
 * Step 1 „Wzorce” (D725, D726): on the left the scale – six numbers (a wrong one: a red frame, the scale stays as it was) and the regeneration
 * as the same numbers below zero; on the right a card of each pool (its colour on top) with three patterns – light, heavy and, if you want,
 * one that regenerates: the event and the word, the number of the word beside. The patterns stay on the sliders as the points of reference.
 */
import { useMemo, useState } from 'react'
import { COST_WORDS, wordValue, type PoolPatterns, type WizardDraft, type WizardItem, type WizardScale } from '@shared/engine/costWizard'
import { costNumber } from '@shared/model/blockCosts'
import { POOLS, type Pool } from '@shared/model/categories'
import { Choice } from '../../components/fields'
import { poolColor } from '../plan/energyDraw'
import { saveScale, useWizardStored } from './costWizardSave'
import { changeDraft, goToStep } from './wizardStore'
import { dayMonth, DEFAULT_WORD, nextLabel, PATTERN_SLOTS, POOL_FULL_NAME, regenLine, SLOT_NAMES, typedScale, withPattern, withScale, wordLabel, wordSteps, type PatternSlot } from './wizardView'
import { useTheme } from '../../store/machine'

const SCALE_ERROR = 'Sześć liczb całkowitych od 1 do 100, każda większa od poprzedniej.'

/** The options of the event lists: every item under its group, a variant with „↳”. */
function itemGroups(items: readonly WizardItem[]): Array<{ label: string; options: Array<{ value: string; label: string }> }> {
  const out: Array<{ label: string; options: Array<{ value: string; label: string }> }> = []
  for (const it of items) {
    let g = out.find((x) => x.label === it.groupName)
    if (!g) out.push((g = { label: it.groupName, options: [] }))
    g.options.push({ value: it.key, label: it.parentKey ? `↳ ${it.name}` : it.name })
  }
  return out
}

function ScaleCard({ draft, texts, setTexts, wrong }: { draft: WizardDraft; texts: string[]; setTexts: (t: string[]) => void; wrong: boolean[] }) {
  const onType = (i: number, v: string) => {
    const next = texts.map((t, k) => (k === i ? v : t))
    setTexts(next)
    const t = typedScale(next)
    if (t.scale) changeDraft((d) => withScale(d, t.scale!))
  }
  return (
    <div className="flex w-[250px] shrink-0 flex-col phone:w-full gap-1.5 self-start rounded-lg border border-line bg-panel px-4 py-3.5 text-[13px]" data-testid="cost-wizard-scale">
      <div className="mb-1 text-[12px] text-muted">Skala – koszt typowego bloku</div>
      {COST_WORDS.map((w, i) => (
        <div key={w} className="flex items-center justify-between gap-2">
          <label htmlFor={`cost-wizard-scale-${i}`}>{w}</label>
          <input
            id={`cost-wizard-scale-${i}`}
            className="input w-[56px] text-right font-mono"
            inputMode="numeric"
            value={texts[i]}
            onChange={(e) => onType(i, e.currentTarget.value)}
            aria-invalid={wrong[i]}
            data-testid={`cost-wizard-scale-${i}`}
          />
        </div>
      ))}
      {wrong.some(Boolean) && (
        <p className="text-[12px] text-rose" role="alert" data-testid="cost-wizard-scale-error">
          {SCALE_ERROR}
        </p>
      )}
      <div className="my-1.5 h-px bg-line" />
      <div className="text-[12px] text-sea">Regeneracja – te same liczby z minusem</div>
      <div className="text-[12px] leading-relaxed text-muted" data-testid="cost-wizard-regen-line">
        {regenLine(draft.scale)}
      </div>
      <div className="mt-2 text-[12px] text-muted">Liczby zapamiętują się na następny raz.</div>
    </div>
  )
}

function PatternRow({ slot, pool, patterns, scale, groups }: { slot: PatternSlot; pool: Pool; patterns: PoolPatterns; scale: WizardScale; groups: ReturnType<typeof itemGroups> }) {
  const theme = useTheme()
  const pick = patterns[slot]
  const regen = slot === 'regen'
  const color = regen ? poolColor('senses', theme) : poolColor(pool, theme)
  const name = `${SLOT_NAMES[slot]} wzorzec – ${POOL_FULL_NAME[pool].toLowerCase()}`
  const onItem = (key: string) => changeDraft((d) => withPattern(d, pool, slot, key === '' ? null : { key, word: d.patterns[pool][slot]?.word ?? DEFAULT_WORD[slot] }))
  const onWord = (v: string) => pick && changeDraft((d) => withPattern(d, pool, slot, { key: pick.key, word: Number(v) as (typeof pick)['word'] }))
  return (
    <div className="flex items-center gap-2 phone:flex-wrap" data-testid={`cost-wizard-pattern-${pool}-${slot}`}>
      <span className={`w-[92px] shrink-0 phone:w-full ${regen ? 'text-sea' : 'text-muted'}`}>{SLOT_NAMES[slot]}</span>
      <Choice
        value={pick?.key ?? null}
        groups={groups}
        options={regen && pick ? [{ value: '', label: '— bez wzorca —' }] : []}
        onChange={onItem}
        placeholder={regen ? '— bez wzorca —' : '— wybierz —'}
        className="min-w-0 flex-1 phone:basis-full"
        aria-label={name}
        data-testid={`cost-wizard-item-${pool}-${slot}`}
      />
      <Choice
        value={pick ? String(pick.word) : null}
        options={wordSteps(slot).map((w) => ({ value: String(w), label: wordLabel(w) }))}
        onChange={onWord}
        disabled={!pick}
        placeholder="słowo"
        className="w-[120px] shrink-0 phone:min-w-0 phone:flex-1"
        aria-label={`${name}: słowo`}
        data-testid={`cost-wizard-word-${pool}-${slot}`}
      />
      <span className="w-9 shrink-0 text-right font-mono" style={{ color }} data-testid={`cost-wizard-number-${pool}-${slot}`}>
        {pick ? costNumber(wordValue(scale, pick.word)) : ''}
      </span>
    </div>
  )
}

export function PatternsStep({ draft, items }: { draft: WizardDraft; items: readonly WizardItem[] }) {
  const theme = useTheme()
  const { hint } = useWizardStored()
  const [texts, setTexts] = useState<string[]>(() => draft.scale.map(String))
  const { scale, wrong } = typedScale(texts)
  const groups = useMemo(() => itemGroups(items), [items])
  const next = () => {
    if (!scale) return
    void saveScale(scale)
    goToStep(1)
  }
  return (
    <>
      <div className="px-8 phone:px-3 pb-1 pt-4">
        <h1 className="text-[20px] font-medium">Wybierz wydarzenia, do których będziesz porównywać resztę</h1>
        <p className="mt-1.5 text-[13px] text-muted">Dla każdej puli: jedno lekkie, jedno ciężkie i – jeśli chcesz – jedno, które regeneruje. Słowo zamienia się na liczbę ze skali po lewej.</p>
      </div>
      <div className="flex min-h-0 flex-1 flex-wrap gap-5 px-8 phone:px-3 py-4">
        <ScaleCard draft={draft} texts={texts} setTexts={setTexts} wrong={wrong} />
        <div className="grid min-w-[520px] flex-1 phone:min-w-0 grid-cols-1 gap-3.5 xl:grid-cols-2">
          {POOLS.map((pool) => (
            <div
              key={pool}
              className="flex flex-col gap-2.5 self-start rounded-lg border border-t-[3px] border-line bg-panel px-4 py-3.5 text-[13px]"
              style={{ borderTopColor: poolColor(pool, theme) }}
              data-testid={`cost-wizard-card-${pool}`}
            >
              <div className="text-[15px] font-medium" style={{ color: poolColor(pool, theme) }}>
                {POOL_FULL_NAME[pool]}
              </div>
              {PATTERN_SLOTS.map((slot) => (
                <PatternRow key={slot} slot={slot} pool={pool} patterns={draft.patterns[pool]} scale={draft.scale} groups={groups} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2.5 px-8 phone:px-3 pb-[18px]">
        {hint && (
          <span className="text-[12px] text-muted" data-testid="cost-wizard-hint">
            Podpowiedź z poprzedniego przebiegu: wzorce jak ostatnio ({dayMonth(hint.saved)}).
          </span>
        )}
        <span className="flex-1" />
        <button type="button" className="btn btn-accent" disabled={!scale} onClick={next} data-testid="cost-wizard-next">
          {nextLabel(0)}
        </button>
      </div>
    </>
  )
}
