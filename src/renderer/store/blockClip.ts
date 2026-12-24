/**
 * The app's clipboard of blocks (D707): Ctrl+C of the selected blocks of „Dziś”, „Tydzień”, „3 dni”, „Szablony” (D1103) puts their keys here (the newest copy replaces the one
 * before; kept while the window lives); Ctrl+V pastes them (`features/plan/blockPaste.ts`, keys – `lib/useBlockClipboard.ts`). `text` – what the system's
 * clipboard was given with them, `marked` – it took it (Ctrl+V then knows whether something newer was copied elsewhere since).
 */
import { create } from 'zustand'
import type { ClipKey } from '@shared/engine/blockPaste'

export interface BlockClip {
  keys: ClipKey[]
  text: string
  marked: boolean
}

export const useBlockClip = create<{ clip: BlockClip | null }>(() => ({ clip: null }))

/** Ctrl+C of blocks: the clipboard holds them. */
export const setBlockClip = (keys: readonly ClipKey[], text: string): void => useBlockClip.setState({ clip: { keys: [...keys], text, marked: false } })

/** The system's clipboard took the text of the clipboard of blocks (still the same copy). */
export function markBlockClip(text: string): void {
  const clip = useBlockClip.getState().clip
  if (clip && clip.text === text) useBlockClip.setState({ clip: { ...clip, marked: true } })
}
