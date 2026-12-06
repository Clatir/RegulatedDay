/**
 * A word with its explanation in place (UX-WSP-3, D997): the word stands with a dotted underline (as the numbers of the day do), the
 * explanation is the glossary's text of `id` (`features/help/glossary.ts` – one source, never a second copy here). A computer: the
 * explanation is the word's `title` – it shows under the pointer. The phone (`useCompact`): a tap opens a small note under the word, a
 * tap again, a press elsewhere or Esc closes it. Nothing here changes the layout around the word beyond the underline.
 */
import { useRef, useState, type ReactNode } from 'react'
import { termById } from '../features/help/glossary'
import { useEscapeLayer } from '../lib/escape'
import { useOutsidePointer } from '../lib/outside'
import { useCompact } from './compact'
import { cx } from './ui'

/** The underline of a word with an explanation (the same as „Dzień w liczbach” – `DayNumbers`). */
export const TERM_HINT = 'cursor-help underline decoration-dotted decoration-muted underline-offset-2'

/** The side of the screen the word stands on: a word in the right half opens its note to the left, otherwise to the right (`window.innerWidth`). */
export function sideOf(el: Element | null): 'left' | 'right' {
  if (!el) return 'left'
  const r = el.getBoundingClientRect()
  return r.left + r.width / 2 > window.innerWidth / 2 ? 'right' : 'left'
}

export function Term({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
  const compact = useCompact()
  const [open, setOpen] = useState(false)
  // D997 (r1): the note opens toward the middle of the screen – a word at the right edge (“przyjęte”) must not push it off the screen.
  const [side, setSide] = useState<'left' | 'right'>('left')
  const box = useRef<HTMLSpanElement>(null)
  const text = termById(id)?.text
  useEscapeLayer(open, () => setOpen(false))
  useOutsidePointer(open, box, () => setOpen(false))
  if (!text) return <>{children}</>
  if (!compact) {
    return (
      <span className={cx(TERM_HINT, className)} title={text} data-term={id}>
        {children}
      </span>
    )
  }
  return (
    <span ref={box} className={cx('relative inline-block', className)} data-term={id}>
      {/* The tap is the word's own: it does not reach the grid or the block under the word (a press here is no new block, D997 r1). */}
      <button type="button" data-dense="" className={cx(TERM_HINT, 'text-inherit')} aria-expanded={open} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => {
                e.stopPropagation()
                if (!open) setSide(sideOf(box.current))
                setOpen(!open)
              }} data-testid={`term-${id}`}>
        {children}
      </button>
      {open && (
        <span role="note" data-side={side} className={cx('absolute top-full z-30 mt-1 w-[min(260px,80vw)] rounded border border-line-strong bg-panel p-2 text-[12px] leading-snug text-muted shadow-lg', side === 'left' ? 'left-0' : 'right-0')} data-testid={`term-note-${id}`}>
          {text}
        </span>
      )}
    </span>
  )
}
