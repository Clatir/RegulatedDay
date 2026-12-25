/**
 * The suggestions under „Nazwa” of a new block (D1120): before typing the six most frequent blocks added before, from two letters on the list
 * of those the words name. A click (a tap) or ↑ / ↓ and Enter takes one; Enter without a choice does what the field did before, Tab moves on.
 * One for the panel („Dziś”, „Szablony”) and the small window of „Tydzień”.
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type MutableRefObject } from 'react'
import type { PlanBlock } from '@shared/model/plan'
import { availableBlocks, suggestBlocks, suggestedPatch, suggestionText, takesLength, type BlockSuggestion } from '@shared/similar'
import { useCompact } from '../../components/compact'
import type { FieldHandle } from '../../components/fields'
import { cx } from '../../components/ui'
import { usePastBlocks } from '../../store/pastBlocks'
import type { Names } from './blockView'

export interface BlockSuggest {
  /** The list to draw under the field. */
  list: React.ReactNode
  /** What the name's `TextField` needs: the text as typed, the keys of the list, its handle and what a screen reader is told. */
  field: {
    onType: (text: string | null) => void
    onKey: (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => boolean
    handle: MutableRefObject<FieldHandle | null>
    combo: { listId: string; activeId: string | null; expanded: boolean } | undefined
  }
}

const RELEASES = ['mouseup', 'dragend', 'keydown'] as const

export function useBlockSuggest(o: {
  /** A new block: else nothing is read and nothing shown. */
  on: boolean
  names: Names
  /** The committed name of the block ('' – none): a name of your own is no place for a suggestion. */
  name: string
  /** What the block holds now – a suggestion's length goes in only while this one's is still the default. */
  now: Pick<PlanBlock, 'categoryId' | 'variantId' | 'durationMin'>
  /** The length is yours (a range dragged, a length typed): never changed by a suggestion. */
  lengthYours?: boolean
  noSession?: boolean
  onPick: (patch: Partial<PlanBlock>, s: BlockSuggestion) => void
}): BlockSuggest {
  const past = usePastBlocks(o.on)
  const all = useMemo(() => availableBlocks(past, o.names, { noSession: o.noSession === true }), [past, o.names, o.noSession])
  const [typed, setTyped] = useState<string | null>(null)
  const [active, setActive] = useState<number | null>(null)
  // One taken: nothing is offered until you type in the name again (another one instead of it).
  const [taken, setTaken] = useState(false)
  // The length the one taken gave: not yours, the next one taken sets its own.
  const [given, setGiven] = useState<number | null>(null)
  const handle = useRef<FieldHandle | null>(null)
  const listId = useId()
  // A mouse button pressed below the list takes the cursor from „Nazwa”: the letters become the name and the list would go before the button is
  // released – what is under it would jump up and the click miss. The list stays as it was until then (T6771).
  const [held, setHeld] = useState<ReturnType<typeof suggestBlocks> | null>(null)
  const pressed = useRef(false)
  const shown = held ?? (o.on && !taken && (typed != null || o.name === '') ? suggestBlocks(all, typed ?? '') : null)
  const items = shown?.items ?? []
  const categories = o.names.settings.categories
  const length = { yours: o.lengthYours === true, given }
  const at = active != null && active < items.length ? active : null
  const open = items.length > 0
  useEffect(() => {
    if (!open) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const down = (e: MouseEvent) => {
      clearTimeout(timer)
      // A select opens its own list at the press, where it stands then: the suggestions go before it, not under it.
      pressed.current = !(e.target instanceof Element && e.target.closest('select'))
    }
    // The click comes right after the release: the list goes once it has been told.
    const up = () => {
      timer = setTimeout(() => {
        pressed.current = false
        setHeld(null)
      })
    }
    // A release the page was not told of (outside the window, over a native menu): the next move without a button, or a key.
    const moved = (e: MouseEvent) => {
      if (pressed.current && !e.buttons) up()
    }
    window.addEventListener('mousedown', down, true)
    window.addEventListener('mousemove', moved, true)
    for (const e of RELEASES) window.addEventListener(e, up, true)
    return () => {
      clearTimeout(timer)
      pressed.current = false
      window.removeEventListener('mousedown', down, true)
      window.removeEventListener('mousemove', moved, true)
      for (const e of RELEASES) window.removeEventListener(e, up, true)
    }
  }, [open])
  const take = (s: BlockSuggestion) => {
    // The letters typed to find it are no name of the block.
    handle.current?.drop()
    setTyped(null)
    setActive(null)
    setTaken(true)
    const patch = suggestedPatch(s, o.now, categories, length)
    if (patch.durationMin != null) setGiven(patch.durationMin)
    o.onPick(patch, s)
  }
  const onKey = (e: KeyboardEvent): boolean => {
    if (!items.length || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return false
    const chips = shown!.mode === 'top'
    if (e.key === 'ArrowDown' || (chips && at != null && e.key === 'ArrowRight')) setActive(at == null ? 0 : Math.min(at + 1, items.length - 1))
    else if (at != null && (e.key === 'ArrowUp' || (chips && e.key === 'ArrowLeft'))) setActive(at === 0 ? null : at - 1)
    else if (at != null && e.key === 'Enter') take(items[at]!)
    else if (at != null && e.key === 'Escape') {
      e.stopPropagation()
      setActive(null)
    } else return false
    e.preventDefault()
    return true
  }
  return {
    list: items.length ? <SuggestionList id={listId} mode={shown!.mode} items={items} active={at} takesLength={takesLength(o.now, categories, length)} onPick={take} /> : null,
    field: {
      onType: (text) => {
        setHeld(text == null && pressed.current ? shown : null)
        setTyped(text)
        setActive(null)
        if (text != null) setTaken(false)
      },
      onKey,
      handle,
      combo: o.on ? { listId, activeId: at == null ? null : `${listId}-${at}`, expanded: items.length > 0 } : undefined
    }
  }
}

function SuggestionList({ id, mode, items, active, takesLength, onPick }: { id: string; mode: 'top' | 'list'; items: readonly BlockSuggestion[]; active: number | null; takesLength: boolean; onPick: (s: BlockSuggestion) => void }) {
  const compact = useCompact()
  const chips = mode === 'top'
  return (
    // `shrink-0`: the panel is a scrolling column – a clipped child of it would give its height away to the fields under it.
    <div
      id={id}
      role="listbox"
      aria-label="Wcześniejsze bloki"
      // „Gęsta” on the phone (D898): a chip looks small and takes a finger 7 px over and under it – the rows stand that far apart.
      className={chips ? 'flex shrink-0 flex-wrap gap-1.5 in-data-[density=dense]:gap-y-3.5' : 'flex shrink-0 flex-col overflow-hidden rounded-md border border-line'} data-testid="block-suggestions" data-mode={mode}>
      {items.map((s, i) => {
        const full = suggestionText(s, takesLength)
        return (
          <button
            key={s.key}
            id={`${id}-${i}`}
            type="button"
            role="option"
            aria-selected={active === i}
            aria-label={full}
            title={full}
            // Chosen with the arrows from „Nazwa”: Tab goes on to the next field as before.
            tabIndex={-1}
            // The cursor stays in „Nazwa”: the letters typed are not committed as a name.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(s)}
            className={
              chips
                ? cx('max-w-full break-words rounded-full border px-2.5 text-[12px]', compact ? 'min-h-[44px] px-3 text-[13px]' : 'py-0.5', active === i ? 'border-lamp bg-lamp-soft text-fg-strong' : 'border-line-strong text-fg hover:bg-raised')
                : cx('flex w-full flex-wrap items-baseline gap-x-1 border-line px-2 text-left text-[12.5px] [&+&]:border-t', compact ? 'min-h-[44px] content-center text-[13.5px]' : 'py-1', active === i ? 'bg-lamp-soft' : 'hover:bg-raised')
            }
            data-testid="block-suggestion"
          >
            {chips ? (
              <>
                {s.title}
                {takesLength && <span className="num text-muted"> {s.durationMin}</span>}
              </>
            ) : (
              <>
                <span className="min-w-0 break-words text-fg-strong">{s.title}</span>{' '}
                <span className="min-w-0 break-words text-muted">{full.slice(s.title.length).trim()}</span>
              </>
            )}
          </button>
        )
      })}
    </div>
  )
}
