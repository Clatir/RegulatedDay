/**
 * „domyślnie” beside the answer shown while nobody answered (D928, T5143): the ritual's card („Jak minął dzień?” and each row of the list) and the
 * block's panel (the phone too). Muted, a small border as a tag; the button that looks chosen names it (`aria-describedby` – the screen reader says
 * „jak zwykle, domyślnie”).
 */
import { FELT_DEFAULT_TEXT } from './ritualCard'

export function FeltDefault({ id, testId }: { id: string; testId: string }) {
  return (
    <span id={id} className="rounded-full border border-line px-1.5 text-[11px] leading-[16px] text-muted" data-testid={testId}>
      {FELT_DEFAULT_TEXT}
    </span>
  )
}
