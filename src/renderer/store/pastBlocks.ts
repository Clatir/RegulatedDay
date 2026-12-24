/**
 * The blocks added before, in the window (D1120): read once when the field of a new block opens (never at a keystroke), kept till the next one;
 * the last read of the same data folder is shown while the new one comes. A read that fails leaves what was there.
 */
import { useEffect } from 'react'
import { create } from 'zustand'
import type { PastBlock } from '@shared/similar'
import { useData } from './data'

const NONE: readonly PastBlock[] = []

const usePastBlocksStore = create<{ blocks: readonly PastBlock[]; folder: string | null }>(() => ({ blocks: NONE, folder: null }))

let pending: { folder: string | null; run: Promise<void> } | null = null

export function loadPastBlocks(folder: string | null): Promise<void> {
  if (pending?.folder === folder) return pending.run
  // Through a promise: a window without the call (a test's stub) is a failed read, never a throw in a render.
  const run: Promise<void> = Promise.resolve()
    .then(() => window.rd.pastBlocks())
    .then(
      (blocks) => usePastBlocksStore.setState({ blocks: blocks ?? NONE, folder }),
      () => undefined
    )
    .finally(() => {
      if (pending?.run === run) pending = null
    })
  pending = { folder, run }
  return run
}

/** The past blocks of the open folder while `on`, read anew each time a field of a new block appears. */
export function usePastBlocks(on: boolean): readonly PastBlock[] {
  const folder = useData((s) => s.view?.folder ?? null)
  const blocks = usePastBlocksStore((s) => s.blocks)
  const of = usePastBlocksStore((s) => s.folder)
  useEffect(() => {
    if (on) void loadPastBlocks(folder)
  }, [on, folder])
  return on && of === folder ? blocks : NONE
}
