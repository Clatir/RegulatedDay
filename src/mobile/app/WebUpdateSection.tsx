/**
 * „Wersja ekranów” in Więcej → Telefon (D833, T4509): the web app this launch runs (downloaded or built-in) and the built-in one,
 * „Aktualizuj automatycznie” and „Sprawdź teraz”, the state of the last check. Nothing on a platform without the update (the browser).
 */
import { Toggle } from '@renderer/components/ui'
import { checkWebUpdate, failedText, setWebAuto, statusText, useWebUpdate, versionLine } from '../webUpdate'

const SECTION = 'mb-3 rounded-lg border border-line bg-panel p-4'
const BUTTON = 'h-[40px] rounded-lg border border-line-strong bg-panel px-3 text-[13px] text-fg disabled:opacity-50'

export function WebUpdateSection() {
  const native = useWebUpdate((s) => s.native)
  const status = useWebUpdate((s) => s.status)
  const busy = useWebUpdate((s) => s.busy)
  if (!native) return null
  // The verdict on a version that did not start – its own line while the native part names it (T4534); the check's „bad” of the same
  // version is the same words: said once.
  const verdict = failedText(native)
  const said = statusText(status)
  const text = said === verdict ? null : said
  return (
    <section className={SECTION} data-testid="phone-web-update">
      <h2 className="mb-2 text-[14px] font-medium text-fg-strong">Wersja ekranów</h2>
      <p className="text-[13px] text-fg" data-testid="phone-web-version">
        {versionLine(native)}
      </p>
      {native.enabled ? (
        <>
          <div className="mt-2">
            <Toggle checked={native.auto} onChange={(on) => void setWebAuto(on)} label="Aktualizuj automatycznie" data-testid="phone-web-auto" />
          </div>
          <p className="mt-1 text-[12px] leading-snug text-muted">
            {native.auto
              ? 'Telefon sam pobiera nowe wersje ekranów z wydań na GitHubie (podpisane) i włącza je przy następnym uruchomieniu. Zmiany części natywnej – przez AltStore.'
              : 'Wyłączone – telefon nie pobiera nowych wersji ekranów i od następnego uruchomienia używa wersji wbudowanej.'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className={BUTTON} disabled={busy || !native.auto} onClick={() => void checkWebUpdate(true)} data-testid="phone-web-check">
              Sprawdź teraz
            </button>
          </div>
          {verdict && (
            <p className="mt-2 text-[12px] leading-snug text-rose" data-testid="phone-web-failed">
              {verdict}
            </p>
          )}
          {text && (
            <p className={`mt-2 text-[12px] leading-snug ${status.kind === 'error' || status.kind === 'bad' ? 'text-rose' : 'text-muted'}`} data-testid="phone-web-status">
              {text}
            </p>
          )}
        </>
      ) : (
        <p className="mt-1 text-[12px] leading-snug text-muted" data-testid="phone-web-off">
          Ta wersja aplikacji nie aktualizuje jeszcze ekranów sama – nowe wersje instalujesz w AltStore (My Apps → Update).
        </p>
      )}
    </section>
  )
}
