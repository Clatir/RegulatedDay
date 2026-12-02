// adapted from FI src/renderer/components/compact.ts @ adfd8dd
import { createContext } from 'react'

/**
 * The phone (TEL3, T4167): the computers' screens in one narrow column – the main window without its side menu (the phone's
 * own menu is at the bottom, TEL4); screens may lay themselves out for it.
 */
export const CompactContext = createContext(false)
