/**
 * A sheet from the bottom (TEL5, T4251): on the phone the dialogs of the main window, the search and the small windows are
 * sheets – the full width of the screen, rounded at the top, the buttons within a thumb's reach, the safe area of the home
 * indicator under them. One layout for all of them: the window (`Dialog`) and the palette take it from here.
 */
import type { ReactNode } from 'react'
import { cx } from './ui'

/** The dark layer behind a sheet: the sheet at the bottom of it. */
export const SHEET_BACKDROP = 'fixed inset-0 z-50 flex items-end justify-center bg-black/50'

export function Sheet({ title, children, actions, full, boxRef, ...rest }: { title?: ReactNode; children: ReactNode; actions?: ReactNode; /** The whole screen (the search, a long form). */ full?: boolean; boxRef?: React.Ref<HTMLDivElement>; 'data-testid'?: string; 'aria-label'?: string }) {
  return (
    <div
      ref={boxRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={rest['aria-label']}
      data-testid={rest['data-testid']}
      data-sheet={full ? 'full' : 'sheet'}
      className={cx('flex w-full animate-slide-up flex-col border border-b-0 border-line-strong bg-panel outline-none', full ? 'h-full' : 'max-h-[92%] rounded-t-xl')}
    >
      {title != null && <h2 className="shrink-0 border-b border-line px-4 py-3 text-[15px] font-medium">{title}</h2>}
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-scroll overscroll-contain px-4 py-3">{children}</div>
      {actions && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">{actions}</div>}
    </div>
  )
}

/**
 * A panel that stands beside a screen on a computer (the block's panel of a template, of a routine…) is, on the phone, over the whole
 * screen it belongs to (TEL5, T4251): the nearest `relative` ancestor is the screen. On a computer – as it is.
 */
export function PhonePanel({ compact, children }: { compact: boolean; children: ReactNode }) {
  if (!compact) return <>{children}</>
  return (
    <div className="absolute inset-0 z-30 flex bg-panel [&>aside]:w-full [&>aside]:border-l-0" data-testid="phone-panel">
      {children}
    </div>
  )
}
