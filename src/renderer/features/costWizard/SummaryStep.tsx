/**
 * Step 6 „Podsumowanie” (D729, D733): the table „przed → po” of every event with a number set – a tick box on each row (the rows of „Zostaw” have
 * none), the name (a variant with „↳”), the four pools (a change in bold, no change grey, a pool copied from the base of an item with no cost of its own „przed → po” in the ordinary weight
 * – T3548, a negative one in the colour of regeneration) and
 * „Skąd”. An unticked row is struck through and grey. „Drabinka” lists the events of one pool from the lightest to the heaviest. The date of the
 * costs is the bar „Zmiana od” of the settings (the same one). „Zapisz N wydarzeń” – one save (`saveCosts`): the window closes only when it wrote something (N > 0);
 * nothing to write („Nic się nie zmienia”) or nothing sent – the window and its draft stay.
 */
import { useMemo, useState } from 'react'
import { ladder, summaryRows, type SummaryRow, type WizardDraft, type WizardItem } from '@shared/engine/costWizard'
import { POOLS, type Pool } from '@shared/model/categories'
import { Segmented, Toggle, cx } from '../../components/ui'
import { useBusy } from '../../lib/busy'
import { poolColor, POOL_LETTER } from '../plan/energyDraw'
import { FromBar } from '../settings/SharedSettings'
import { costNumber } from '@shared/model/blockCosts'
import { cellOf, COPIED_TITLE, POOL_FULL_NAME, sameCellHint, saveLabel, summaryTotals, totalsText, withTick } from './wizardView'
import { changeDraft, goToStep, saveCosts } from './wizardStore'
import { useTheme } from '../../store/machine'

const GRID = 'grid grid-cols-[40px_minmax(180px,260px)_repeat(4,minmax(80px,1fr))_150px] items-center gap-x-2 px-3'

function Cell({ row, pool, off, hint }: { row: SummaryRow; pool: Pool; off: boolean; hint: string | null }) {
  const c = cellOf(row, pool)
  const negative = c.after < 0 && !off
  // A pool written with the base's number (T3548): shown „przed → po” like a change, in the ordinary weight – nothing of it was asked for.
  if (c.copied && !c.changed)
    return (
      <span className={cx('tabular-nums', negative ? 'text-sea' : 'text-fg')} title={COPIED_TITLE} data-testid="summary-copied">
        {costNumber(c.before)} → {costNumber(c.after)}
      </span>
    )
  if (!c.changed) return <span className={cx('tabular-nums', negative ? 'text-sea' : 'text-muted')}>{costNumber(c.after)}</span>
  return (
    <span className={cx('font-medium tabular-nums', off ? 'text-muted line-through' : negative && 'text-sea')} title={hint ?? undefined} data-testid="summary-change">
      {costNumber(c.before)} → {costNumber(c.after)}
    </span>
  )
}

export function SummaryStep({ draft, items }: { draft: WizardDraft; items: readonly WizardItem[] }) {
  const theme = useTheme()
  const [busy, run] = useBusy()
  const [ladderOn, setLadderOn] = useState(false)
  const [ladderPool, setLadderPool] = useState<Pool>('head')
  const rows = useMemo(() => summaryRows(items, draft), [items, draft])
  const shown = useMemo(() => (ladderOn ? ladder(rows, ladderPool) : rows), [rows, ladderOn, ladderPool])
  const totals = summaryTotals(rows)
  const save = () => run(() => saveCosts(items))
  return (
    <>
      <div className="px-8 phone:px-3 pb-2.5 pt-4">
        <h1 className="text-[20px] font-medium">Sprawdź, co się zmieni</h1>
        <p className="mt-1.5 text-[13px] text-muted">Nic nie jest jeszcze zapisane. Odznacz wydarzenie, którego nie chcesz zmieniać. Pogrubione – zmiana, szare – bez zmian, zwykłe „3 → 3” – przestaje dziedziczyć z podkategorii.</p>
      </div>
      <div className="flex flex-wrap items-center gap-3 px-8 phone:px-3 pb-2.5">
        <FromBar />
        <Toggle checked={ladderOn} onChange={setLadderOn} label="drabinka" data-testid="cost-wizard-ladder" />
        {ladderOn && (
          <Segmented<Pool>
            value={ladderPool}
            options={POOLS.map((p) => ({ value: p, label: POOL_FULL_NAME[p] }))}
            onChange={setLadderPool}
            aria-label="Pula drabinki"
            data-testid="cost-wizard-ladder-pool"
          />
        )}
        {ladderOn && <span className="text-[12px] text-muted">od najlżejszego do najcięższego</span>}
      </div>
      <div className="mx-8 min-h-0 flex-1 overflow-auto rounded-lg border border-line text-[13px]" data-testid="cost-wizard-summary">
        <div className={cx(GRID, 'sticky top-0 h-[38px] bg-panel text-[12px] text-muted')}>
          <span />
          <span>Wydarzenie</span>
          {POOLS.map((p) => (
            <span key={p} style={{ color: poolColor(p, theme) }} title={POOL_LETTER[p]}>
              {POOL_FULL_NAME[p]}
            </span>
          ))}
          <span>Skąd</span>
        </div>
        {shown.map((r) => {
          const ticked = !draft.unticked.includes(r.key)
          const off = !r.kept && !ticked
          return (
            <div key={r.key} className={cx(GRID, 'min-h-9 border-t border-panel', off && 'bg-panel/40')} data-testid="summary-row" data-key={r.key} data-writes={r.writes} data-off={off}>
              {r.kept ? (
                <span />
              ) : (
                <input type="checkbox" className="accent-lamp" checked={ticked} onChange={(e) => changeDraft((d) => withTick(d, r.key, e.currentTarget.checked))} aria-label={`Zapisz ${r.name}`} data-testid="summary-tick" />
              )}
              <span className={cx('truncate', (off || r.kept) && 'text-muted')} title={r.name}>
                {r.kind === 'variant' ? `↳ ${r.name}` : r.name}
              </span>
              {POOLS.map((p) => (
                <Cell key={p} row={r} pool={p} off={off} hint={sameCellHint(r, rows, items, p)} />
              ))}
              <span className="text-muted" data-testid="summary-source">
                {r.source}
              </span>
            </div>
          )
        })}
        {!shown.length && (
          <p className="px-3 py-6 text-muted" data-testid="summary-empty">
            Nic jeszcze nie ustawiłeś – wróć do list i wybierz miejsca na osiach.
          </p>
        )}
        {shown.length > 0 && (
          <div className="flex h-9 items-center border-t border-panel px-3 text-[12px] text-muted" data-testid="summary-total">
            {totalsText(totals)}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2.5 px-8 phone:px-3 pb-[18px] pt-4">
        <span className="text-[12px] text-muted">Po zapisie dymek „Zapisano koszty N wydarzeń · Cofnij”. Ręczna edycja kosztów działa jak dotąd.</span>
        <span className="flex-1" />
        <button type="button" className="btn" onClick={() => goToStep(4)} data-testid="cost-wizard-back">
          Wstecz
        </button>
        <button type="button" className="btn btn-accent" disabled={busy || totals.events === 0} onClick={() => void save()} data-testid="cost-wizard-save">
          {saveLabel(totals.events)}
        </button>
      </div>
    </>
  )
}
