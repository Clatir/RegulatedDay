/**
 * The phone's banners at the top that can be closed (D826, D828, D829). What was closed is kept in the phone's small values
 * (`KeyValue`, like the rest of its settings): the warning of versions – by its key (`versionWarningKey`: kind, device and the two
 * versions), „Co nowego” – by the version whose notes were handled. The red message's „×” is in memory only (T4378).
 */
import { create } from 'zustand'
import { compareVersions, parseVersion } from '@shared/update'
import type { KeyValue } from './host/host'

/** The versions of the warning that was closed („×”, D826). */
const WARN_KEY = 'rd.phone.warnDismissed'
/** The last version whose „Co nowego” was shown and closed – or the version of the first start, which shows none (D829). */
const NOTES_KEY = 'rd.phone.notesSeen'
/** Like the computers' „Co nowego” for a version with no section in the changelog. */
export const WHATS_NEW_EMPTY = 'Poprawki i drobne zmiany.'

export interface BannersState {
  /** The key of the warning of versions closed with „×”. */
  warnDismissed: string | null
  /** The text of the red message closed with „×” (in memory – a start of the app begins with the connection's own state). */
  messageDismissed: string | null
  /** „Co nowego” of this version, until it is closed. */
  notes: { version: string; text: string } | null
}

const FRESH: BannersState = { warnDismissed: null, messageDismissed: null, notes: null }

export const useBanners = create<BannersState>(() => FRESH)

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
    useBanners.setState({ warnDismissed: warn, notes: whats })
  } catch (e) {
    console.warn('banery telefonu: odczyt nie powiódł się', e)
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

export function dismissNotes(): void {
  const n = useBanners.getState().notes
  if (!n) return
  useBanners.setState({ notes: null })
  keep(NOTES_KEY, n.version)
}
