/**
 * The list „Kroki” of a block or a task (SNT5, D440): the field „Dodaj krok” (Enter adds and stays in the field for the next
 * one), the steps with a tick (a day's own – never a change of the block), a title edited in place, a removal, a drag to a new
 * place (the handle „⋮⋮”; Alt+↑ / Alt+↓ on a row – the keyboard's way), the counter „✓ 3 z 4” by the heading (D565 P24; the tile keeps „✓ 3/4”). The list changes
 * nothing by itself: every change is an op (`StepOp`) the screen saves – answering whether it was (the text stays in the
 * field when it was not). A template's list has no ticks (`ticks` off: every day starts with none, D440).
 * D460: each step may have a time (the field beside its title, empty allowed); the sum is said under the heading – „kroki:
 * 45 min z 1 h” with the block's length (`lengthMin`), „kroki: 45 min” in a task – with a warning when it is over the block
 * (nothing is refused: the block's length never follows the steps).
 */
import { useEffect, useId, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from 'react'
import { durationLabel } from '@shared/format'
import { addStepOp, STEP_NO_TITLE, STEP_TITLE_MAX, stepsProgress, type Step, type StepOp, type StepsKind } from '@shared/model/steps'
import { CommitField, FieldShell, TextField } from '../../components/fields'
import { useCompact } from '../../components/compact'
import { cx } from '../../components/ui'
import { useBusy } from '../../lib/busy'
import { DEL_RING, deleteMark, removeTarget, useDeleteResolver } from '../../lib/deleteKey'
import type { SaveAnswer } from '../../store/data'
import { toast } from '../../store/ui'
import { dropMove, keyMove, refusedOp, stepMinParse, stepMinText, stepsTimeLine } from './stepsUi'

export function StepsEditor({
  steps,
  ticks,
  kind = 'block',
  onTick,
  onOp,
  readOnly,
  lengthMin,
  removeAsks,
  aside
}: {
  steps: readonly Step[]
  /** Show the boxes (a block of a day, a task); off – a template's or a series' list. */
  ticks: boolean
  /** Whose list it is – a refusal before the send names it (a task's full list – „w zadaniu”). */
  kind?: StepsKind
  onTick?: (id: string, done: boolean) => void | Promise<unknown>
  /** One change of the list; the answer says whether it was saved (false – refused, the field keeps the text). */
  onOp: (op: StepOp) => Promise<SaveAnswer> | SaveAnswer | void
  readOnly?: boolean
  /** The block's length (D460: „kroki: X min z Y” and the warning past it); left out – a task (the sum alone). */
  lengthMin?: number | null
  /**
   * Whether a removal of a step will ask by itself now (a block of a series: its scope, not chosen yet for the panel – T798) –
   * Del then asks no question of its own (D462). Left out – never.
   */
  removeAsks?: () => boolean
  /** Beside the heading (D473: the version of the block's routine – „zwykła” / „na gorsze dni”). */
  aside?: ReactNode
}) {
  const compact = useCompact()
  // The phone (D865, T4603): the name has the whole row; the time, the arrows and „×” stand only on the step the finger touched last.
  const [touched, setTouched] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, run] = useBusy()
  const errorId = useId()
  const list = useRef<HTMLUListElement>(null)
  // The step to give the focus back to once the list shows its new order (an element that moves may lose it).
  const refocus = useRef<string | null>(null)
  const [drag, setDrag] = useState<{ id: string; over: { id: string; after: boolean } | null } | null>(null)
  const counter = ticks ? stepsProgress(steps) : null
  const time = stepsTimeLine(steps, lengthMin)

  useEffect(() => {
    const id = refocus.current
    if (!id) return
    const input = list.current?.querySelector<HTMLInputElement>(`[data-step-id="${id}"] input[type="text"]`)
    if (input) {
      refocus.current = null
      if (document.activeElement !== input) input.focus()
    }
  }, [steps])

  // D462: Del on the selected step (a click beside its fields, on its box or handle) removes it, as „×” does – a removal that
  // asks the series' scope is not asked twice.
  useDeleteResolver('step', (id) => {
    const step = readOnly ? undefined : steps.find((x) => x.id === id)
    return step ? removeTarget(step.title || 'krok', () => send({ op: 'remove', id }), removeAsks?.() === true) : null
  })

  const send = async (op: StepOp): Promise<boolean> => {
    const refused = refusedOp(steps, op, kind)
    if (refused) {
      setError(refused)
      toast(refused, 'error', 6000)
      return false
    }
    return (await onOp(op)) !== false
  }

  const add = () =>
    run(async () => {
      const title = text
      if (!title.trim()) {
        setError(STEP_NO_TITLE)
        return
      }
      // After the last step; the field is cleared at once and given back when the save did not happen (as a new task's title).
      setText('')
      setError(null)
      // Not saved: the title comes back unless something was typed meanwhile (that stays).
      if (!(await send(addStepOp(title)))) setText((now) => (now === '' ? title : now))
    })

  const move = (op: StepOp | null, id: string, keepFocus = true) => {
    if (!op) return
    // The phone's arrows: the keyboard must not come up under the finger (D872) – no focus given back to the name.
    if (keepFocus) refocus.current = id
    void send(op).then((ok) => {
      if (!ok) refocus.current = null
    })
  }

  const dragProps = (s: Step) => ({
    onDragOver: (e: DragEvent<HTMLLIElement>) => {
      if (!drag) return
      e.preventDefault()
      const r = e.currentTarget.getBoundingClientRect()
      const after = Number.isFinite(e.clientY) && r.height > 0 ? e.clientY > r.top + r.height / 2 : false
      if (drag.over?.id !== s.id || drag.over.after !== after) setDrag({ ...drag, over: { id: s.id, after } })
    },
    onDrop: (e: DragEvent<HTMLLIElement>) => {
      if (!drag) return
      e.preventDefault()
      const over = drag.over?.id === s.id ? drag.over : { id: s.id, after: false }
      const op = dropMove(steps, drag.id, over.id, over.after)
      setDrag(null)
      if (op) void send(op)
    }
  })

  return (
    <section className="flex flex-col gap-1.5" aria-label="Kroki" data-testid="block-steps">
      <div className="flex items-baseline gap-2">
        <h4 className="text-[12px] text-muted">Kroki</h4>
        {counter && (
          <span className="num text-[12px] text-muted" data-testid="steps-counter">
            {counter}
          </span>
        )}
        {time && (
          <span className="num text-[12px] text-muted" data-testid="steps-time">
            {time.text}
          </span>
        )}
        {aside && <span className="ml-auto">{aside}</span>}
      </div>
      {time?.warning && (
        <p className="text-[12px] text-lamp" role="status" data-testid="steps-over">
          {time.warning}
        </p>
      )}
      {steps.length > 0 && (
        <ul ref={list} className="flex flex-col gap-0.5" data-testid="steps-list">
          {steps.map((s) => {
            const dragging = drag?.id === s.id
            const mark = drag?.over?.id === s.id && drag.id !== s.id ? (drag.over.after ? 'after' : 'before') : null
            const minField = (
              <CommitField<number | null>
                value={s.min ?? null}
                parse={stepMinParse}
                format={stepMinText}
                // Only a time that differs is sent (an empty field left empty is no change).
                onCommit={(min) => void ((min ?? null) !== (s.min ?? null) && send({ op: 'min', id: s.id, min }))}
                // The phone (D894): the digits' pad has no „:” or „h” – the hint is written in digits and the reading of the text stands under the field.
                placeholder={compact ? 'np. 90' : 'czas'}
                inputMode={compact ? 'numeric' : undefined}
                readAs={(min) => (min == null ? '' : durationLabel(min))}
                readOnly={readOnly}
                shellClassName="w-[64px] shrink-0"
                className="h-[24px] w-full text-[12px]"
                errorPlacement="float"
                aria-label={`Czas kroku: ${s.title}`}
                data-testid="step-min"
              />
            )
            const removeButton = !readOnly && (
              <button type="button" className="px-1 text-[13px] leading-none text-muted hover:text-rose" onClick={() => void send({ op: 'remove', id: s.id })} aria-label={`Usuń krok: ${s.title}`} data-testid="step-remove">
                ×
              </button>
            )
            return (
              <li
                key={s.id}
                {...deleteMark('step', s.id)}
                className={cx('flex items-center gap-1.5 rounded-lg border border-transparent', compact && 'flex-wrap', DEL_RING, dragging && 'opacity-50', mark === 'before' && 'border-t-lamp', mark === 'after' && 'border-b-lamp')}
                data-testid="step"
                data-step-id={s.id}
                data-done={ticks && s.done ? 'true' : undefined}
                data-drop={mark ?? undefined}
                onKeyDown={(e: KeyboardEvent<HTMLLIElement>) => {
                  if (readOnly || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
                  e.preventDefault()
                  move(keyMove(steps, s.id, e.key), s.id)
                }}
                {...(readOnly ? {} : dragProps(s))}
                /* After the focus moved (the field left commits on its blur first), never on the press: a field unmounted under the finger would lose its words. */
                {...(compact ? { onClickCapture: () => setTouched(s.id), onFocusCapture: () => setTouched(s.id) } : {})}
              >
                {!readOnly && !compact && (
                  <span
                    className="cursor-grab select-none px-0.5 text-[11px] leading-none text-muted"
                    draggable
                    title="Przeciągnij, żeby zmienić kolejność (Alt+↑ / Alt+↓ na kroku)"
                    data-testid="step-handle"
                    onDragStart={(e) => {
                      setDrag({ id: s.id, over: null })
                      if (e.dataTransfer) {
                        e.dataTransfer.effectAllowed = 'move'
                        e.dataTransfer.setData('text/plain', s.id)
                        const row = e.currentTarget.closest('li')
                        if (row && e.dataTransfer.setDragImage) e.dataTransfer.setDragImage(row, 0, 0)
                      }
                    }}
                    onDragEnd={() => setDrag(null)}
                  >
                    ⋮⋮
                  </span>
                )}
                {ticks && <input type="checkbox" checked={s.done} disabled={readOnly} onChange={(e) => void onTick?.(s.id, e.currentTarget.checked)} aria-label={`Odhacz: ${s.title}`} data-testid="step-tick" />}
                <TextField
                  value={s.title}
                  onCommit={(title) => void send({ op: 'rename', id: s.id, title })}
                  required
                  max={STEP_TITLE_MAX}
                  shellClassName="min-w-0 flex-1"
                  className={cx('h-[24px] w-full text-[12.5px]', ticks && s.done && 'text-muted line-through')}
                  errorPlacement="below"
                  aria-label={`Krok: ${s.title}`}
                  data-testid="step-title"
                />
                {/* A computer: the time and „×” at the end of the row. */}
                {!compact && (
                  <>
                    {minField}
                    {removeButton}
                  </>
                )}
                {/* The phone (D887): without a touch, a step with a time shows it small under the name – the field of it stands in the tools of the touched step. */}
                {compact && !readOnly && touched !== s.id && s.min != null && (
                  <span className="num basis-full pl-1 text-[11px] leading-none text-muted" data-testid="step-time-hint">
                    {durationLabel(s.min)}
                  </span>
                )}
                {/* The phone (TEL5, T4266, D865): no drag of a handle on a finger – the order by two arrows (the same ops as Alt+↑ / Alt+↓); the tools only on the touched step. */}
                {compact && readOnly && minField}
                {compact && !readOnly && touched === s.id && (
                  <div className="flex basis-full items-center gap-1.5" data-testid="step-tools">
                    <span className="flex shrink-0">
                      <button type="button" className="px-1.5 text-muted" onClick={() => move(keyMove(steps, s.id, 'ArrowUp'), s.id, false)} aria-label={`Krok wyżej: ${s.title}`} data-testid="step-up">
                        ↑
                      </button>
                      <button type="button" className="px-1.5 text-muted" onClick={() => move(keyMove(steps, s.id, 'ArrowDown'), s.id, false)} aria-label={`Krok niżej: ${s.title}`} data-testid="step-down">
                        ↓
                      </button>
                    </span>
                    <span className="flex-1" />
                    {minField}
                    {removeButton}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {!readOnly && (
        <FieldShell error={error} errorId={errorId} placement="below" testId="step-add">
          <input
            className="input h-[26px] w-full text-[12.5px]"
            value={text}
            maxLength={STEP_TITLE_MAX}
            placeholder={compact ? 'Dodaj krok' : 'Dodaj krok – Enter dodaje kolejny'}
            aria-label="Dodaj krok"
            aria-invalid={error != null}
            aria-describedby={error ? errorId : undefined}
            spellCheck={false}
            onChange={(e) => {
              setText(e.currentTarget.value)
              setError(null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void add()
              }
            }}
            data-testid="step-add"
          />
        </FieldShell>
      )}
    </section>
  )
}
