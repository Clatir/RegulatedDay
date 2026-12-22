/**
 * Statystyki (D358, spec „Etap 2”): the patterns of your energy, the accuracy of your estimates, the time of requests by
 * person and the boundaries kept – each with a bar chart and the table under it, over the frozen days of a period (4
 * weeks, 3 months, from the beginning). Only confirmed days, no judgement, no comparison with anyone, no change of any
 * cost. Too few frozen days: it says so instead of numbers. The main process counts the days (the helper process).
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { StatsPeriod, StatsResult } from '@shared/engine/stats'
import { MIN_STATS_DAYS } from '@shared/engine/stats'
import { formatNumber } from '@shared/format'
import { categoryName, personName } from '@shared/model/rd'
import { settingsOn } from '@shared/model/settings'
import { poolColor } from '@shared/theme'
import { logicalDayOf } from '@shared/time/day'
import { useCompact } from '../../components/compact'
import { OldLogsLine } from '../../components/OldLogsLine'
import { EmptyState, Section, Segmented } from '../../components/ui'
import { useData } from '../../store/data'
import { useTheme } from '../../store/machine'
import { BarChart, BoundaryChart } from './Charts'
import {
  accuracyBars,
  accuracyNote,
  axisOf,
  checkinsText,
  statsNote,
  ENERGY_AXIS,
  energyText,
  feltAnswersText,
  feltBars,
  feltDefaultNote,
  feltShareText,
  hourLabel,
  lastWeeks,
  MAX_WEEKS,
  meanBars,
  missingNote,
  minutesText,
  percentText,
  PERIOD_OPTIONS,
  personBars,
  ratioText,
  SHARE_AXIS,
  plainTooLittle,
  tooLittle,
  weekdayLong,
  weekdayShort,
  weekLabel,
  BOUNDARY_PARTS
} from './statsView'

type Loaded = { period: StatsPeriod; result: StatsResult } | 'failed' | null

/** The headings of the table a row belongs to – on the phone (TEL5, T4263) a table is cards: the first cell is the title, the others „heading: value”. */
const TableHead = createContext<string[]>([])

export function Table({ head, children, testId }: { head: string[]; children: ReactNode; testId: string }) {
  const compact = useCompact()
  if (compact)
    return (
      <TableHead.Provider value={head}>
        <div className="flex flex-col gap-1.5" data-testid={testId} data-cards="">
          {children}
        </div>
      </TableHead.Provider>
    )
  return (
    <table className="w-full max-w-[720px] text-[12.5px]" data-testid={testId}>
      <thead>
        <tr className="text-left text-[12px] text-muted">
          {head.map((h, i) => (
            <th key={h} className={i ? 'py-1 pr-3 text-right font-normal' : 'py-1 pr-3 font-normal'}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  )
}

export function Row({ cells }: { cells: ReactNode[] }) {
  const head = useContext(TableHead)
  const compact = useCompact()
  if (compact)
    return (
      <div className="flex flex-col gap-0.5 rounded-lg border border-line bg-panel px-3 py-2 text-[12.5px]" data-testid="stats-card">
        <span className="font-medium">{cells[0]}</span>
        {cells.slice(1).map((c, i) => (
          <span key={i} className="flex justify-between gap-3">
            <span className="text-muted">{head[i + 1]}</span>
            <span className="num text-right">{c}</span>
          </span>
        ))}
      </div>
    )
  return <TableRow cells={cells} />
}

const TableRow = ({ cells }: { cells: ReactNode[] }) => (
  <tr className="border-t border-line">
    {cells.map((c, i) => (
      <td key={i} className={i ? 'num py-1 pr-3 text-right' : 'py-1 pr-3'}>
        {c}
      </td>
    ))}
  </tr>
)

const Note = ({ children, testId }: { children: ReactNode; testId?: string }) => (
  <p className="text-[12px] text-muted" data-testid={testId}>
    {children}
  </p>
)

const Sub = ({ children }: { children: ReactNode }) => <h3 className="text-[12.5px] font-medium">{children}</h3>

export function StatsPage() {
  const compact = useCompact()
  const theme = useTheme()
  const rd = useData((s) => s.rd)
  const today = useData((s) => s.view?.today ?? '')
  const [period, setPeriod] = useState<StatsPeriod>('4w')
  const [tries, setTries] = useState(0)
  const [loaded, setLoaded] = useState<Loaded>(null)
  useEffect(() => {
    let alive = true
    setLoaded(null)
    window.rd
      .stats(period)
      .then((result) => alive && setLoaded({ period, result }))
      .catch(() => alive && setLoaded('failed'))
    return () => {
      alive = false
    }
  }, [period, tries])

  const result = loaded && loaded !== 'failed' ? loaded.result : null
  const category = (id: string) => categoryName(rd, id)
  const person = (id: string) => (id === '?' ? 'Bez osoby' : personName(rd, id))
  const weeks = lastWeeks(result?.boundaries.weeks ?? [])
  const little = result ? tooLittle(result, MIN_STATS_DAYS, compact) : null
  const felt = result ? feltBars(result.energy.felt, category) : []
  const people = result ? personBars(result.requests.people, person) : []
  return (
    <div className={compact ? 'flex flex-col gap-3 p-3' : 'flex max-w-[780px] flex-col gap-3 p-4'} data-testid="stats">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[14px] font-medium">Statystyki</span>
        <Segmented value={period} options={PERIOD_OPTIONS} onChange={setPeriod} aria-label="Okres" data-testid="stats-period" />
      </div>
      {/* The phone (T4190): the older days' logs only on OneDrive – said, fetched on „Pobierz”; then counted again. */}
      {compact && period === 'all' && <OldLogsLine onFetched={() => setTries((x) => x + 1)} testId="stats-old-logs" />}
      {loaded === 'failed' && (
        <div className="flex items-center gap-2 text-[12.5px]" data-testid="stats-failed">
          <span className="text-muted">Nie da się teraz policzyć statystyk.</span>
          <button type="button" className="btn" onClick={() => setTries((x) => x + 1)}>
            Spróbuj ponownie
          </button>
        </div>
      )}
      {loaded === null && <EmptyState why="Liczę statystyki…" data-testid="stats-loading" />}
      {result && (
        <>
          {!plainTooLittle(result, compact) && <Note testId="stats-days">{statsNote(result)}</Note>}
          {little ? (
            <EmptyState why={little} data-testid="stats-too-little" />
          ) : (
            <>
              <Section title="Wzorce energii" data-testid="stats-energy">
                <Note>Energia check-inu to średnia ze wszystkich pul, jakie ustawiają jego odpowiedzi (od 25 do 100). Tu: średnia ze wszystkich check-inów okresu.</Note>
                {result.energy.missing > 0 && <Note testId="stats-energy-missing">{missingNote(result.energy.missing, 'energii')}</Note>}
                {result.energy.checkins === 0 ? (
                  <Note testId="stats-energy-empty">W tym okresie nie ma check-inów.</Note>
                ) : (
                  <>
                    <Sub>Według pory dnia</Sub>
                    <BarChart bars={meanBars(result.energy.byHour, hourLabel)} axis={ENERGY_AXIS} format={(v) => formatNumber(v)} label="Średnia energia check-inów według pory dnia" testId="stats-hour-chart" />
                    <Table head={['Pora dnia', 'Check-iny', 'Średnia energia']} testId="stats-hour-table">
                      {result.energy.byHour
                        .filter((r) => r.checkins > 0)
                        .map((r) => (
                          <Row key={r.key} cells={[hourLabel(r.key), checkinsText(r.checkins), energyText(r.mean)]} />
                        ))}
                    </Table>
                    <Sub>Według dnia tygodnia</Sub>
                    <BarChart bars={meanBars(result.energy.byWeekday, weekdayShort)} axis={ENERGY_AXIS} format={(v) => formatNumber(v)} label="Średnia energia check-inów według dnia tygodnia" testId="stats-weekday-chart" />
                    <Table head={['Dzień tygodnia', 'Check-iny', 'Średnia energia']} testId="stats-weekday-table">
                      {result.energy.byWeekday.map((r) => (
                        <Row key={r.key} cells={[weekdayLong(r.key), checkinsText(r.checkins), energyText(r.mean)]} />
                      ))}
                    </Table>
                  </>
                )}
                <Sub>Kategorie, po których koszt odczuwany w rytuale wychodzi „ciężej”</Sub>
                {result.energy.felt.length === 0 ? (
                  <Note testId="stats-felt-empty">W tym okresie nie ma odpowiedzi o odczuwanym koszcie (są opcjonalne w rytuale).</Note>
                ) : (
                  <>
                    {felt.length > 0 && <BarChart bars={felt} axis={SHARE_AXIS} format={percentText} label="Odsetek odpowiedzi „ciężej” według kategorii" testId="stats-felt-chart" />}
                    <Table head={['Kategoria', 'Odpowiedzi', '„Ciężej”', 'Udział']} testId="stats-felt-table">
                      {result.energy.felt.map((r) => (
                        <Row key={r.category} cells={[category(r.category), feltAnswersText(r), r.heavier, feltShareText(r)]} />
                      ))}
                    </Table>
                    {feltDefaultNote(result.energy.felt) && <Note testId="stats-felt-default">{feltDefaultNote(result.energy.felt)}</Note>}
                  </>
                )}
              </Section>

              <Section title="Trafność szacowania" data-testid="stats-accuracy">
                <Note testId="stats-accuracy-note">{accuracyNote(result.accuracy.tolerancePct, settingsOn(rd.settings, today || logicalDayOf(Date.now()), Date.now()).accuracyTolerancePct)}</Note>
                {result.accuracy.rows.length === 0 ? (
                  <Note testId="stats-accuracy-empty">W tym okresie nie ma takich bloków.</Note>
                ) : (
                  <>
                    <BarChart bars={accuracyBars(result.accuracy.rows, category)} axis={SHARE_AXIS} format={percentText} label="Odsetek trafnych szacunków według kategorii" testId="stats-accuracy-chart" />
                    <Table head={['Kategoria', 'Bloki', 'Realny do planu', 'Trafne']} testId="stats-accuracy-table">
                      {result.accuracy.rows.map((r) => (
                        <Row key={r.category} cells={[category(r.category), r.blocks, `×${formatNumber(r.medianRatio, 2)} · ${ratioText(r.medianRatio)}`, `${r.accurate} z ${r.blocks} · ${percentText(r.share)}`]} />
                      ))}
                    </Table>
                  </>
                )}
              </Section>

              <Section title="Czas próśb na osobę" data-testid="stats-requests">
                {result.requests.missing > 0 && <Note testId="stats-requests-missing">{missingNote(result.requests.missing, 'próśb')}</Note>}
                {result.requests.people.length === 0 ? (
                  <Note testId="stats-requests-empty">W tym okresie nie ma próśb.</Note>
                ) : (
                  <>
                    <BarChart bars={people} axis={axisOf(people.map((b) => b.value))} format={minutesText} label="Czas próśb według osoby" testId="stats-requests-chart" color={poolColor('emotions', theme)} />
                    <Table head={['Osoba', 'Prośby', 'Czas']} testId="stats-requests-table">
                      {result.requests.people.map((p) => (
                        <Row key={p.person} cells={[person(p.person), p.count, minutesText(p.minutes)]} />
                      ))}
                      <Row cells={['Razem', result.requests.count, minutesText(result.requests.minutes)]} />
                    </Table>
                  </>
                )}
              </Section>

              <Section title="Dotrzymane granice" data-testid="stats-boundaries">
                <Note>Dni według tygodni (od poniedziałku): granica dotrzymana, niedotrzymana, bez danych (koniec pracy niepotwierdzony) albo dzień wolny.</Note>
                {weeks.hidden > 0 && (
                  <Note testId="stats-boundaries-cut">
                    Wykres i tabela pokazują ostatnie {MAX_WEEKS} z {result.boundaries.weeks.length} tygodni; „Razem” liczy cały okres.
                  </Note>
                )}
                <BoundaryChart weeks={weeks.shown} testId="stats-boundaries-chart" />
                <Table head={['Tydzień', ...BOUNDARY_PARTS.map((p) => p.label)]} testId="stats-boundaries-table">
                  {weeks.shown.map((w) => (
                    <Row key={w.week} cells={[weekLabel(w.week), w.kept, w.broken, w.noData, w.free]} />
                  ))}
                  <Row cells={['Razem', result.boundaries.totals.kept, result.boundaries.totals.broken, result.boundaries.totals.noData, result.boundaries.totals.free]} />
                </Table>
              </Section>
            </>
          )}
        </>
      )}
    </div>
  )
}
