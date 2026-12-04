/**
 * The phone's day row (D848, D898): `[← back] ‹ date › … [⌃] ⋯` in one fixed row of 40 px – the date with its arrows on the left, the icon of the
 * top (the phone shell's `PhoneSlot`, it says the sync) and „⋯” on the right; the room between them is empty. D900: a double tap of the row's
 * empty part is the focus mode – the top and the menu at the bottom away together, the next double tap brings both back (`togglePhoneFocus`);
 * a tap of the date still brings today back (D895), the row's buttons keep their taps. No zoom by a double tap (`touch-action: manipulation`).
 */
import type { ReactNode } from 'react'
import { PhoneSlot } from '../../components/phoneSlots'
import { useDoubleTap } from '../../lib/useDoubleTap'
import { togglePhoneFocus } from '../../store/dayPanels'

/** The row's borderless buttons (‹, ›, „⋯”): 32×32 – the hit area of 44 pt is the phone's styles' (`phone.css`). */
export const PHONE_ROW_BUTTON = 'flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-md text-[20px] leading-none text-fg'

export function PhoneDayRow({ children, menu }: { children: ReactNode; menu: ReactNode }) {
  const focus = useDoubleTap(togglePhoneFocus)
  return (
    <div className="flex h-[40px] shrink-0 items-center gap-x-0.5 border-b border-line px-2 select-none [touch-action:manipulation]" {...focus} data-testid="day-head">
      {children}
      {/* The empty part of the row (D900): its double tap is the focus mode – at least 24 px, a long date is cut first (T4904). */}
      <span className="min-w-[24px] flex-1 self-stretch" data-testid="day-head-gap" />
      {/* 12 px between the icon and „⋯”: their hit areas of 44 pt meet, neither lies over the other (T4901). */}
      <div className="flex shrink-0 items-center gap-3">
        <PhoneSlot name="topToggle" />
        {menu}
      </div>
    </div>
  )
}
