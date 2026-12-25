/**
 * „Co poprawić (N)” under Monday's „Strona B tygodnia” (D1129): the hours and the lengths the week showed, ticked beforehand, and the blocks that did not happen,
 * never ticked. „Przyjmij zaznaczone (N)” writes them all in one step with one „Cofnij”, „Nie teraz” closes the list for this week. „Zatwierdź” of the morning plan
 * takes none of them (`fixesWait`).
 */
import { fixChange, type WeekFix } from '@shared/engine/weekFixes'
import { plDayMonth } from '@shared/format'
import { fixesFrom } from '@shared/engine/morningInput'
import { SIDE_B_ROW } from '@shared/engine/morningList'
import { useCompact } from '../../components/compact'
import { cx } from '../../components/ui'
import { useHeldBusy } from '../../lib/busy'
import { setMorningPicks } from '../../store/ui'
import type { MorningList } from './useMorningList'
import { answerFixes } from './weekFixesSave'

export function WeekFixes({ date, list, disabled }: { date: string; list: MorningList; disabled: boolean }) {
  const { fixes, picks, data } = list
  // A day still open that may add a fix (T6897): the list is answered once for the week, so it is said here – the bar says the same sentence.
  const more = list.write.waits.find((w) => w.row === SIDE_B_ROW)?.more
  const compact = useCompact()
  const [saving, save] = useHeldBusy([data], date)
  const busy = disabled || saving
  const ticked = (f: WeekFix) => picks.fixes?.[f.id] ?? f.preset
  const chosen = fixes.filter(ticked)
  const templates = [...new Set(fixes.map((f) => f.templateName))]
  const answer = (picked: readonly WeekFix[]) => void save(() => answerFixes(date, picked, data.dayFile))
  return (
    <div className="flex flex-col gap-2" role="group" aria-label="Co poprawić w szablonie" data-testid="week-fixes">
      <span className="text-[12.5px] font-medium" data-testid="week-fixes-head">
        Co poprawić ({fixes.length})
      </span>
      <div className="flex flex-col gap-1.5">
        {fixes.map((f) => {
          const change = fixChange(f)
          return (
            <label key={f.id} className="flex items-center gap-2 text-[12.5px]" data-testid="week-fix" data-fix={f.id}>
              <input type="checkbox" checked={ticked(f)} disabled={busy} onChange={(e) => setMorningPicks(date, { fixes: { ...picks.fixes, [f.id]: e.currentTarget.checked } })} />
              {/* On a narrow phone or a large text the change goes under the words instead of breaking them. */}
              <span className={cx('flex min-w-0 flex-1 items-center gap-x-2', compact && 'flex-wrap')}>
                <span className={cx('min-w-0 flex-1 [overflow-wrap:anywhere]', compact && 'basis-[7.5em]')}>
                  {f.text}
                  {templates.length > 1 && <span className="text-[12px] text-muted"> · {f.templateName}</span>}
                </span>
                <span className={cx('shrink-0 text-muted', !('words' in change) && 'num')} data-testid="week-fix-change">
                  {'words' in change ? (
                    change.words
                  ) : (
                    <>
                      {change.was} → <b className="font-semibold text-fg">{change.to}</b>
                    </>
                  )}
                </span>
              </span>
            </label>
          )
        })}
      </div>
      <span className="text-[12px] text-muted" data-testid="week-fixes-note">
        Zmiana w {templates.length === 1 ? `szablonie „${templates[0]}”` : 'szablonach'} od {plDayMonth(fixesFrom(date))} – dzisiejszy plan i dni zmienione ręcznie zostają.
      </span>
      {more && (
        <span className="text-[12px] text-muted" data-testid="week-fixes-more">
          {more}
        </span>
      )}
      <div className={cx('flex flex-wrap items-center', compact ? 'gap-x-2 gap-y-3.5' : 'gap-2')}>
        <button type="button" className="btn btn-accent" disabled={busy || !chosen.length} onClick={() => answer(chosen)} data-testid="week-fixes-accept">
          Przyjmij zaznaczone ({chosen.length})
        </button>
        <button type="button" className="btn" disabled={busy} title="Zamyka listę na ten tydzień – szablon bez zmian" onClick={() => answer([])} data-testid="week-fixes-later">
          Nie teraz
        </button>
      </div>
    </div>
  )
}
