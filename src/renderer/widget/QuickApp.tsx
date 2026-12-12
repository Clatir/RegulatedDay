/**
 * „Do Skrzynki” (D385, D961 – one name): the window of the quick capture – one field, shown over every window only by your shortcut. Enter
 * saves a task of your own with this title into „Skrzynka” – „✓ W Skrzynce” under the field for the half second before the main process hides
 * the window (D985, `QuickWindow.afterSave`; the field read-only meanwhile – no keys taken) –, Esc hides it; the text stays while
 * it is hidden for another reason (a click elsewhere) and is gone once saved. A refusal (no folder, no title) is said
 * under the field. Prośby are added as before – this makes only tasks. The words of dates at the end of the title (`!jutro`,
 * `@pt` – D409) are told under the field before Enter, in the place of the refusal (the window's height stays) – with a length, an hour and a subcategory (`#anal`, D600–D602);
 * with nothing to say there the grey line names the words it reads (D985, `QUICK_WORDS_HINT` – the computers' window only).
 * A list of lines pasted into the field (N11, D605, D606) is asked about under it first („Dodać 5 spraw? · Enter · Esc – jeden tytuł”); Enter saves the
 * lines as sprawy and the window stays open with „Dodano 5 spraw · Cofnij” under the field until the text changes (or `UNDO_LINE_MS`), Esc pastes one title.
 * The phone shows it as a sheet (TEL4, T4200): `onSaved` (a title saved) and `onDone` (Esc) close the sheet as they hide the computers' window.
 * D847 (T4470): there it has „Dodaj” beside the field and „Wyślij” on the keyboard, no word of Enter or Esc, buttons in the pasted list's question; the text
 * is the sheet's (`text` / `onText`: it survives the sheet's closing, as it stays in the computers' hidden window).
 */
import { useEffect, useRef, useState } from 'react'
import { TITLE_MAX } from '@shared/model/requests'
import { quickPreview } from '@shared/quickDates'
import { QUICK_UNDO_ASKED, quickListSavedText, quickUndoText } from '@shared/quickList'
import { QUICK_NAME, QUICK_SAVED_MARK, QUICK_SAVED_MS, QUICK_SAVED_SPARE_MS, QUICK_WORDS_HINT } from '@shared/quickName'
import { quickSavedText } from '@shared/quickSaid'
import { UNDO_LINE_MS, WINDOW_EDGE } from '@shared/widget'
import { useCompact } from '../components/compact'
import { cx } from '../components/ui'
import { setWindowEscape } from '../lib/escape'
import { useQuickToday } from './quickToday'
import { PasteAnswer } from './PasteAnswer'
import { usePasteList } from './usePasteList'

export function QuickApp({ onDone, onSaved, text: held, onText }: { onDone?: () => void; onSaved?: (title: string) => void; text?: string; onText?: (text: string) => void }) {
  const compact = useCompact()
  const [own, setOwn] = useState('')
  const text = held ?? own
  const setText = onText ?? setOwn
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // D601: saved, but the queue asks about the day's file – the window stays open and says it (a calm line, not an error).
  const [asked, setAsked] = useState<string | null>(null)
  // N11: what the pasted list made – its sentence and, while it can be taken back, the id of its „Cofnij”.
  // `until`: when the line goes (set once – a „Cofnij” that did not go through does not start its 15 minutes again); `note`: why the last „Cofnij” did not.
  const [listLine, setListLine] = useState<{ text: string; batch: string | null; until: number; note?: string } | null>(null)
  // D985: Enter saved a title – „✓ W Skrzynce” for the half second until the window hides (the main process) or till it is hidden or shown again sooner. Only to be seen: the
  // field is read-only meanwhile – keys typed for the program below („ok”, Enter) and a paste save nothing and stay nowhere.
  const [saved, setSaved] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const { today, nowMin, categories, reload } = useQuickToday(text)
  const preview = quickPreview(text, today, categories, nowMin)
  useEffect(() => {
    setWindowEscape(() => (onDone ? onDone() : window.rd.quickClose()))
    const off = window.rd.onQuickShown(() => {
      setError(null)
      setAsked(null)
      setListLine(null)
      setSaved(false)
      reload()
      input.current?.focus()
      input.current?.select()
    })
    return () => {
      setWindowEscape(null)
      off()
    }
  }, [reload, onDone])
  // The window hidden (Esc, a click elsewhere, the half second over – `blur`) or given the focus again (shown anew – `focus`): „✓” and the read-only
  // field go at once – the next opening takes its first keys even before `onQuickShown` (sent after the window shows) comes. The timer is only a
  // spare (`QUICK_SAVED_SPARE_MS` after the half second): a window the main process hides late stays read-only till then, and one hidden with no
  // `blur` (Playwright's emulated focus – `hasFocus()` always true, no `blur`/`focus`) is freed (T5375).
  useEffect(() => {
    if (!saved) return
    const gone = () => setSaved(false)
    const timer = setTimeout(gone, QUICK_SAVED_MS + QUICK_SAVED_SPARE_MS)
    window.addEventListener('blur', gone)
    window.addEventListener('focus', gone)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('blur', gone)
      window.removeEventListener('focus', gone)
    }
  }, [saved])
  const save = async () => {
    if (busy) return
    setBusy(true)
    try {
      const r = await window.rd.quickAdd(text)
      if (r.ok) setText('')
      setListLine(null)
      if (r.ok && !r.asked) onSaved?.(r.title ?? '')
      // The phone's sheet closes at once (`onSaved`, D847) – the mark is the computers' window's; only while it has the focus: a window hidden
      // before the answer came (Esc, a click elsewhere – its blur is past) would keep it until shown again (T5375).
      setSaved(r.ok && !r.asked && !compact && document.hasFocus())
      setError(r.ok ? null : r.error)
      setAsked(r.ok && r.asked ? quickSavedText(r.title ?? '', { asked: true }) : null)
    } catch (e) {
      setError(`Nie zapisano: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setBusy(false)
    }
  }
  const until = listLine?.batch ? listLine.until : null
  useEffect(() => {
    if (until == null) return
    const timer = setTimeout(() => setListLine(null), Math.max(0, until - Date.now()))
    return () => clearTimeout(timer)
  }, [until])
  // The list's save in progress (a ref, not the state: a second Enter before the next render must meet it).
  const saving = useRef(false)
  const saveList = async (lines: string[]) => {
    saving.current = true
    setBusy(true)
    try {
      const r = await window.rd.quickAddMany(lines)
      setSaved(false)
      setError(r.ok ? null : r.error)
      setAsked(r.ok && r.asked ? quickListSavedText(r.count, { asked: true }) : null)
      setListLine(r.ok && !r.asked ? { text: quickListSavedText(r.count, { notPlaced: r.notPlaced }), batch: r.batch, until: Date.now() + UNDO_LINE_MS } : null)
    } catch (e) {
      setError(`Nie zapisano: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  const undoList = async () => {
    const batch = listLine?.batch
    if (!batch || busy) return
    setBusy(true)
    try {
      const r = await window.rd.quickUndo(batch)
      if (r.ok) setListLine({ text: r.asked ? QUICK_UNDO_ASKED : quickUndoText(r.undone, r.kept), batch: null, until: 0 })
      else {
        // Nothing was written and the list is given back (`again`): its „Cofnij” stays; else the list is spent.
        if (r.again) setListLine((l) => (l ? { ...l, note: r.error ?? '' } : l))
        else {
          setListLine(null)
          setError(r.error)
        }
      }
    } catch (e) {
      // A call that threw wrote nothing we know of: as a refusal in full, the button stays.
      setListLine((l) => (l ? { ...l, note: `Nie cofnięto: ${e instanceof Error ? e.message : String(e)}` } : l))
    } finally {
      setBusy(false)
    }
  }
  const paste = usePasteList({ value: text, setValue: setText, input, save: (lines) => (busy || saving.current ? false : (void saveList(lines), true)) })
  return (
    <div className={cx('flex flex-col justify-center gap-1 border bg-panel px-3 py-2', compact ? 'min-h-full border-line' : 'h-full')} style={compact ? undefined : { borderColor: WINDOW_EDGE }} data-testid="quick">
      {!compact && (
        <label className="text-[12px] text-muted" htmlFor="quick-title">
          {QUICK_NAME}
        </label>
      )}
      <div className="flex items-center gap-2">
        <input
          id="quick-title"
          ref={input}
          autoFocus
          className={cx('input', compact ? 'min-w-0 flex-1' : 'w-full')}
          value={text}
          readOnly={saved}
          maxLength={TITLE_MAX}
          placeholder={compact ? 'Co zapisać?' : 'Co zapisać? Enter zapisuje, Esc zamyka'}
          enterKeyHint={compact ? 'send' : undefined}
          aria-label={compact ? QUICK_NAME : undefined}
          onChange={(e) => {
            if (saved) return
            setText(e.currentTarget.value)
            setError(null)
            setAsked(null)
            setListLine(null)
          }}
          onPaste={(e) => {
            if (saved) return e.preventDefault()
            paste.onPaste(e)
          }}
          onKeyDown={(e) => {
            if (saved) {
              if (e.key === 'Enter') e.preventDefault()
              return
            }
            if (paste.onKeyDown(e)) return
            if (e.key === 'Enter') {
              e.preventDefault()
              void save()
            }
          }}
          data-testid="quick-title"
        />
        {compact && (
          <button type="button" className="h-[44px] shrink-0 rounded-md border border-lamp bg-lamp-soft px-4 text-[14px] text-fg-strong disabled:opacity-(--disabled-action)" disabled={busy || !text.trim()} onClick={() => void save()} data-testid="quick-save">
            Dodaj
          </button>
        )}
      </div>
      {paste.question ? (
        <PasteAnswer paste={paste} testId="quick-paste" />
      ) : error ? (
        <span className="text-[12px] text-rose" data-testid="quick-error">
          {error}
        </span>
      ) : asked ? (
        <span className="text-[12px] text-muted" data-testid="quick-asked">
          {asked}
        </span>
      ) : listLine ? (
        <span className="flex items-center gap-2 text-[12px] text-muted" data-testid="quick-list">
          <span data-testid="quick-list-text">{listLine.note ? `${listLine.text} · ${listLine.note}` : listLine.text}</span>
          {listLine.batch && (
            <button type="button" className="text-lamp hover:underline" disabled={busy} onClick={() => void undoList()} data-testid="quick-undo">
              Cofnij
            </button>
          )}
        </span>
      ) : saved ? (
        <span className="text-[12px] text-fg" data-testid="quick-saved">
          {QUICK_SAVED_MARK}
        </span>
      ) : preview ? (
        <span className="text-[12px] text-muted" data-testid="quick-preview">
          {preview}
        </span>
      ) : (
        !compact && (
          <span className="text-[12px] text-muted" data-testid="quick-hint">
            {QUICK_WORDS_HINT}
          </span>
        )
      )}
    </div>
  )
}
