// adapted from FI src/mobile/app/PhoneSettings.tsx @ adfd8dd
/**
 * The phone's own settings (TEL3): the account and the folder, the sync, „Powiadomienia na telefonie” (D806 – on by default),
 * and one line for the settings only a computer has (D812). The shared settings are the computers' screens (TEL5).
 */
import { useEffect, useReducer } from 'react'
import { Segmented, Toggle } from '@renderer/components/ui'
import { useDensity } from '@renderer/store/density'
import { reopenSyncMessage } from '../banners'
import { changesWait } from '../changeText'
import { DENSITIES, DENSITY_LABEL, setDensity } from '../density'
import { signingLine } from '../host/host'
import { phoneHost } from '../hostRef'
import { changeFolder, syncNow, usePhone } from '../phone'
import { setTextSize, TEXT_SIZES, useTextSize } from '../textSize'
import { SignOutButton } from './SignOut'
import { SyncLogSection } from './SyncLogSection'

const SECTION = 'mb-3 rounded-md border border-line bg-panel p-4'
const BUTTON = 'h-[40px] rounded-md border border-line-strong px-3 text-[13px] text-fg disabled:opacity-50'
const PRIMARY = 'h-[40px] rounded-md border border-lamp bg-lamp-soft px-3 text-[13px] text-fg-strong disabled:opacity-50'

/** `expired` – the sign-in refused outside the scheduler's runs (`PhoneState.expired`, D841): said as the scheduler's „auth” (T4796). */
type SyncShown = { state: string; pending: number; message: string | null; lastSync: string | null; failed?: ReadonlyArray<{ rel: string; message: string }>; expired?: boolean }

/**
 * The sign-in to be given again (D867): refused by a run, or outside the runs and no run under way since (T4796) – never „Zsynchronizowano o …”
 * under the banner „Zaloguj ponownie”, which stands for both (`signInNeeded`).
 */
export const signInShown = (s: SyncShown): boolean => s.state === 'auth' || (!!s.expired && s.state !== 'syncing')

/** „1 plik nie przeszedł”, „2 pliki nie przeszły”, „5 plików nie przeszło” (D839). */
export function failedFilesText(n: number): string {
  if (n === 1) return '1 plik nie przeszedł'
  const few = n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)
  return few ? `${n} pliki nie przeszły` : `${n} plików nie przeszło`
}

/**
 * The sign-in expired (D867, T4488): what the banner on every screen and the settings say – the way back, and the changes that wait on the
 * phone meanwhile (never „Ustawienia telefonu”: the banner's own button signs in).
 */
export function authText(pending: number): string {
  return `Logowanie do OneDrive wygasło – zaloguj się ponownie.${pending ? ` ${waitingText(pending)}` : ''}`
}

/** The changes that wait on the phone – one form for any number (T4489, T4658; as `authText`): never „1 zmian do wysłania”. */
export const waitingText = (pending: number): string => `Zmiany czekające na telefonie: ${pending}.`

/** The sync's state in full – the settings' text: a message of the run (a refused file – the cause, T4081) before the quiet states. */
export function syncText(s: SyncShown): string {
  if (s.state === 'syncing') return 'Synchronizacja…'
  // D873 (T4601): the number with the noun's and the verb's right form – „1 zmiana czeka”, „2 zmiany czekają”, „5 zmian czeka”.
  if (signInShown(s)) return authText(s.pending)
  if (s.state === 'offline') return s.pending ? `Bez sieci – ${changesWait(s.pending)} na telefonie.` : 'Bez sieci.'
  if (s.state === 'error') return s.message ?? 'Błąd synchronizacji.'
  const waiting = s.pending ? waitingText(s.pending) : null
  // A refused file's cause with the changes that still wait (T4489) – one never hides the other.
  if (s.message) return waiting ? `${s.message} ${waiting}` : s.message
  if (waiting) return waiting
  return s.lastSync ? `Zsynchronizowano o ${new Date(s.lastSync).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}.` : 'Zsynchronizowano.'
}

/**
 * The sync's state short, for the line on every screen (D849, T4468): an error or a sign-in only named – the full text with its action is
 * the banner under the line (`SyncMessageBanner`); a refused file (D839) – a warning after the state, „dotknij” leads to the settings.
 */
export function syncLine(s: SyncShown): string {
  if (signInShown(s)) return 'Zaloguj się ponownie do OneDrive.'
  if (s.state === 'error') return 'Błąd synchronizacji.'
  const base = syncText({ ...s, message: null })
  const n = s.state === 'idle' ? (s.failed?.length ?? 0) : 0
  return n ? `${base} · ${failedFilesText(n)} – dotknij` : base
}

/**
 * The dot of the top's handle while the top of „Dziś” is away (D883 p. 4): pink – the sync failed (an error, the sign-in expired); amber – changes
 * wait to be sent (the count, or files OneDrive refused in a quiet run – they go again); none otherwise (offline with nothing waiting says nothing).
 */
export function syncDot(s: SyncShown): 'error' | 'waiting' | null {
  if (s.state === 'error' || s.state === 'auth') return 'error'
  if (s.pending > 0 || (s.state === 'idle' && (s.failed?.length ?? 0) > 0)) return 'waiting'
  return null
}

/** The dot said in the handle's name (no colour only). */
export const SYNC_DOT_WORDS = { error: 'błąd synchronizacji', waiting: 'zmiany czekają na wysłanie' } as const

export function PhoneSettings() {
  const account = usePhone((s) => s.account)
  const folder = usePhone((s) => s.folder)
  const sync = usePhone((s) => s.sync)
  const expired = usePhone((s) => s.expired)
  const textSize = useTextSize((s) => s.size)
  const density = useDensity((s) => s.density)
  const host = phoneHost()
  const [, refresh] = useReducer((n: number) => n + 1, 0)
  useEffect(() => host.phoneOut.on(refresh), [host])
  const signing = signingLine(host.signingExpiry, Date.now())
  // The permission of iOS read as the screen opens (D842): the card or the refusal's line follows it.
  useEffect(() => {
    host.refreshNoticePermission()
  }, [host])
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
          {/* D835, D876: asked first, with „Anuluj” – the same button as the folder screen's „wyloguj”. */}
          <SignOutButton testId="phone-signout" className={BUTTON} danger={`${BUTTON} border-rose text-rose`} cancel={BUTTON} />
        </div>
      </section>
      <section className={SECTION}>
        <h2 className="mb-2 text-[14px] font-medium text-fg-strong">Synchronizacja z OneDrive</h2>
        <p className="text-[13px] text-fg" data-testid="phone-sync-text">
          {syncText({ ...sync, expired })}
        </p>
        {/* D839: every file OneDrive did not take or give, with the cause – the line on the screens only counts them. */}
        {sync.state === 'idle' && sync.failed.length > 1 && (
          <ul className="mt-2 list-disc space-y-1 pl-4 text-[12px] text-muted" data-testid="phone-sync-failed">
            {sync.failed.map((f) => (
              <li key={f.rel}>
                {f.rel} – {f.message}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {/* The sign-in expired (D867, T4488): „Zaloguj ponownie” is the banner's at the top of every screen – also over this one; one button. */}
          <button className={BUTTON} disabled={sync.state === 'syncing'} onClick={() => {
              reopenSyncMessage()
              void syncNow()
            }} data-testid="phone-sync-now">
            Synchronizuj teraz
          </button>
        </div>
        <SyncLogSection />
      </section>
      <section className={SECTION}>
        <h2 className="mb-2 text-[14px] font-medium text-fg-strong">Powiadomienia</h2>
        <Toggle checked={host.notifyOn} onChange={(on) => void host.setNotify(on)} label="Powiadomienia na telefonie" data-testid="phone-notify" />
        {/* D842 (T4471): iOS's refusal said under the switch – it stays „on” and nothing comes, so the way out is named. */}
        {host.notifyOn && host.noticePermission === 'denied' && (
          <p className="mt-2 text-[12px] leading-snug text-rose" data-testid="phone-notify-denied">
            iOS nie pozwala tej aplikacji na powiadomienia – przypomnienia nie przyjdą. Włącz je w Ustawienia iOS › Powiadomienia › Regulated Day.
          </p>
        )}
        {/* The question of iOS has its context: what the notifications are, then the button that asks (once – iOS never asks twice) – „Włącz powiadomienia” (D892). */}
        {host.notifyOn && host.noticePermission === 'prompt' && (
          <div className="mt-3 rounded-md border border-lamp/60 bg-lamp-soft p-3" data-testid="phone-notify-card">
            <p className="text-[13px] leading-snug text-fg">Żeby przypomnienia „za 5 min” mogły przyjść, iOS musi na to pozwolić. Dotknij przycisku – iOS zapyta o zgodę jeden raz.</p>
            <button className={`${PRIMARY} mt-2`} onClick={() => void host.askNotices()} data-testid="phone-notify-allow">
              Włącz powiadomienia
            </button>
          </div>
        )}
        <p className="mt-2 text-[12px] leading-snug text-muted">
          Przypomnienia „za 5 min” przed sesją, zajęciami i dojazdem na najbliższy tydzień. Gdy komputer jest obecny, dźwięk gra na nim – telefon pokazuje je cicho.
        </p>
      </section>
      <section className={SECTION} data-testid="phone-text-size">
        <h2 className="mb-2 text-[14px] font-medium text-fg-strong">Rozmiar tekstu</h2>
        {/* D863: the whole screen grows with the text – the controls too, nothing wider than the screen. */}
        <Segmented value={textSize} options={TEXT_SIZES.map((z) => ({ value: z, label: `${Math.round(z * 100)} %` }))} onChange={setTextSize} aria-label="Rozmiar tekstu" data-testid="phone-text-size-pick" />
        <p className="mt-2 text-[12px] leading-snug text-muted">Powiększa tekst i przyciski tylko na tym telefonie.</p>
      </section>
      <section className={SECTION} data-testid="phone-density">
        <h2 className="mb-2 text-[14px] font-medium text-fg-strong">Gęstość</h2>
        {/* D898, D899: „Gęsta” – more of the day on the screen (smaller controls with the same touch area, a tighter axis); „Zwykła” – the sizes of 1.48.0. */}
        <Segmented value={density} options={DENSITIES.map((d) => ({ value: d, label: DENSITY_LABEL[d] }))} onChange={setDensity} aria-label="Gęstość" data-testid="phone-density-pick" />
        <p className="mt-2 text-[12px] leading-snug text-muted">„Gęsta” mieści więcej dnia na ekranie: mniejsze przyciski (pole dotyku zostaje duże) i ciaśniejsza oś. „Zwykła” – większe, jak dotąd. Tylko na tym telefonie.</p>
      </section>
      <section className={SECTION}>
        <p className="text-[13px] text-fg" data-testid="phone-pc-only">
          Pasek pulpitu, uruchamianie z Windows, kopie zapasowe i aktualizacje ustawiasz na komputerze.
        </p>
        <p className="mt-2 text-[12px] text-muted">Regulated Day {host.appVersion} · iPhone</p>
        {/* D861: AltStore's signature – the app stops starting after it. */}
        {signing && (
          <p className={`mt-1 text-[12px] ${signing.soon ? 'text-rose' : 'text-muted'}`} data-testid="phone-signing">
            {signing.text}
          </p>
        )}
      </section>
    </div>
  )
}
