/**
 * On view or not (T4810): a part of the window kept mounted while it is put away – the top of „Dziś” (D883: the computer's `TopFrame`, the phone's
 * `PhoneHead`; T4691 – hidden and inert, so the bar „Teraz” keeps what it holds) – is not on view. What is not on view takes no Esc (its layers stay
 * where they are and let the key through – `useEscapeLayer`, T4811) and says no question as seen (the bar's `useSeen`, D231 – T4810).
 */
import { createContext, createElement, useContext, type ReactNode } from 'react'

const OnViewContext = createContext(true)

/** Whether this part of the window is on view (true outside every `OnView`). */
export function useOnView(): boolean {
  return useContext(OnViewContext)
}

/** A part of the window on view only `when` – inside a part not on view nothing is on view. */
export function OnView({ when, children }: { when: boolean; children: ReactNode }) {
  const outer = useContext(OnViewContext)
  return createElement(OnViewContext.Provider, { value: outer && when }, children)
}
