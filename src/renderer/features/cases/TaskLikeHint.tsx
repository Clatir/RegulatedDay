/**
 * The suggestion beside the field of a new task (D1121): „Zakupy · 15 min” of a similar earlier task, taken with Tab or a tap. Not taken – the
 * task gets „Inne” and 30 min as before (D384); a word you write at the end of the title („1h30”, „#anal”) always wins. One for „Nowe zadanie”
 * of „Sprawy”, the window „Do Skrzynki” (the phone's sheet too) and the bar's field.
 */
import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { parseQuickWords, type QuickCategory } from '@shared/quickDates'
import { fold } from '@shared/search'
import { likeText, offeredLike, similarTask, type PastTask, type TaskLike } from '@shared/similar'
import { useCompact } from '../../components/compact'
import { cx } from '../../components/ui'

export interface TaskLikeField {
  /** What was taken and still holds – to be saved with the title; undefined – nothing (the defaults). */
  like: TaskLike | undefined
  /** Tab while an offer stands takes it; true – taken. `shown` – the hint is drawn now: with another line in its place (an error, „Cofnij”) Tab moves on. */
  onKey: (e: KeyboardEvent, shown: boolean) => boolean
  /** The offer, or what was taken with „×”; null – nothing to say. */
  hint: React.ReactNode
  /** Forgets what was taken (saved, the field cleared). */
  reset: () => void
  /** Takes off the length alone (the phone's „15 min” lit by what was taken, pressed again – D1125); with nothing else taken the offer stands anew. */
  dropLength: () => void
}

/** The first word of a title, folded – what an offer taken stays with: the title rewritten from the start is another task. */
const firstWord = (title: string): string => fold(title.trim().split(/\s+/)[0] ?? '').text

export function useTaskLike(o: { text: string; past: readonly PastTask[]; today: string | null; categories: readonly QuickCategory[]; nowMin?: number | null }): TaskLikeField {
  const [taken, setTaken] = useState<{ like: TaskLike; first: string } | null>(null)
  const empty = o.text.trim() === ''
  useEffect(() => {
    if (empty) setTaken(null)
  }, [empty])
  const words = o.today == null || empty ? null : parseQuickWords(o.text, o.today, o.categories, o.nowMin ?? null)
  const title = words ? (/\s$/.test(o.text) ? `${words.title} ` : words.title) : ''
  const similar = useMemo(() => similarTask(title, o.past), [title, o.past])
  const holds = taken != null && firstWord(title).startsWith(taken.first) ? taken.like : null
  const offer = words ? offeredLike(holds ?? similar, words) : null
  const like = holds && offer ? offer : undefined
  const take = () => {
    if (similar) setTaken({ like: similar, first: firstWord(title) })
  }
  const onKey = (e: KeyboardEvent, shown: boolean): boolean => {
    if (!shown || e.key !== 'Tab' || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey || like || !offer) return false
    e.preventDefault()
    take()
    return true
  }
  const text = offer ? likeText(offer, (id) => o.categories.find((c) => c.id === id)?.name ?? 'Inne') : ''
  return {
    like,
    onKey,
    hint: offer ? <LikeHint text={text} taken={like != null} onTake={take} onDrop={() => setTaken(null)} /> : null,
    reset: () => setTaken(null),
    dropLength: () => {
      if (!taken) return
      const { estimateMin: _off, ...rest } = taken.like
      setTaken(offeredLike(rest, { estimateMin: null, categoryId: words?.categoryId ?? null }) ? { ...taken, like: rest } : null)
    }
  }
}

function LikeHint({ text, taken, onTake, onDrop }: { text: string; taken: boolean; onTake: () => void; onDrop: () => void }) {
  const compact = useCompact()
  // A long name wraps; in the one line of the window „Do Skrzynki” (`whitespace-nowrap`) it ends with „…”.
  const words = 'min-w-0 overflow-hidden text-ellipsis'
  const size = compact ? 'min-h-[44px] px-3 text-[13px]' : 'px-2 text-[12px] leading-[16px]'
  return (
    // „Gęsta” on the phone (D898): the chip looks small and takes a finger 7 px over and under it – room kept, so the field above and the row below keep theirs.
    <span className={cx('flex min-w-0 max-w-full items-center gap-1', compact && 'in-data-[density=dense]:py-[7px]')} role="status" data-testid="task-like" data-taken={taken || undefined}>
      {taken ? (
        <>
          {/* No place to tap: in „Gęsta” as high as the offer looks – the sheet does not jump when it is taken. */}
          <span className={cx('flex min-w-0 items-center rounded-full border border-lamp bg-lamp-soft text-fg-strong', size, compact && 'in-data-[density=dense]:min-h-[30px]')} title={text} data-testid="task-like-taken">
            <span className={words}>✓ {text}</span>
          </span>
          <button
            type="button"
            className={cx('shrink-0 rounded-full text-muted hover:text-fg', compact ? 'min-h-[44px] min-w-[44px] text-[16px]' : 'px-1 text-[13px] leading-[16px]')}
            aria-label="Nie stosuj podpowiedzi"
            title="Nie stosuj podpowiedzi"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onDrop}
            data-testid="task-like-drop"
          >
            ×
          </button>
        </>
      ) : (
        <button
          type="button"
          className={cx('flex min-w-0 items-center gap-1.5 rounded-full border border-dashed border-line-strong text-left text-fg hover:bg-raised', size)}
          title={text}
          aria-label={`Przyjmij podpowiedź: ${text}`}
          // From the field Tab takes it – the button itself is for the mouse and a finger.
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()}
          onClick={onTake}
          data-testid="task-like-offer"
        >
          <span className={words}>{text}</span>
          {!compact && <span className="shrink-0 text-[10.5px] text-muted">Tab</span>}
        </button>
      )}
    </span>
  )
}
