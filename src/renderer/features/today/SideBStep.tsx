/**
 * „Strona B tygodnia” – the Monday row of the morning plan (spec „Plan poranny”, D322, D1108): „pokaż ▸” unfolds the table of the week that ended beside the
 * week before; preliminary until its Sunday is frozen. Seen or left out, „Zatwierdź” writes it into the day's `asked` – it does not come back that day on
 * any computer.
 */
import { useEffect, useState } from 'react'
import type { SideB } from '@shared/engine/sideB'
import { plDate } from '@shared/format'
import { addDays } from '@shared/time/zone'
import { useData } from '../../store/data'
import { sideBRows } from './sideBRows'

// When the Monday row stands: shared with the bar's „Zatwierdź” (D1109).
export { sideBShown } from '@shared/engine/morningInput'

export function SideBStep({ date }: { date: string }) {
  const rd = useData((s) => s.rd)
  const [b, setB] = useState<SideB | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    void window.rd
      .sideB()
      .then((x) => alive && setB(x))
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [date])
  if (!b)
    return (
      <span className="text-[12.5px] text-muted" data-testid="side-b-wait">
        {failed ? '„Strony B” nie da się teraz policzyć.' : 'Liczę „Stronę B”…'}
      </span>
    )
  const rows = sideBRows(b.totals, b.previous, rd)
  return (
    <div className="flex flex-col gap-2" data-testid="side-b-table">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-[12px] text-muted">
          {plDate(b.week)}–{plDate(addDays(b.week, 6))}
          {b.preliminary ? ' · wstępna – niedziela nie jest jeszcze zamrożona' : ''}
        </span>
      </div>
      <table className="w-full max-w-[720px] text-[12.5px]">
        <thead>
          <tr className="text-left text-muted">
            <th className="py-1 pr-3 font-normal" />
            <th className="py-1 pr-3 font-normal">ten tydzień</th>
            <th className="py-1 pr-3 font-normal">poprzedni</th>
            <th className="py-1 font-normal" />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-line">
              <td className="py-1 pr-3 text-muted">{r.label}</td>
              <td className="py-1 pr-3">{r.now}</td>
              <td className="py-1 pr-3 text-muted">{r.before}</td>
              <td className="py-1 text-muted" aria-label={r.arrow ? 'wobec poprzedniego' : undefined}>
                {r.arrow}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
