/**
 * Steps 2–5, a pool at a time (D727, D728, D733, layout „B · lista z suwakami”): the tabs Głowa · Emocje · Bodźce · Ciało in the colours of the
 * pools with the counter „ustawione/wszystkie”, the filter, the search „Szukaj wydarzenia”, the header of the axis „← regeneruje · 0 · męczy →”
 * with the numbers of the words, and the list under the categories' headings. The rows are `PoolRow`.
 */
import { useMemo, useRef, useState } from 'react'
import { useCompact } from '../../components/compact'
import { hintValue, poolCount, type WizardDraft, type WizardItem } from '@shared/engine/costWizard'
import { costNumber } from '@shared/model/blockCosts'
import { POOLS, type Pool } from '@shared/model/categories'
import { cx, Segmented } from '../../components/ui'
import { poolColor } from '../plan/energyDraw'
import { axisPoints } from './axis'
import { PoolRow } from './PoolRow'
import { useWizardStored } from './costWizardSave'
import { feltMark, useFeltCosts } from './onScaleSave'
import { changeDraft, goToStep } from './wizardStore'
import { FILTERS, groupRows, movedKey, nextLabel, POOL_FULL_NAME, rowView, stepOfPool, visibleItems, withChoice, withoutValue, withValue, type PoolFilter } from './wizardView'
import { useTheme } from '../../store/machine'

/** The header over the axes: the numbers of the words at their places. */
export function AxisHeader({ scale }: { scale: WizardDraft['scale'] }) {
  return (
    <div className="relative h-7" data-testid="cost-axis-header">
      <span className="absolute left-0 top-0 text-sea">← regeneruje</span>
      <span className="absolute right-0 top-0 text-lamp">męczy →</span>
      {axisPoints(scale)
        .filter((p) => p.snaps)
        .map((p) => (
          <span key={p.value} className={cx('absolute top-[15px] -translate-x-1/2 font-mono text-[10px]', p.value === 0 && 'text-fg')} style={{ left: `${p.pos * 100}%` }}>
            {costNumber(p.value)}
          </span>
        ))}
    </div>
  )
}

export function PoolStep({ pool, draft, items }: { pool: Pool; draft: WizardDraft; items: readonly WizardItem[] }) {
  const theme = useTheme()
  const compact = useCompact()
  const { hint } = useWizardStored()
  // D734 p. 2: what the events actually cost by the check-ins – a mark on each row's axis.
  const felt = useFeltCosts()
  const [filter, setFilter] = useState<PoolFilter>('all')
  const [query, setQuery] = useState('')
  // The rows set while the filter „nieustawione” is on: they stay in the list until the filter changes or the focus leaves them (T3540).
  const [pinned, setPinned] = useState<readonly string[]>([])
  const list = useRef<HTMLDivElement>(null)
  const visible = useMemo(() => visibleItems(items, draft, pool, filter, query, pinned), [items, draft, pool, filter, query, pinned])
  const groups = useMemo(() => groupRows(visible), [visible])
  const names = useMemo(() => new Map(items.map((i) => [i.key, i.name])), [items])
  const shownKeys = useMemo(() => new Set(visible.map((i) => i.key)), [visible])
  // The row that takes Tab: the one focused last, else the first.
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const active = activeKey != null && shownKeys.has(activeKey) ? activeKey : (visible[0]?.key ?? null)
  const firstUnset = visible.find((i) => ['unset', 'ask'].includes(rowView(items, draft, i, pool).kind) && !i.parentKey)?.key ?? null
  const pin = (key: string) => setPinned((k) => (k.includes(key) ? k : [...k, key]))
  const move = (key: string, delta: 1 | -1) => {
    const to = movedKey(
      visible.map((i) => i.key),
      key,
      delta
    )
    if (to != null) list.current?.querySelector<HTMLElement>(`[data-axis="${CSS.escape(to)}"]`)?.focus()
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 px-8 phone:px-3 py-3" data-testid="cost-wizard-tabs">
        {POOLS.map((p) => {
          const n = poolCount(items, draft, p)
          const on = p === pool
          return (
            <button
              key={p}
              type="button"
              className={cx('rounded-md border-b-2 px-3 py-[7px] text-[14px] hover:bg-hover', on ? 'bg-raised font-medium' : 'border-transparent')}
              style={{ color: poolColor(p, theme), borderBottomColor: on ? poolColor(p, theme) : undefined }}
              aria-current={on ? 'step' : undefined}
              onClick={() => goToStep(stepOfPool(p))}
              data-testid={`cost-wizard-tab-${p}`}
            >
              {POOL_FULL_NAME[p]} · {n.set}/{n.all}
            </button>
          )
        })}
        <span className="flex-1" />
        <input className="input w-[200px]" value={query} onChange={(e) => setQuery(e.currentTarget.value)} placeholder="Szukaj wydarzenia" aria-label="Szukaj wydarzenia" data-testid="cost-wizard-search" />
        <span className="text-[12px] text-muted">Pokaż:</span>
        <Segmented<PoolFilter> value={filter} options={FILTERS.map((f) => ({ value: f.value, label: f.label }))} onChange={(f) => {
            setFilter(f)
            setPinned([])
          }} aria-label="Pokaż" data-testid="cost-wizard-filter" />
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-8 phone:px-3" data-hscroll="" ref={list} data-testid="cost-wizard-list">
        <div className="min-w-[760px]">
          <div className="grid grid-cols-[230px_minmax(300px,1fr)_56px_minmax(170px,240px)] items-end gap-x-4 px-2 pb-1.5 pt-1 text-[11px] text-muted">
            <span>Wydarzenie · typowy blok</span>
            <AxisHeader scale={draft.scale} />
            <span className="text-right" style={{ color: poolColor(pool, theme) }}>
              {POOL_FULL_NAME[pool]}
            </span>
            <span>Słowo · stan</span>
          </div>
          {groups.map((g) => (
            <div key={g.groupId} data-testid="cost-group" data-group={g.groupId}>
              <div className="label border-b border-line px-2 pb-1 pt-2">{g.groupName}</div>
              {g.items.map((it) => (
                <PoolRow
                  key={it.key}
                  it={it}
                  items={items}
                  draft={draft}
                  pool={pool}
                  parentName={it.parentKey ? (names.get(it.parentKey) ?? null) : null}
                  parentShown={it.parentKey != null && shownKeys.has(it.parentKey)}
                  tail={it.key === firstUnset ? ' · kliknij na osi' : ''}
                  hint={hintValue(hint, it.key, pool, items)}
                  felt={feltMark(felt, it.key, pool)}
                  active={it.key === active}
                  onFocus={() => setActiveKey(it.key)}
                  onValue={(x, v) => {
                    if (filter === 'unset') pin(x.key)
                    changeDraft((d) => withValue(d, x, pool, v))
                  }}
                  onClear={(x) => changeDraft((d) => withoutValue(d, x.key, pool))}
                  onLeave={(key) => setPinned((k) => (k.includes(key) ? k.filter((x) => x !== key) : k))}
                  onChoice={(x, c) => {
                    if (filter === 'unset') pin(x.key)
                    changeDraft((d) => withChoice(d, x.key, c))
                  }}
                  onMove={move}
                />
              ))}
            </div>
          ))}
          {!visible.length && (
            <p className="px-2 py-6 text-[13px] text-muted" data-testid="cost-wizard-empty">
              {query.trim() || filter !== 'all' ? 'Nic nie pasuje do filtra i szukania.' : 'Nie ma tu żadnych wydarzeń.'}
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2.5 border-t border-line px-8 phone:px-3 pb-[18px] pt-3">
        <span className="text-[12px] text-muted">{compact ? 'Dotknij miejsca na osi wiersza albo przeciągnij kropkę' : 'Kliknij miejsce na osi wiersza albo przeciągnij kropkę · ← → o 1 · ↑ ↓ następne wydarzenie · Delete – zdejmij'}</span>
        <span className="flex-1" />
        <button type="button" className="btn" onClick={() => goToStep(0)} data-testid="cost-wizard-patterns">
          Wzorce
        </button>
        {draft.step > 1 && (
          <button type="button" className="btn" onClick={() => goToStep((draft.step - 1) as WizardDraft['step'])} data-testid="cost-wizard-back">
            Wstecz
          </button>
        )}
        <button type="button" className="btn btn-accent" onClick={() => goToStep((draft.step + 1) as WizardDraft['step'])} data-testid="cost-wizard-next">
          {nextLabel(draft.step)}
        </button>
      </div>
    </>
  )
}
