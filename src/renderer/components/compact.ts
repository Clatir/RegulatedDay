// adapted from FI src/renderer/components/compact.ts @ adfd8dd
import { createContext, useContext } from 'react'

/**
 * The phone (TEL3, T4167): the computers' screens in one narrow column – the main window without its side menu (the phone's
 * own menu is at the bottom, TEL4); screens may lay themselves out for it.
 */
export const CompactContext = createContext(false)

/** The screens' own switch to the phone's layout (TEL5, T4250): true only inside the phone's window; a computer never sees it. */
export function useCompact(): boolean {
  return useContext(CompactContext)
}

/**
 * D872 (T4648): a field of a window may take the cursor by itself (`autoFocus` – the keyboard of the phone comes up). True everywhere on a
 * computer and outside the windows; on the phone only inside a window whose purpose is typing a text (`Dialog typing`).
 */
export const FieldFocusContext = createContext(true)
