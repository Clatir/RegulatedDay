/**
 * A request in a field „Do Skrzynki” (D1122): the line under the field („Prośba: Ola · Wykonać: jutro · 10 min”) and the buttons of the
 * people with „bez osoby”. One for the window „Do Skrzynki” (the phone's sheet too) and the bar's field.
 */
import { NO_PERSON_NAME, type QuickPerson } from '@shared/quickRequest'
import { useCompact } from '../../components/compact'
import { cx } from '../../components/ui'

export function EntryPreview({ preview, testId }: { preview: { head: string | null; rest: string }; testId: string }) {
  return (
    <span className="min-w-0" data-testid={testId}>
      {preview.head && <b className="font-semibold text-fg">{preview.head}</b>}
      {preview.head && preview.rest ? ' · ' : ''}
      {preview.rest}
    </span>
  )
}

/** `selected` – the person's id, null – „bez osoby”; pressed again it makes a task (`pickPerson`). The buttons leave the cursor in the field. */
export function PersonChips({ people, selected, onPick }: { people: readonly QuickPerson[]; selected: string | null; onPick: (person: QuickPerson | null) => void }) {
  const compact = useCompact()
  return (
    // „Gęsta” on the phone (D898): a button looks small and takes a finger 7 px over and under it – the rows stand that far apart.
    <div role="group" aria-label="Prośba od" className="flex flex-wrap gap-1.5 in-data-[density=dense]:gap-y-3.5 in-data-[density=dense]:py-[7px]" data-testid="quick-people">
      {[...people, null].map((p) => {
        const on = (p?.id ?? null) === selected
        return (
          <button
            key={p?.id ?? ''}
            type="button"
            // No `overflow: hidden` (`truncate`): it would cut the reach of a finger in „Gęsta”.
            className={cx('max-w-full break-words rounded-full border', compact ? 'min-h-[44px] px-4 text-[13px]' : 'px-2.5 text-[12px] leading-[18px]', on ? 'border-lamp bg-lamp-soft text-fg-strong' : 'border-line-strong text-fg hover:bg-raised')}
            aria-pressed={on}
            title={on ? 'Kliknij ponownie – zapisze się zadanie' : undefined}
            onMouseDown={(e) => e.preventDefault()}
            // The second click of a double click never takes off what the first one chose.
            onClick={(e) => e.detail < 2 && onPick(p)}
            data-testid={`quick-person-${p?.id ?? 'none'}`}
          >
            {p?.name ?? NO_PERSON_NAME}
          </button>
        )
      })}
    </div>
  )
}
