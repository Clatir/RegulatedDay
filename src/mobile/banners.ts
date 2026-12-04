/**
 * The phone's banners at the top that can be closed (D826, D828, D829). What was closed is kept in the phone's small values
 * (`KeyValue`, like the rest of its settings): the warning of versions – by its key (`versionWarningKey`: kind, device and the two
 * versions), „Co nowego” – by the version whose notes were handled. They load beside the first screens (`loaded` – till then both banners
 * wait, so a closed one never flashes). The red message's „×” is in memory only and closes one occurrence of it (T4378, T4382).
 */
import { create } from 'zustand'
import { compareVersions, parseVersion } from '@shared/update'
import type { KeyValue } from './host/host'
import { usePhone } from './phone'

/** The versions of the warning that was closed („×”, D826). */
const WARN_KEY = 'rd.phone.warnDismissed'
/** The last version whose „Co nowego” was shown and closed – or the version of the first start, which shows none (D829). */
const NOTES_KEY = 'rd.phone.notesSeen'
/** Like the computers' „Co nowego” for a version with no section in the changelog. */
export const WHATS_NEW_EMPTY = 'Poprawki i drobne zmiany.'

export interface BannersState {
  /** What was closed is read (or could not be): the warning of versions and „Co nowego” wait for it. */
  loaded: boolean
  /** The key of the warning of versions closed with „×”. */
  warnDismissed: string | null
  /** The text of the red message closed with „×” while it stands (in memory – a start of the app begins with the connection's own state). */
  messageDismissed: string | null
  /** The same for the sync's own full message under the line (D849, T4469) – an error or a sign-in needed. */
  syncDismissed: string | null
  /** The same for the bar of the phone's storage (D834, its own beside the message). */
  storageDismissed: string | null
  /** „Co nowego” of this version, until it is closed. */
  notes: { version: string; text: string } | null
}

const FRESH: BannersState = { loaded: false, warnDismissed: null, messageDismissed: null, syncDismissed: null, storageDismissed: null, notes: null }

export const useBanners = create<BannersState>(() => FRESH)

// T4382: the closed message's occurrence ends when the message changes – gone (the same error after „Spróbuj ponownie” is a new one) or
// another text; heard here, not by the banner, so also while the shell is not on the screen (the phone's start, the sign-in).
usePhone.subscribe((s, prev) => {
  const { messageDismissed, storageDismissed } = useBanners.getState()
  if (s.message !== prev.message && messageDismissed !== null && s.message !== messageDismissed) useBanners.setState({ messageDismissed: null })
  if (s.storageBar !== prev.storageBar && storageDismissed !== null && s.storageBar !== storageDismissed) useBanners.setState({ storageDismissed: null })
})

// T4469: the sync message's occurrence ends when the problem does – the state is no more an error or a sign-in needed (not the run in
// between: every retry starts with the message cleared, and a banner closed would come back with each one) – or the text changes;
// „Synchronizuj teraz” of the settings starts a new one too (`reopenSyncMessage`, D832).
usePhone.subscribe((s, prev) => {
  const closed = useBanners.getState().syncDismissed
  if (closed === null || s.sync === prev.sync) return
  const problem = s.sync.state === 'error' || s.sync.state === 'auth'
  const running = s.sync.state === 'syncing'
  if (running) return
  if (!problem || s.sync.message !== closed) useBanners.setState({ syncDismissed: null })
})

let store: KeyValue | null = null

/** A write to the phone's values that fails loses only the memory of „×” – never the banner's use. */
function keep(key: string, value: string): void {
  void store?.set(key, value).catch((e: unknown) => console.warn('baner telefonu: zapis nie powiódł się', e))
}

/** The start: what was closed as it was; this version's „Co nowego” after an update (the first start – none, the version only noted). */
export async function loadBanners(kv: KeyValue, version: string, notes: string): Promise<void> {
  store = kv
  try {
    const warn = await kv.get(WARN_KEY)
    const seen = await kv.get(NOTES_KEY)
    let whats: BannersState['notes'] = null
    if (seen === null || !parseVersion(seen)) keep(NOTES_KEY, version)
    else if (parseVersion(version) && compareVersions(version, seen) > 0) whats = { version, text: notes.trim() }
    useBanners.setState({ loaded: true, warnDismissed: warn, notes: whats })
  } catch (e) {
    console.warn('banery telefonu: odczyt nie powiódł się', e)
    useBanners.setState({ loaded: true })
  }
}

/** Tests: a start of the app with an empty memory. */
export function resetBanners(): void {
  store = null
  useBanners.setState(FRESH)
}

export function dismissVersionWarning(key: string): void {
  useBanners.setState({ warnDismissed: key })
  keep(WARN_KEY, key)
}

export function dismissMessage(text: string): void {
  useBanners.setState({ messageDismissed: text })
}

export function dismissStorage(text: string): void {
  useBanners.setState({ storageDismissed: text })
}

export function dismissNotes(): void {
  const n = useBanners.getState().notes
  if (!n) return
  useBanners.setState({ notes: null })
  keep(NOTES_KEY, n.version)
}

export function dismissSyncMessage(text: string): void {
  useBanners.setState({ syncDismissed: text })
}

/** The user asks the sync again by hand: the same error after it is a new one and shows (D832). */
export function reopenSyncMessage(): void {
  if (useBanners.getState().syncDismissed !== null) useBanners.setState({ syncDismissed: null })
}
