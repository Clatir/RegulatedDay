/**
 * The scope of a block of a series held while its panel stays open (D1078; the steps had it since T798): the first answer to „Zmienić blok z serii?”
 * – „Tylko to · To i następne · Cała seria” – holds for every field of the panel and for the steps, until the panel closes or shows another block.
 * The panel's heading says it – „Zmieniasz: tylko ten dzień · zmień”; „zmień” lets the answer go, the next change asks again.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { SeriesScope } from '@shared/api'
import { seriesScopeNowText } from '@shared/seriesText'

/** The box of the held scope of ONE block: `current` is read and written as a ref's (the steps' code, `changeScope`). */
export type PanelScope = { current: SeriesScope | null }

/** The held scope of the panel: `of(id)` is the box for the block `id` asked about; `shown` – what the panel shows now (its own block's). */
export interface PanelScopes {
  of: (blockId: string) => PanelScope
  readonly shown: SeriesScope | null
}

/**
 * The held scope of the panel of block `blockId` (none while the panel shows none). The answer belongs to the block that was asked: a box read or written
 * for another block than the panel shows now – the panel moved on while the question stood – holds nothing and takes nothing (D1078, T6195); the scope
 * also goes with the block – another block, or none, asks again.
 */
export function usePanelScope(blockId: string | undefined): PanelScopes {
  const [, redraw] = useState(0)
  const shownId = useRef(blockId)
  shownId.current = blockId
  const held = useRef<{ blockId: string; scope: SeriesScope } | null>(null)
  const api = useMemo<PanelScopes>(() => {
    const read = (id: string): SeriesScope | null => (held.current && held.current.blockId === id && shownId.current === id ? held.current.scope : null)
    const write = (id: string, scope: SeriesScope | null) => {
      if (shownId.current !== id) return
      if ((read(id) ?? null) === scope) return
      held.current = scope ? { blockId: id, scope } : null
      redraw((n) => n + 1)
    }
    return {
      of: (id) => ({
        get current() {
          return read(id)
        },
        set current(next) {
          write(id, next)
        }
      }),
      get shown() {
        return shownId.current ? read(shownId.current) : null
      }
    }
  }, [])
  useEffect(() => {
    if (held.current) {
      held.current = null
      redraw((n) => n + 1)
    }
  }, [blockId])
  return api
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
