/**
 * The scope of a block of a series held while its panel stays open (D1078; the steps had it since T798): the first answer to „Zmienić blok z serii?”
 * – „Tylko to · To i następne · Cała seria” – holds for every field of the panel and for the steps, until the panel closes or shows another block.
 * The panel's heading says it – „Zmieniasz: tylko ten dzień · zmień”; „zmień” lets the answer go, the next change asks again.
 */
import { useEffect, useMemo, useState } from 'react'
import type { SeriesScope } from '@shared/api'
import { seriesScopeNowText } from '@shared/seriesText'

/** The box of the held scope: `current` is read and written as a ref's, a write that changes it draws the panel again (the line shows it). */
export type PanelScope = { current: SeriesScope | null }

/** The held scope of the panel of block `blockId` (none while the panel shows none); it goes with the block – another block, or none, asks again. */
export function usePanelScope(blockId: string | undefined): PanelScope {
  const [, redraw] = useState(0)
  const box = useMemo<PanelScope>(() => {
    let held: SeriesScope | null = null
    return {
      get current() {
        return held
      },
      set current(next) {
        if (held === next) return
        held = next
        redraw((n) => n + 1)
      }
    }
  }, [])
  useEffect(() => {
    box.current = null
  }, [blockId, box])
  return box
}

/** The line under the panel's heading: the scope held and „zmień”; nothing while no scope is held. */
export function PanelScopeLine({ scope, onChange }: { scope: SeriesScope | null; onChange: () => void }) {
  if (!scope) return null
  return (
    <p className="-mt-1 text-[11.5px] text-muted" data-testid="block-scope" data-scope={scope}>
      {seriesScopeNowText(scope)}
      {' · '}
      <button type="button" className="text-lamp hover:underline" onClick={onChange} data-testid="block-scope-change">
        zmień
      </button>
    </p>
  )
}
