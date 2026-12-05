/**
 * The felt cost in the ritual's card (D907, D909, D910; T5100–T5106): one question „Jak minął dzień? lżej · jak zwykle · ciężej” (optional;
 * its answer goes to the calibration for the blocks without a rating of their own – D909) and, under „Rozwiń bloki ▸”, the day's blocks and
 * requests, each with its own rating. Many at once (D910): the box of a row, „Wszystkie”, a category, Shift+click – a range, Ctrl+A and Space
 * in the list; one rating for the selected – one `block.felt`. A click on the chosen rating takes it off (null). The folding and the selection
 * are the card's own state. On the computer the digits 1 / 2 / 3 rate (`ritualKey`): the selected, else the row of the list with the focus;
 * elsewhere in the unfolded list they do nothing (T5119); any other place in the card leaves the key to the card (the day's question). A row
 * rated only by its category's answer of before 1.52 says it („kategoria: ciężej (przed 1.52)”, T5120). The phone (`compact`) has no keys and
 * no hints of keys.
 *
 * 1.53.0 (D928, D931, D933, D937; T5143): while nobody answered, the answer that counts looks chosen (`aria-pressed`) with „domyślnie” beside it
 * (`FeltDefault`, the button's description) – the day „jak zwykle”, a row its category's answer of before 1.52, else the day's answer, else „jak
 * zwykle” (`feltShownDefault` – the block's panel's rule too, T5175). A click on it gives it as an answer of its own; a click on one's own chosen takes it off – the default again.
 * „Wszystkie domyślnie” (D937) takes every row's own rating off (`onAllDefault`; off while none has one); „Zdejmij oceny” on a day closed without the
 * default's marker when no default is left chosen after it – no answer of the day, no rating of before 1.52 behind the rows (`takesOff`, D950).
 */
import { useId, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { DEFAULT_FELT, feltShownDefault, type FeltItem } from '@shared/engine/felt'
import { FELT_COSTS, type FeltCost } from '@shared/model/events'
import { cx } from '../../components/ui'
import { isEditable } from '../../lib/deleteKey'
import { modalOpen } from '../../lib/escape'
import { useSelection } from '../../lib/useSelection'
import { FeltDefault } from './FeltDefault'
import { allDefaultName, FELT_DIGIT, FELT_WORD, feltNote, groupFeel, legacyText, pickedFeel, ratedText, ritualKey, takesOff } from './ritualCard'

/** The unfolded list (its toolbar and rows): Ctrl+A, Esc and the digits of the selection are heard only with the focus in it. */
const LIST = '[data-ritual-felt-list]'
const inList = (e: { target: EventTarget | null }): boolean => e.target instanceof Element && e.target.closest(LIST) != null

export interface FeltCardProps {
  date: string
  /** The answer to „Jak minął dzień?” you gave (null – none, or only the close's default: the card shows the default). */
  day: FeltCost | null
  /** The day closed without its default's marker (T5166, `RitualView.feel.noDefault`): no default shown chosen – nothing counts without a rating. */
  noDefault?: boolean
  items: readonly FeltItem[]
  /** An item's name as the other screens say it (`feltItemName`). */
  name: (item: FeltItem) => string
  /** A category's name. */
  category: (id: string) => string
  /** The clock of an instant of the day („08:30”). */
  clock: (at: number) => string
  /** The answer of the day written (`day.felt`; null – taken off). */
  onDay: (feel: FeltCost | null) => void
  /** One rating of the items `ids` written (`block.felt`, src ritual; null – taken off). */
  onItems: (ids: readonly string[], feel: FeltCost | null) => void
  /** „Wszystkie domyślnie” (D931, D937; D950: „Zdejmij oceny” – `takesOff`): every row's own rating taken off. */
  onAllDefault: () => void
  compact: boolean
}

export function FeltCard({ date, day, noDefault = false, items, name, category, clock, onDay, onItems, onAllDefault, compact }: FeltCardProps) {
  const [open, setOpen] = useState(false)
  // The ids of the „domyślnie” notes (the chosen button's description, D928).
  const tag = useId()
  const ids = items.map((x) => x.id)
  // A fold and an unfold start without a selection (the selection is the unfolded list's).
  const sel = useSelection({ order: ids, scope: `${date}|${open ? 'open' : 'shut'}`, enabled: open, when: inList })
  const categories = [...new Set(items.map((x) => x.category))].map((id) => ({ id, ids: items.filter((x) => x.category === id).map((x) => x.id) }))
  const own = (id: string) => items.find((x) => x.id === id)?.own?.feel ?? null
  const rateSelected = (feel: FeltCost) => sel.count > 0 && onItems(sel.selected, groupFeel(items, sel.selected, feel))
  /** A box, „Wszystkie” or a category: the ids change one by one as Ctrl+click changes them (Shift+click on a box – the range). */
  const toggle = (id: string, e?: Pick<MouseEvent, 'shiftKey'>) => sel.onItemClick(id, { ctrlKey: !e?.shiftKey, shiftKey: !!e?.shiftKey })
  const everyOn = (of: readonly string[]) => of.length > 0 && of.every(sel.isSelected)
  const toggleAll = () => (everyOn(ids) ? sel.clear() : sel.selectAll())
  const toggleCategory = (of: readonly string[]) => {
    const on = everyOn(of)
    for (const id of of) if (on || !sel.isSelected(id)) toggle(id)
  }

  // The digits and Space of the list (the computer): taken here, so the card's own handler (the day's question) never hears them.
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    if (compact || e.isDefaultPrevented() || modalOpen() || isEditable(e.target)) return
    const k = ritualKey(e.nativeEvent)
    const row = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-felt-item]') : null
    if (k?.kind === 'rate') {
      if (inList(e) && sel.count > 0) rateSelected(k.feel)
      else if (row) onItems([row.dataset.feltItem!], pickedFeel(own(row.dataset.feltItem!), k.feel))
      // In the list without a selection and not on a row („Wszystkie”, a category, a button): nothing to rate – never the day's answer.
      else if (!inList(e)) return
      e.preventDefault()
    } else if (k?.kind === 'select' && row && e.target === row) {
      // Space on the row itself (a box or a button keeps its own Space).
      e.preventDefault()
      toggle(row.dataset.feltItem!)
    }
  }

  const kbd = (key: string) => !compact && <span className="kbd">{key}</span>
  const selectedCount = sel.count
  // D928: the answer shown – yours, else the default (none on a day closed without it, T5166).
  const dayShown = day ?? (noDefault ? null : DEFAULT_FELT)
  const dayTag = `${tag}-day`
  const anyOwn = items.some((x) => x.own?.feel != null)
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-2" data-testid="ritual-feel" onKeyDown={onKey}>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="text-[13.5px] font-medium">Jak minął dzień?</span>
        <span className="text-[12px] text-muted">wobec kosztów w ustawieniach · nieobowiązkowo</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {FELT_COSTS.map((k) => (
          <button
            key={k}
            type="button"
            className="btn h-[30px] px-3 text-[13px]"
            aria-pressed={dayShown === k}
            aria-describedby={day == null && dayShown === k ? dayTag : undefined}
            onClick={() => onDay(pickedFeel(day, k))}
            data-testid={`ritual-feel-day-${k}`}
          >
            {FELT_WORD[k]}
            {kbd(FELT_DIGIT[k])}
          </button>
        ))}
        {dayShown != null && day == null && <FeltDefault id={dayTag} testId="ritual-feel-day-default" />}
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted">
        <span data-testid="ritual-feel-note">{feltNote(day, items, noDefault)}</span>
        <button type="button" className="text-[12px] text-lamp hover:underline" aria-expanded={open} onClick={() => setOpen((o) => !o)} data-testid="ritual-feel-unfold">
          {open ? 'Zwiń ▴' : 'Rozwiń bloki ▸'}
        </button>
      </div>
      {open && (
        <div className="flex flex-col gap-1.5" data-ritual-felt-list="" data-testid="ritual-feel-list">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] text-muted" data-testid="ritual-feel-rated">
              {ratedText(items)}
            </span>
            <button type="button" className="btn h-[24px] px-2 text-[12px]" disabled={!anyOwn} onClick={onAllDefault} data-testid="ritual-feel-all-usual">
              {allDefaultName(takesOff(noDefault, day, items.filter((x) => x.own?.feel != null)))}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-line-strong bg-raised px-2.5 py-1.5">
            <label className="inline-flex items-center gap-1.5 text-[12.5px]">
              <input type="checkbox" checked={everyOn(ids)} onChange={() => undefined} onClick={toggleAll} data-testid="ritual-feel-all" />
              Wszystkie
            </label>
            <span className="h-[18px] w-px bg-line-strong" />
            <span className="text-[12px] text-muted">Kategoria:</span>
            {categories.map((c) => (
              <button key={c.id} type="button" className="btn h-[24px] px-2 text-[12px]" aria-pressed={everyOn(c.ids)} onClick={() => toggleCategory(c.ids)} data-testid={`ritual-feel-cat-${c.id}`}>
                {category(c.id)} ({c.ids.length})
              </button>
            ))}
            <span className="flex-1" />
            <span className={cx('text-[12.5px]', selectedCount ? 'text-fg' : 'text-muted')} data-testid="ritual-feel-selected">
              {selectedCount ? `Zaznaczone: ${selectedCount} →` : 'Zaznacz bloki →'}
            </span>
            <span className="inline-flex flex-wrap gap-1 phone:gap-2">
              {FELT_COSTS.map((k) => (
                <button key={k} type="button" className="btn h-[24px] px-2 text-[12px]" disabled={!selectedCount} onClick={() => rateSelected(k)} data-testid={`ritual-feel-group-${k}`}>
                  {FELT_WORD[k]}
                  {kbd(FELT_DIGIT[k])}
                </button>
              ))}
            </span>
          </div>
          <ul className="flex flex-col gap-0.5">
            {items.map((x) => {
              const label = name(x)
              const feel = x.own?.feel ?? null
              // D928: without its own rating the row shows the default that counts for it (T5166: „jak zwykle” only where it counts; the panel's rule, T5175).
              const shown = feel ?? feltShownDefault(x.legacy, day, noDefault)
              const rowTag = `${tag}-${x.id}`
              return (
                <li
                  key={x.id}
                  tabIndex={compact ? undefined : -1}
                  data-ritual-row=""
                  data-felt-item={x.id}
                  data-item={x.id}
                  data-testid="ritual-feel-item"
                  className={cx('flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-md px-2 py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lamp', sel.isSelected(x.id) && 'bg-lamp-soft')}
                >
                  <input type="checkbox" aria-label={`Zaznacz: ${label}`} checked={sel.isSelected(x.id)} onChange={() => undefined} onClick={(e) => toggle(x.id, e)} data-testid="ritual-feel-check" />
                  <span className="num w-[84px] shrink-0 text-[12px] text-muted">
                    {clock(x.from)}–{x.to != null ? clock(x.to) : '…'}
                  </span>
                  <span className="min-w-0 flex-[1_1_160px] text-[13px]">{label}</span>
                  <span className="rounded-full border border-line-strong px-2 text-[11px] text-muted">{category(x.category)}</span>
                  {x.own?.src === 'bar' && feel != null && (
                    <span className="text-[11px] text-sea" data-testid="ritual-feel-bar">
                      z paska {clock(x.own.at)}
                    </span>
                  )}
                  {feel == null && x.legacy != null && (
                    <span className="text-[11px] text-muted" data-testid="ritual-feel-legacy">
                      {legacyText(x.legacy)}
                    </span>
                  )}
                  <span className="inline-flex flex-wrap gap-1 phone:gap-2">
                    {FELT_COSTS.map((k) => (
                      <button
                        key={k}
                        type="button"
                        className="btn h-[24px] px-2 text-[12px]"
                        aria-pressed={shown === k}
                        aria-describedby={feel == null && shown === k ? rowTag : undefined}
                        onClick={() => onItems([x.id], pickedFeel(feel, k))}
                        data-testid={`ritual-feel-item-${k}`}
                      >
                        {FELT_WORD[k]}
                      </button>
                    ))}
                  </span>
                  {feel == null && shown != null && <FeltDefault id={rowTag} testId="ritual-feel-item-default" />}
                </li>
              )
            })}
          </ul>
          {!compact && (
            <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-[11.5px] text-muted" data-testid="ritual-feel-keys">
              <span>
                <span className="kbd">Spacja</span> zaznacza wiersz
              </span>
              <span>
                <span className="kbd">Shift</span>+klik – zakres
              </span>
              <span>
                <span className="kbd">Ctrl+A</span> wszystkie
              </span>
              <span>
                <span className="kbd">1</span>
                <span className="kbd">2</span>
                <span className="kbd">3</span> ocena zaznaczonych
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
