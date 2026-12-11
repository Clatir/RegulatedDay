/**
 * A whole that never breaks between lines (D1031): a clock, a range, a number with its unit, a pool with its value. The span is
 * `white-space: nowrap` (`styles/text.css`) and carries `data-whole` – the E2E of the narrow width (`tests/helpers/wholes.ts`)
 * takes every such element and fails on one with more than one box. Text given as a string also goes through `whole` (no-break
 * spaces, a joiner at the dash of a range), so a copy of it keeps them together as well. Markup inside is left as it is.
 */
import type { HTMLAttributes, ReactNode } from 'react'
import { whole } from '../../shared/nowrap'

export function Whole({ children, ...rest }: { children: ReactNode } & Omit<HTMLAttributes<HTMLSpanElement>, 'children'>) {
  return (
    <span {...rest} data-whole="">
      {typeof children === 'string' ? whole(children) : children}
    </span>
  )
}
