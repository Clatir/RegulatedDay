// adapted from FI src/mobile/app/PhoneSettings.tsx @ adfd8dd
/**
 * The phone's own settings (TEL3): the account and the folder, the sync, „Powiadomienia na telefonie” (D806 – on by default),
 * and one line for the settings only a computer has (D812). The shared settings are the computers' screens (TEL5).
 */
import { useEffect, useReducer, useState } from 'react'
import { Toggle } from '@renderer/components/ui'
import { changesLost, changesText, changesWait } from '../changeText'
import { phoneHost } from '../hostRef'
import { changeFolder, pendingChanges, signIn, signOut, syncNow, usePhone } from '../phone'

const SECTION = 'mb-3 rounded-md border border-line bg-panel p-4'
const BUTTON = 'h-[40px] rounded-md border border-line-strong px-3 text-[13px] text-fg disabled:opacity-50'
const PRIMARY = 'h-[40px] rounded-md border border-lamp bg-lamp-soft px-3 text-[13px] text-fg-strong disabled:opacity-50'

export function syncText(s: { state: string; pending: number; message: string | null; lastSync: string | null }): string {
  if (s.state === 'syncing') return 'Synchronizacja…'
  if (s.state === 'offline') return s.pending ? `Bez sieci – ${changesWait(s.pending)} na telefonie.` : 'Bez sieci.'
  if (s.state === 'auth') return s.message ?? 'Zaloguj się ponownie do OneDrive.'
  if (s.state === 'error') return s.message ?? 'Błąd synchronizacji.'
  if (s.pending) return `${changesText(s.pending)} do wysłania.`
  return s.lastSync ? `Zsynchronizowano o ${new Date(s.lastSync).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}.` : 'Zsynchronizowano.'
}

export function PhoneSettings() {
  const account = usePhone((s) => s.account)
  const folder = usePhone((s) => s.folder)
  const sync = usePhone((s) => s.sync)
  const busy = usePhone((s) => s.busy)
  const host = phoneHost()
  const [, refresh] = useReducer((n: number) => n + 1, 0)
  useEffect(() => host.phoneOut.on(refresh), [host])
  const [confirmOut, setConfirmOut] = useState(false)
  const pending = confirmOut ? pendingChanges() : 0
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3" data-testid="phone-settings">
      <section className={SECTION}>
        <h2 className="mb-2 text-[14px] font-medium text-fg-strong">Konto i folder</h2>
        <p className="text-[13px] text-fg">Konto: {account ?? '—'}</p>
        <p className="text-[13px] text-fg" data-testid="phone-settings-folder">
          Folder: {folder ? `${folder.name}${folder.path ? ` (${folder.path})` : ''}` : '—'}
        </p>
        <p className="text-[12px] text-muted">Ten telefon: {host.computerId} · „iPhone” na liście komputerów</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className={BUTTON} onClick={changeFolder} data-testid="phone-change-folder">
            Inny folder
          </button>
          {confirmOut ? (
            <>
              <button className={`${BUTTON} border-rose text-rose`} onClick={() => void signOut()} data-testid="phone-signout-confirm">
                {pending ? `Wyloguj – ${changesLost(pending)}` : 'Wyloguj – kopia folderu zniknie z telefonu'}
              </button>
              {/* D876 (FX-19, U-11): the armed „Wyloguj” can be put down without leaving the screen. */}
              <button className={BUTTON} onClick={() => setConfirmOut(false)} data-testid="phone-signout-cancel">
                Anuluj
              </button>
            </>
          ) : (
            <button className={BUTTON} onClick={() => setConfirmOut(true)} data-testid="phone-signout">
              Wyloguj
            </button>
          )}
        </div>
      </section>
      <section className={SECTION}>
        <h2 className="mb-2 text-[14px] font-medium text-fg-strong">Synchronizacja z OneDrive</h2>
        <p className="text-[13px] text-fg" data-testid="phone-sync-text">
          {syncText(sync)}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {/* The sign-in expired (T4182): signed in again here – the sync line leads to this screen. */}
          {sync.state === 'auth' && (
            <button className={PRIMARY} disabled={busy} onClick={() => void signIn()} data-testid="phone-signin-again">
              {busy ? 'Logowanie…' : 'Zaloguj ponownie'}
            </button>
          )}
          <button className={BUTTON} disabled={sync.state === 'syncing'} onClick={() => void syncNow()} data-testid="phone-sync-now">
            Synchronizuj teraz
          </button>
        </div>
      </section>
      <section className={SECTION}>
        <h2 className="mb-2 text-[14px] font-medium text-fg-strong">Powiadomienia</h2>
        <Toggle checked={host.notifyOn} onChange={(on) => void host.setNotify(on)} label="Powiadomienia na telefonie" data-testid="phone-notify" />
        <p className="mt-2 text-[12px] leading-snug text-muted">
          Przypomnienia „za 5 min” przed sesją, zajęciami i dojazdem na najbliższy tydzień. Gdy komputer jest obecny, dźwięk gra na nim – telefon pokazuje je cicho.
        </p>
      </section>
      <section className={SECTION}>
        <p className="text-[13px] text-fg" data-testid="phone-pc-only">
          Pasek pulpitu, uruchamianie z Windows, kopie zapasowe i aktualizacje ustawiasz na komputerze.
        </p>
        <p className="mt-2 text-[12px] text-muted">Regulated Day {host.appVersion} · iPhone</p>
      </section>
    </div>
  )
}
