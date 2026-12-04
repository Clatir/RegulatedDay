/**
 * A strip of the phone's top that goes away while the content scrolls down (D830 – as Safari's address bar): the sync line and the bar
 * „Teraz”. Its room closes with it – the grid's row from `1fr` to `0fr`, so the content below grows by exactly its height whatever that is
 * (one line, a note, the version's banner beside it) and its scroll position stays (`scrollTop` unchanged: the content moves up with the
 * strip, nothing jumps) – while the strip itself slides up and fades. 200 ms; with less motion asked (the system's
 * `prefers-reduced-motion`, the app's „Animacje” off) the global styles make it at once. Away it is `inert`: no tap, no focus lands on
 * what cannot be seen. Only the phone's shell and window use it – a computer's window never has it.
 */
import type { ReactNode } from 'react'
import { cx } from './ui'

export function ScrollAway({ hidden, children, ...rest }: { hidden: boolean; children: ReactNode; 'data-testid'?: string }) {
  return (
    <div className={cx('grid shrink-0 transition-[grid-template-rows] duration-200 ease-out', hidden ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]')} data-testid={rest['data-testid']} data-away={hidden ? 'on' : 'off'} aria-hidden={hidden || undefined} inert={hidden}>
      <div className={cx('min-h-0 overflow-hidden transition-[translate,opacity] duration-200 ease-out', hidden && '-translate-y-full opacity-0')}>{children}</div>
    </div>
  )
}
