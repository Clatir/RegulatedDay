/**
 * „Pokaż na skali” (D735 p. 3): the small text button beside every four fields of a cost – it opens the window of the event on the scale of the others.
 * One look and one text everywhere; `open` is asked at the click (the numbers of a form are the ones it has then), null – nothing to show.
 */
import type { MouseEvent } from 'react'
import { cx } from '../../components/ui'
import { openOnScale, type OnScaleOpen } from './onScaleStore'
import { ON_SCALE_TEXT } from './onScaleView'

export function OnScaleButton({ open, className, testId = 'on-scale-open', after }: { open: () => OnScaleOpen | null | undefined; className?: string; testId?: string; after?: () => void }) {
  const click = (e: MouseEvent) => {
    e.stopPropagation()
    const o = open()
    if (!o) return
    after?.()
    openOnScale(o)
  }
  return (
    <button type="button" className={cx('rounded-md px-1 text-[12px] text-muted underline-offset-2 hover:text-fg hover:underline', className)} onClick={click} data-testid={testId}>
      {ON_SCALE_TEXT}
    </button>
  )
}
