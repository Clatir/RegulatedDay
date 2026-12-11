/**
 * „Dziennik synchronizacji” (P-16, D840) in Więcej → „Telefon i synchronizacja”: folded by default, the last errors of the sync
 * (the newest first, at most `SYNC_LOG_MAX`) and „Kopiuj” – the whole log to the clipboard, to be pasted where the cause is
 * looked for. No tokens and no files' contents in it (`syncLog.ts`).
 */
import { useState } from 'react'
import { phoneHost } from '../hostRef'
import { entryTime, logText, useSyncLog } from '../syncLog'

const BUTTON = 'h-[40px] rounded-lg border border-line-strong bg-panel px-3 text-[13px] text-fg disabled:opacity-50'

export function SyncLogSection() {
  const entries = useSyncLog((s) => s.entries)
  const [copied, setCopied] = useState<string | null>(null)
  const copy = async () => {
    try {
      const host = phoneHost()
      // This phone and its version first, the newest entry next.
      await host.api.copyText(logText(entries, `Regulated Day ${host.appVersion} · ${host.computerId}`))
      setCopied('Skopiowano dziennik.')
    } catch (e) {
      setCopied(`Nie udało się skopiować: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  return (
    <details className="mt-3 text-[13px]" data-testid="phone-sync-log">
      <summary className="min-h-[44px] cursor-pointer py-2 text-fg" data-testid="phone-sync-log-toggle">
        Dziennik synchronizacji ({entries.length})
      </summary>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <button className={BUTTON} disabled={!entries.length} onClick={() => void copy()} data-testid="phone-sync-log-copy">
          Kopiuj
        </button>
        {copied && (
          <span className="text-[12px] text-muted" data-testid="phone-sync-log-copied">
            {copied}
          </span>
        )}
      </div>
      {entries.length ? (
        <ol className="mt-2 max-h-[320px] overflow-y-auto font-mono text-[11px] leading-snug text-muted" data-testid="phone-sync-log-list">
          {[...entries].reverse().map((e, i) => (
            <li key={`${e.at}-${i}`} className="border-b border-line py-1 break-words">
              {entryTime(e.at)} · {e.text}
              {e.count > 1 ? ` (×${e.count})` : ''}
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-2 text-[12px] text-muted">Brak błędów synchronizacji.</p>
      )}
    </details>
  )
}
