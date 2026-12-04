/**
 * D898 (T4900): parts of the phone's window that only the phone's shell can draw – they say the sync, and the renderer never imports `src/mobile`.
 * The shell provides them around the window (`Shell.tsx`, components of a stable identity – each reads the phone's state itself, so a change of
 * the sync never renders the window again); a computer's window, and a test without the shell, has none – the place stays empty.
 * `sync` – the sync's short state in the row of the bar „Teraz”; `topToggle` – the icon ⌃/⌄ of the top of „Dziś” in the day's row (with the
 * sync's dot while the top is away).
 */
import { createContext, createElement, useContext, type ComponentType } from 'react'

export interface PhoneSlots {
  sync: ComponentType
  topToggle: ComponentType
}

export const PhoneSlotsContext = createContext<Partial<PhoneSlots>>({})

/** The shell's part `name` here – nothing without the shell. */
export function PhoneSlot({ name }: { name: keyof PhoneSlots }) {
  const Part = useContext(PhoneSlotsContext)[name]
  return Part ? createElement(Part) : null
}
