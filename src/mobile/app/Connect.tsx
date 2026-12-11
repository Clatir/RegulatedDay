// adapted from FI src/mobile/app/Connect.tsx @ adfd8dd
/**
 * The phone's connecting screens (TEL3): the Microsoft account (the app's own Azure registration built in – D807), the data
 * folders found on its OneDrive with their devices, one confirmed (D811), and the folder's first copy.
 */
import { useState, type ReactNode } from 'react'
import type { FoundFolder } from '../sync/folders'
import { idOf } from '../sync/graph'
import { changesGo, changesLost, changesWhich, filesOf, waitingChanges } from '../changeText'
import { MEMORY_ONLY_TEXT, backToFolder, changeFolder, chooseFolder, dropDiscard, giveUpCopy, retryFirstSync, retryStart, searchFolders, signIn, signInNeeded, usePhone } from '../phone'
import { SignOutButton } from './SignOut'

function Frame({ step, title, children }: { step?: string; title: string; children: ReactNode }) {
  return (
    <div className="flex h-full flex-col overflow-auto bg-bg px-5 pt-[max(2rem,env(safe-area-inset-top))] pb-8" data-testid="phone-connect">
      <div className="mb-6">
        <div className="text-[18px] font-medium text-fg-strong">Regulated Day</div>
        <div className="text-[13px] text-muted">na telefonie · ten sam folder co na komputerze</div>
      </div>
      <MemoryOnlyBanner className="mb-3 rounded-lg border border-danger p-3 text-[13px] leading-snug text-danger" />
      <div className="rounded-lg border border-line bg-panel p-4">
        {step && <div className="mb-1 text-[12px] text-muted">{step}</div>}
        <h1 className="mb-3 text-[15px] font-medium text-fg-strong">{title}</h1>
        {children}
      </div>
    </div>
  )
}

/** The copy in memory alone (T4733): said on every screen – the connecting ones and the window's – for as long as the app runs. */
export function MemoryOnlyBanner({ className }: { className: string }) {
  const on = usePhone((s) => s.memoryOnly)
  return on ? (
    <p className={className} role="alert" data-testid="phone-memory-only">
      {MEMORY_ONLY_TEXT}
    </p>
  ) : null
}

/** The connecting screen's problem – and the bar of the phone's storage (D834), its own line. */
function Message() {
  const message = usePhone((s) => s.message)
  const storage = usePhone((s) => s.storageBar)
  return (
    <>
      {storage && (
        <p className="mt-3 text-[13px] leading-snug text-danger" data-testid="phone-storage">
          {storage}
        </p>
      )}
      {message && (
        <p className="mt-3 text-[13px] leading-snug text-danger" data-testid="phone-message">
          {message}
        </p>
      )}
    </>
  )
}

// 6a (D1030): the main action is the accent's full fill with the text on it (the disabled one – the one dimming of the main actions), the others a panel with a line.
const BUTTON = 'h-[44px] w-full rounded-lg border text-[14px] disabled:opacity-50'
const PRIMARY = 'h-[44px] w-full rounded-lg border border-accent bg-accent text-[14px] font-medium text-on-accent disabled:opacity-(--disabled-action)'
const SECONDARY = `${BUTTON} border-line-strong bg-panel text-fg`

export function Splash({ text }: { text: string }) {
  return (
    <div className="flex h-full items-center justify-center bg-bg text-[13px] text-muted" data-testid="phone-splash">
      {text}
    </div>
  )
}

/**
 * The start failed – the copy of the folder not read (D852): the cause and „Spróbuj ponownie”; the copy stays as it is (said only
 * with a folder chosen – D890). From the second failed start (D890; a copy read too slowly is none – T4821): „Inny folder” and „Wyloguj” too, with the warning – they give
 * the copy up: the first touch asks („… – kopia folderu zniknie z telefonu”, as D835) with „Anuluj” beside it (D876, T4795), the
 * second does it; while it is done nothing here can be touched (T4673).
 */
export function StartFailedScreen() {
  const kept = usePhone((s) => !!s.folder)
  const again = usePhone((s) => s.startFailures >= 2)
  const [asked, setAsked] = useState<'folder' | 'signout' | null>(null)
  const [going, setGoing] = useState(false)
  const giveUp = async (how: 'folder' | 'signout'): Promise<void> => {
    setGoing(true)
    let reloading = false
    try {
      // Given up – the app starts afresh (the page reloads; nothing here to touch meanwhile – T4734); not – its cause on the screen.
      reloading = await giveUpCopy(how)
    } finally {
      if (!reloading) {
        setGoing(false)
        setAsked(null)
      }
    }
  }
  const choice = (how: 'folder' | 'signout', label: string, id: string, className: string) =>
    asked === how ? (
      <>
        <button className={className} disabled={going} onClick={() => void giveUp(how)} data-testid={`${id}-confirm`}>
          {label} – kopia folderu zniknie z telefonu
        </button>
        {/* D876: the armed give-up put down without leaving the screen – as the armed „Wyloguj” (T4795). */}
        <button className={`${SECONDARY} mt-2`} disabled={going} onClick={() => setAsked(null)} data-testid={`${id}-cancel`}>
          Anuluj
        </button>
      </>
    ) : (
      <button className={className} disabled={going} onClick={() => setAsked(how)} data-testid={id}>
        {label}
      </button>
    )
  return (
    <Frame title="Nie udało się wczytać kopii folderu">
      {kept && <p className="mb-3 text-[13px] leading-snug text-fg">Kopia folderu i zmiany zostają na telefonie – nic nie zostało usunięte.</p>}
      <button className={PRIMARY} disabled={going} onClick={retryStart} data-testid="phone-start-retry">
        Spróbuj ponownie
      </button>
      {again && (
        <>
          <p className="mt-3 mb-2 text-[13px] leading-snug text-danger" data-testid="phone-start-warning">
            „Inny folder” i „Wyloguj” usuwają kopię folderu z telefonu – niewysłane zmiany mogą przepaść.
          </p>
          {choice('folder', 'Inny folder', 'phone-start-other', SECONDARY)}
          {choice('signout', 'Wyloguj', 'phone-start-signout', `${BUTTON} mt-2 border-danger text-danger`)}
        </>
      )}
      <Message />
    </Frame>
  )
}

export function SignInScreen() {
  const busy = usePhone((s) => s.busy)
  const ready = usePhone((s) => s.clientReady)
  return (
    <Frame step="Krok 1 z 2" title="Konto Microsoft z OneDrive">
      <p className="mb-3 text-[13px] leading-snug text-fg">
        Zaloguj się kontem, na którego OneDrive jest folder danych Regulated Day. Telefon czyta i zapisuje ten sam folder co komputer.
      </p>
      {ready ? (
        <button className={PRIMARY} disabled={busy} onClick={() => void signIn()} data-testid="phone-signin">
          {busy ? 'Logowanie…' : 'Zaloguj w Microsoft'}
        </button>
      ) : (
        <p className="rounded-lg border border-line-strong p-3 text-[13px] leading-snug text-fg" data-testid="phone-no-client">
          Ta wersja aplikacji nie ma jeszcze rejestracji w Azure, więc nie może się zalogować. Rejestrację robisz raz, na swoim koncie Microsoft – kroki w instrukcji „Regulated Day na iPhonie”; potem zbuduj aplikację z jej identyfikatorem klienta.
        </p>
      )}
      <Message />
      <p className="mt-4 text-[12px] leading-snug text-muted">Hasło wpisujesz tylko na stronie Microsoft; telefon dostaje dostęp do plików OneDrive.</p>
    </Frame>
  )
}

const dateText = (at: number): string => new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(at)

function FolderCard({ f, index, chosen, onPick }: { f: FoundFolder; index: number; chosen: boolean; onPick: () => void }) {
  const devices = f.devices.filter((d) => !d.forgotten)
  return (
    <button
      className={`mb-2 block w-full rounded-lg border p-3 text-left ${chosen ? 'border-accent bg-accent-soft' : 'border-line-strong bg-panel'}`}
      onClick={onPick}
      aria-pressed={chosen}
      data-testid={`phone-folder-${index}`}
    >
      <div className="text-[14px] font-medium text-fg-strong">{f.name}</div>
      {f.path && <div className="text-[12px] text-muted">{f.path}</div>}
      <div className="mt-1 text-[12px] leading-snug text-fg" data-testid={`phone-folder-${index}-devices`}>
        {devices.length ? devices.map((d) => `${d.name} (${d.appVersion})`).join(' · ') : 'Bez komputerów'}
      </div>
      {devices[0] && <div className="text-[12px] text-muted">ostatnio używany: {dateText(devices[0].lastSeen)}</div>}
    </button>
  )
}

export function FolderScreen() {
  const account = usePhone((s) => s.account)
  const found = usePhone((s) => s.found)
  const searching = usePhone((s) => s.searching)
  const busy = usePhone((s) => s.busy)
  const current = usePhone((s) => s.folder)
  const discard = usePhone((s) => s.discard)
  const back = usePhone((s) => s.back)
  const signedOut = usePhone(signInNeeded)
  // The changes did not go up for the sign-in – the last run's own answer (T4799): offline they wait for the network, whatever was refused before.
  const runRefused = usePhone((s) => s.sync.state === 'auth')
  const offline = usePhone((s) => s.sync.state === 'offline')
  const [picked, setPicked] = useState<number | null>(null)
  const index = picked ?? (found && found.length === 1 ? 0 : found?.findIndex((f) => !!current && idOf(f.id) === idOf(current.id)) ?? -1)
  const chosen = found && index != null && index >= 0 ? found[index] : undefined
  // Changes made here that could not go up: another folder only once confirmed – they would be lost (T4178).
  const losing = discard && chosen && discard.id === chosen.id ? discard.pending : 0
  return (
    <Frame step="Krok 2 z 2" title="Folder danych na OneDrive">
      {searching ? (
        <p className="text-[13px] text-muted" data-testid="phone-folder-searching">
          Szukam folderów z danymi Regulated Day…
        </p>
      ) : found == null ? (
        // The search failed (D841): its reason below, „Szukaj ponownie” – and „Zaloguj ponownie” when the sign-in was refused (below, T4746).
        <p className="mb-3 text-[13px] leading-snug text-fg" data-testid="phone-folder-failed">
          Nie udało się wyszukać folderów na OneDrive.
        </p>
      ) : found.length === 0 ? (
        <p className="mb-3 text-[13px] leading-snug text-fg" data-testid="phone-folder-none">
          Na tym koncie nie znalazłem folderu z plikiem rd.json. Jeśli komputer założył go przed chwilą, OneDrive może go jeszcze nie widzieć – spróbuj za kilka minut.
        </p>
      ) : (
        <>
          <p className="mb-3 text-[13px] leading-snug text-fg">{found.length === 1 ? 'Znalazłem folder z danymi – sprawdź, czy to ten z komputera:' : 'Znalazłem kilka folderów z danymi – wybierz ten z komputera:'}</p>
          {found.map((f, i) => (
            <FolderCard
              key={f.id}
              f={f}
              index={i}
              chosen={i === index}
              onPick={() => {
                setPicked(i)
                // The question was about the choice made before (T4196): asked again once a folder is chosen.
                dropDiscard()
              }}
            />
          ))}
          {losing > 0 && runRefused ? (
            // The sign-in expired (T4194): the changes go up once signed in again – no offer to lose them.
            <>
              <p className="mb-2 text-[13px] leading-snug text-danger" data-testid="phone-folder-pending">
                Na telefonie {waitingChanges(losing)}, {changesWhich(losing)} nie udało się wysłać na OneDrive. Zaloguj się ponownie, żeby wysłać zmiany.
              </p>
              <button className={`${PRIMARY} mt-1`} disabled={busy} onClick={() => void signIn()} data-testid="phone-folder-signin">
                {busy ? 'Logowanie…' : 'Zaloguj ponownie'}
              </button>
            </>
          ) : losing > 0 ? (
            <>
              <p className="mb-2 text-[13px] leading-snug text-danger" data-testid="phone-folder-pending">
                Na telefonie {waitingChanges(losing)}, {changesWhich(losing)} nie udało się wysłać na OneDrive.{' '}
                {signedOut
                  ? `${offline ? 'Połącz się z internetem i zaloguj się ponownie' : 'Zaloguj się ponownie'}, żeby wysłać zmiany.`
                  : `Po zmianie folderu ${changesGo(losing)} – połącz się z internetem i spróbuj ponownie albo zostań przy obecnym folderze.`}
              </p>
              {/* The safe way first (T4196): the changes sent again, the folder changed only once they went up. */}
              <button className={`${PRIMARY} mt-1`} disabled={busy} onClick={() => chosen && void chooseFolder(chosen)} data-testid="phone-folder-retry">
                {busy ? 'Łączenie…' : 'Spróbuj ponownie'}
              </button>
              {/* Never while the sign-in is to be given again (T4194, T4824): signing in may still send them – its one button is below. */}
              {!signedOut && (
                <button className={`${BUTTON} mt-2 border-danger text-danger`} disabled={busy} onClick={() => chosen && void chooseFolder(chosen, { discard: true })} data-testid="phone-folder-discard">
                  {busy ? 'Łączenie…' : `Połącz – ${changesLost(losing)}`}
                </button>
              )}
            </>
          ) : (
            <button className={`${PRIMARY} mt-1`} disabled={busy || !chosen} onClick={() => chosen && void chooseFolder(chosen)} data-testid="phone-folder-connect">
              {busy ? 'Łączenie…' : 'Połącz z tym folderem'}
            </button>
          )}
        </>
      )}
      {/* The sign-in refused (a search that failed – D841): this screen has no banner – its one button is here (D867, T4776, T4746); the list's own
          one stands for the changes the run could not send for it (T4799). Not while searching (T4791): signing in starts a search of its own. */}
      {signedOut && !searching && !(losing > 0 && runRefused) && (
        <button className={`${PRIMARY} mt-2`} disabled={busy} onClick={() => void signIn()} data-testid="phone-folder-signin">
          {busy ? 'Logowanie…' : 'Zaloguj ponownie'}
        </button>
      )}
      {/* D841: also after a failed search – never „Szukam folderów…” that searches nothing. */}
      {!searching && (
        <button className={`${SECONDARY} mt-2`} onClick={() => void searchFolders()} data-testid="phone-folder-search">
          Szukaj ponownie
        </button>
      )}
      {back && (
        <button className={`${SECONDARY} mt-2`} disabled={busy} onClick={backToFolder} data-testid="phone-folder-back">
          Wróć
        </button>
      )}
      <Message />
      {account && (
        <div className="mt-4 text-[12px] text-muted">
          Konto: <span className="text-fg">{account}</span> ·{' '}
          {/* D835: asked first, as in the phone's settings – its own test id here. */}
          <SignOutButton testId="phone-folder-signout" label="wyloguj" className="text-accent underline" danger={`${BUTTON} mt-2 border-danger text-danger`} cancel={`${SECONDARY} mt-2`} />
        </div>
      )}
    </Frame>
  )
}

export function FirstSyncScreen() {
  const sync = usePhone((s) => s.sync)
  const busy = usePhone((s) => s.busy)
  const folder = usePhone((s) => s.folder)
  const failed = sync.state === 'error' || sync.state === 'offline' || sync.state === 'auth'
  const p = sync.progress
  const pct = p && p.total ? Math.round((p.done / p.total) * 100) : 0
  return (
    <Frame title={failed ? 'Pobieranie przerwane' : 'Pierwsza kopia folderu'}>
      <p className="mb-3 text-[13px] leading-snug text-fg">
        {failed ? 'Pobrane pliki zostają na telefonie – kolejna próba dokończy resztę.' : `Telefon pobiera folder „${folder?.name ?? ''}” z OneDrive. Przy dużej historii trwa to kilka minut; potem działa także bez sieci.`}
      </p>
      {!failed && (
        <div data-testid="phone-first-sync">
          <div className="mb-1 h-[6px] w-full rounded-full bg-raised">
            <div className="h-full rounded-full bg-accent transition-[width] duration-150" style={{ width: `${pct}%` }} />
          </div>
          <div className="text-[12px] text-muted">{p && p.total ? `${p.done} z ${p.total} ${filesOf(p.total)}` : 'Lista plików…'}</div>
        </div>
      )}
      {failed && (
        <>
          <p className="mb-3 text-[13px] text-danger" data-testid="phone-message">
            {sync.message}
          </p>
          <div className="flex gap-2">
            {sync.state === 'auth' ? (
              // The sign-in refused (D841): signed in again here, the copy goes on.
              <button className={PRIMARY} disabled={busy} onClick={() => void signIn()} data-testid="phone-first-signin">
                {busy ? 'Logowanie…' : 'Zaloguj ponownie'}
              </button>
            ) : (
              <button className={PRIMARY} onClick={() => void retryFirstSync()} data-testid="phone-retry">
                Spróbuj ponownie
              </button>
            )}
            <button className={SECONDARY} onClick={changeFolder}>
              Inny folder
            </button>
          </div>
        </>
      )}
    </Frame>
  )
}
