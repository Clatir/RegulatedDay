/**
 * The phone (T4190): the days older than its copy's window of logs whose logs are on OneDrive only – one line with „Pobierz”
 * on the screens that read every day (Statystyki „od początku”, the search). Fetched only when the user asks (never by
 * itself – a phone's storage and data are the user's). Nothing on a computer (`window.rd.oldLogs` absent) nor when nothing is
 * missing. A fetch ended (here, or one begun before the screen opened) – the screen reads its days again (`onFetched`); the
 * folder opened or its data changed – the line counts the missing days again (`onData`).
 */
import { useEffect, useRef, useState } from 'react'
import type { OldLogs } from '@shared/api'
import { plural } from '@shared/format'
import { cx } from './ui'

const daysText = (n: number): string => `${n} ${plural(n, 'dzień', 'dni', 'dni')}`

/** The line's words before its button. */
export const oldLogsText = (windowDays: number): string => `Dni starsze niż ${windowDays} dni: dane z komputera nie są jeszcze na telefonie –`
/** „Pobierz” the phone's window refused (its call failed): said under the line, never a silent nothing (T4366). */
export const OLD_LOGS_REFUSED = 'Pobieranie się nie zaczęło – spróbuj ponownie.'

const isOldLogs = (x: unknown): x is OldLogs => !!x && typeof (x as OldLogs).days === 'number' && typeof (x as OldLogs).fetching === 'boolean'

export function OldLogsLine({ onFetched, testId = 'old-logs', className }: { onFetched: () => void; testId?: string; className?: string }) {
  const [state, setState] = useState<OldLogs | null>(null)
  const fetched = useRef(onFetched)
  const was = useRef(false)
  const take = useRef<(x: unknown) => void>(() => undefined)
  useEffect(() => {
    fetched.current = onFetched
  })
  useEffect(() => {
    const rd = window.rd
    if (typeof rd.oldLogs !== 'function') return
    let alive = true
    take.current = (x) => {
      if (!alive || !isOldLogs(x)) return
      if (was.current && !x.fetching) fetched.current()
      was.current = x.fetching
      setState(x)
    }
    const read = () => void rd.oldLogs!().then(take.current, () => undefined)
    read()
    const off = rd.onOldLogs?.((x) => take.current(x))
    // The folder opened or its data changed (the sync brought days): the days missing counted again (T4366).
    const offData = typeof rd.onData === 'function' ? rd.onData(read) : null
    return () => {
      alive = false
      if (typeof off === 'function') off()
      if (typeof offData === 'function') offData()
    }
  }, [])
  if (!state || (state.days === 0 && !state.fetching)) return null
  const fetch = () => {
    const rd = window.rd
    if (typeof rd.fetchOldLogs !== 'function') return
    take.current({ ...state, fetching: true, error: null })
    void rd.fetchOldLogs().then(take.current, () => take.current({ ...state, fetching: false, error: OLD_LOGS_REFUSED }))
  }
  return (
    <div className={cx('flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px]', className)} data-testid={testId}>
      <span className="text-muted">{oldLogsText(state.windowDays)}</span>
      <button type="button" className="btn" disabled={state.fetching} onClick={fetch} data-testid={`${testId}-fetch`}>
        {state.fetching ? `Pobieram… (jeszcze ${daysText(state.days)})` : `Pobierz (${daysText(state.days)})`}
      </button>
      {state.error && !state.fetching && (
        <span className="w-full text-rose" data-testid={`${testId}-error`}>
          {state.error}
        </span>
      )}
    </div>
  )
}
