/**
 * The window „Na skali: <nazwa>” is opened from many places (a tile's cost, the forms of a new thing, the rows of the settings): one store says what it
 * is open for (`OnScaleHost`, mounted once in the app, draws it). `onPick` – a form's: the numbers of the target go back to it with „Zapisz” (T3560).
 */
import { create } from 'zustand'
import type { OnScaleTarget } from '@shared/engine/onScale'
import type { Costs } from '@shared/model/categories'

export interface OnScaleOpen {
  target: OnScaleTarget
  onPick?: (costs: Costs) => void
}

export const useOnScale = create<{ open: OnScaleOpen | null }>(() => ({ open: null }))

export const openOnScale = (open: OnScaleOpen): void => useOnScale.setState({ open })
export const closeOnScale = (): void => useOnScale.setState({ open: null })
