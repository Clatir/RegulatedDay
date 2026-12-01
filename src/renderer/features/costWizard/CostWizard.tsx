/**
 * The cost configurator (D722–D733): a window over the whole page of the settings („Ustawienia › Konfigurator kosztów · krok N z 6”), six steps –
 * 1 „Wzorce” (the scale and the three patterns of each pool), 2–5 the pools one by one (the list with sliders), 6 „Podsumowanie” (what changes,
 * one save). „Przerwij – szkic zostaje” on every step saves the draft and closes; Esc does the same. The draft lives in `wizardStore`.
 */
import { useEffect } from 'react'
import { useEscapeLayer } from '../../lib/escape'
import { LAST_STEP, poolOfStep, stepLine } from './wizardView'
import { flushDraft, pauseWizard, useWizard } from './wizardStore'
import { PatternsStep } from './PatternsStep'
import { PoolStep } from './PoolStep'
import { SummaryStep } from './SummaryStep'
import { useWizardItems } from './useWizardItems'

export function CostWizard() {
  const draft = useWizard((s) => s.draft)
  const items = useWizardItems()
  useEscapeLayer(true, () => void pauseWizard())
  // The window loses the focus or is hidden (leaving the program by its icon starts with a click outside the window): the draft is saved at once (T3546).
  useEffect(() => {
    const hidden = () => document.visibilityState === 'hidden' && flushDraft()
    window.addEventListener('blur', flushDraft)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      window.removeEventListener('blur', flushDraft)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [])
  if (!draft) return null
  const pool = poolOfStep(draft.step)
  return (
    <div className="flex min-h-[560px] flex-1 flex-col" data-testid="cost-wizard" data-step={draft.step}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-8 py-4">
        <span className="text-[13px] text-muted">Ustawienia</span>
        <span className="text-[13px] text-muted">›</span>
        <span className="text-[16px] font-medium">Konfigurator kosztów</span>
        <span className="text-[13px] text-muted" data-testid="cost-wizard-step">
          · {stepLine(draft.step)}
        </span>
        <span className="flex-1" />
        <button type="button" className="btn text-muted" onClick={() => void pauseWizard()} data-testid="cost-wizard-pause">
          Przerwij – szkic zostaje
        </button>
      </div>
      {draft.step === 0 && <PatternsStep draft={draft} items={items} />}
      {pool && <PoolStep key={pool} pool={pool} draft={draft} items={items} />}
      {draft.step === LAST_STEP && <SummaryStep draft={draft} items={items} />}
    </div>
  )
}
