// adapted from FI src/mobile/app/Shell.tsx @ adfd8dd
/**
 * The phone's window (TEL3, TEL4): the computers' main window (`App`) in one narrow column (`CompactContext` – no side menu), a thin
 * line with the sync, the banner of versions (D810, D815 – a warning, saving goes on) and the menu at the bottom (D813, D823): Dziś ·
 * Tydzień · „+” (the quick entry as a sheet from the bottom – the protocol of the computers' „Do Skrzynki”) · Sprawy · Szukaj (the
 * palette on the full screen) · Więcej (the other screens and the phone's own settings). The window stays mounted under „Więcej” and the settings: its state
 * (the day shown, an open panel) is kept. D898: on the window's tab the sync's short state stands in the row of the bar „Teraz” (`BarSync` – the
 * window's `PhoneSlot`); „Więcej” and „Telefon” keep the line at the top. On „Dziś” (D883) the top (the bar with the sync) and the menu at the bottom
 * can be put away – the top by the icon ⌃/⌄ in the day's row (`PhoneTopToggle`, with the sync's dot while away), the menu by the line on its edge,
 * away a round button in the corner; D900 – both at once by a double tap of the day's row. The strip of the pools is the day's (`TodayPage`).
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { create } from 'zustand'
import { App, PHONE_TOP_HIDE, showPhoneTop } from '@renderer/app/App'
import { PAGE_LABEL, SEARCH_LABEL } from '@renderer/app/pages'
import { ReleaseText } from '@renderer/components/ReleaseText'
import { CompactContext } from '@renderer/components/compact'
import { Toasts } from '@renderer/components/Toasts'
import { ErrorBoundary } from '@renderer/app/ErrorBoundary'
import { WindowBoundary, type WindowGuard } from '@renderer/app/WindowBoundary'
import { WINDOW_GUARDS } from '@renderer/app/windowGuards'
import { PHONE_NAV_VAR } from '@renderer/components/touchBars'
import { cx } from '@renderer/components/ui'
import { commitActiveField } from '@renderer/lib/commit'
import { installEscape, useEscapeLayer } from '@renderer/lib/escape'
import { OnView } from '@renderer/lib/onView'
import { useKeyboardInset } from '@renderer/lib/useKeyboardInset'
import { useDialogFocus } from '@renderer/lib/useDialogFocus'
import { BARE_DIALOG } from '@renderer/lib/outside'
import { nativeKeyboard } from '../keyboard'
import { closeSearch, openSearch, useSearch } from '@renderer/features/search/searchStore'
import { loadData } from '@renderer/store/data'
import { pageShown, useFeatures } from '@renderer/store/features'
import { loadMachinePrefs } from '@renderer/store/machine'
import { loadUpdate } from '@renderer/store/update'
import { loadWidget } from '@renderer/store/widget'
import { navigate, openDay, openPick, toast, useUi, type Page } from '@renderer/store/ui'
import { versionWarningKey } from '@shared/phoneVersion'
import { QuickApp } from '@renderer/widget/QuickApp'
import { ScrollAway } from '@renderer/components/ScrollAway'
import { useHandleFocus, useSwipe } from '@renderer/components/PanelHandle'
import { PhoneSlotsContext, type PhoneSlots } from '@renderer/components/phoneSlots'
import { closeNow, leaveWindow, usePhoneChrome } from '@renderer/store/phoneChrome'
import { openConcepts } from '@renderer/store/help'
import { focusHandleOf, panelId, setPanelHidden, usePanelAway } from '@renderer/store/dayPanels'
import { dismissMessage, dismissNotes, dismissStorage, dismissSyncMessage, dismissVersionWarning, useBanners, WHATS_NEW_EMPTY } from '../banners'
import { phoneHost } from '../hostRef'
import { takeQuickBatch } from '../quickBatch'
import { quickAddedToast } from './quickAdded'
import { signIn, signInNeeded, syncNow, usePhone } from '../phone'
import type { LeftRecord } from '../sync/engine'
import { leftText } from '../sync/scheduler'
import { MemoryOnlyBanner } from './Connect'
import { authText, PhoneSettings, SYNC_DOT_WORDS, syncDot, syncLine, syncShort, syncTone } from './PhoneSettings'
import { useScrollAway } from './scrollAway'

/** `main` – the window („Dziś” and the other screens); `more` – the list of „Więcej”; `phone` – the phone's own settings. */
export type PhoneTab = 'main' | 'more' | 'phone'
export const usePhoneTab = create<{ tab: PhoneTab; quick: boolean; /** The quick entry's text – it survives the sheet's closing, as on the computers (D847, T4470). */ quickText: string; /** That text is a request's without a name in it („bez osoby”, D1122) – it goes with the text. */ quickAsRequest: boolean; /** „Ważne” chosen for that text (D1125) – it goes with the text. */ quickImportant: boolean }>(() => ({ tab: 'main', quick: false, quickText: '', quickAsRequest: false, quickImportant: false }))

// D871 (T4647): the window left for „Więcej” or the phone's settings – the screens' pick mode ends and their selection goes (the window stays
// mounted, hidden: its bar of the selection would stand over the other tab).
usePhoneTab.subscribe((s, prev) => {
  if (prev.tab === 'main' && s.tab !== 'main') leaveWindow()
})

/** The screens of the menu's own places; the rest are under „Więcej”. */
export const NAV_PAGES: readonly Page[] = ['today', 'week', 'requests']
/** The screens of „Więcej”, in the order of the computers' menu (`PAGE_LABEL`). */
export const MORE_PAGES: readonly Page[] = ['calendar', 'stats', 'templates', 'routines', 'room', 'history', 'settings']

/** Another tab: the field being typed in saves first (the screen goes without a blur). */
export function setPhoneTab(tab: PhoneTab): void {
  commitActiveField()
  usePhoneTab.setState({ tab })
}

/**
 * A screen of the window: from any tab; „Dziś” tapped on „Dziś” (the window in front) brings today back. From „Więcej” or the
 * phone's settings a screen the window already shows only brings the window (T4369): the day, a new block's draft, the way back
 * and the search's pick stay as they were.
 */
export function goPage(page: Page): void {
  commitActiveField()
  const inFront = usePhoneTab.getState().tab === 'main'
  usePhoneTab.setState({ tab: 'main' })
  const here = useUi.getState().page === page
  if (here && !inFront) return
  if (page === 'today' && here) openDay(null)
  else navigate(page)
}

/** „Szukaj” of the menu (D823): the window comes to the front, the palette opens over it – from any tab. */
export function showSearch(): void {
  setPhoneTab('main')
  openSearch()
}

/** A place of the menu touched while the search is open (it stays in front of the menu, UX-TEL-8): the search closes, then the place's own – none if `here`: the window shows that screen now (the search may be open over „Więcej”, Ctrl+K). */
function leaveSearch(go: () => void, here = false): void {
  if (useSearch.getState().open) {
    closeSearch()
    // The screen the window shows already: only the search goes – a new navigation would lose the day, the way back and the pick (T4369).
    if (here) return
  }
  go()
}

/**
 * „Dodaj” of the menu: with the search open it closes first and the sheet opens only once the palette is gone – the palette's cleanup gives the focus back to the field
 * it took it from, and in the same commit that would be the sheet's own field's loss (the old field under the sheet would have the cursor, review r2).
 */
function openQuickFromNav(): void {
  if (!useSearch.getState().open) return openQuick()
  closeSearch()
  requestAnimationFrame(openQuick)
}

export const openQuick = (): void => {
  commitActiveField()
  // One sheet at a time (D1127): opened from outside the window (a link) over the sheet „Teraz” – that one closes.
  closeNow()
  // An empty field starts as a task, as on the computers.
  usePhoneTab.setState((s) => ({ quick: true, quickAsRequest: s.quickAsRequest && !!s.quickText.trim(), quickImportant: s.quickImportant && !!s.quickText.trim() }))
}
export const closeQuick = (): void => usePhoneTab.setState({ quick: false })

/** The head of the sheet (D1125): more than „Do Skrzynki” stands in it – as the menu's „Dodaj” that opens it. */
export const QUICK_SHEET_TITLE = 'Dodaj'

/** „+ Blok” of the sheet (D1125): a new block of today on „Dziś” (as „Nowy blok” of the search) – after the sheet is gone, so its draft keeps the focus. */
function newBlockFromQuick(): void {
  closeQuick()
  requestAnimationFrame(() => {
    setPhoneTab('main')
    openPick({ page: 'today', day: null }, { kind: 'command', id: 'newBlock' }, false)
  })
}

let booted = false

/** The renderer's stores read `window.rd` once the folder is there (StrictMode mounts twice – once only). */
function boot(): void {
  if (booted) return
  booted = true
  document.documentElement.dataset.view = 'main'
  installEscape()
  void loadMachinePrefs()
  void loadWidget()
  void loadUpdate()
  void loadData()
}

export function SyncLine() {
  const sync = usePhone((s) => s.sync)
  // The sign-in refused outside the runs (D841) – the line says it as the banner does (T4796).
  const expired = usePhone((s) => s.expired)
  // A refused file's warning only where the line says it – the quiet state after a run (T4640), never while syncing.
  const tone = syncTone({ ...sync, expired })
  return (
    // A long message (RootGoneError, 133 characters) wraps inside the screen: `min-w-0`, not `shrink-0` – the page never scrolls sideways (P-23, T4462).
    <button className={cx('ml-auto min-h-[22px] min-w-0 px-1 text-right text-[11px] break-words', tone)} onClick={() => setPhoneTab('phone')} data-testid="phone-sync" data-state={sync.state} data-pending={sync.pending}>
      {syncLine({ ...sync, expired })}
    </button>
  )
}

/**
 * D898 (T4900, T4905): the sync's short state in the row of the bar „Teraz” – the window's `PhoneSlot`, on the window's tab only (the other tabs
 * have the line, `PhoneTop`: one `phone-sync` on the screen). The tone as the line's, the line's words its name; a tap opens the phone's settings.
 * One line, cut at its share of the row: the full text of a problem is the banner under the top (`SyncMessageBanner`).
 */
export function BarSync() {
  const tab = usePhoneTab((s) => s.tab)
  const sync = usePhone((s) => s.sync)
  const expired = usePhone((s) => s.expired)
  if (tab !== 'main') return null
  const shown = { ...sync, expired }
  return (
    <button
      type="button"
      className={cx('flex h-[30px] max-w-[40%] shrink-0 items-center px-1.5 text-[11px] whitespace-nowrap', syncTone(shown))}
      aria-label={syncLine(shown)}
      onClick={() => setPhoneTab('phone')}
      data-testid="phone-sync"
      data-state={sync.state}
      data-pending={sync.pending}
    >
      {/* The words are cut inside the button: a button that clips (`overflow: hidden`) would clip its own area of 44 pt as well. */}
      <span className="min-w-0 truncate">{syncShort(shown)}</span>
    </button>
  )
}

/**
 * D885: a run that left records as copies (gone from the data folder on a computer, changed here) says it once – a toast of
 * its own, whatever screen is open. Rendered outside the hidden window.
 */
export function LeftNotice() {
  const left = usePhone((s) => s.sync.left)
  useEffect(() => {
    if (left === leftTold) return
    leftTold = left
    const text = leftText(left)
    if (text) toast(text, 'info', 10_000)
  }, [left])
  return null
}

/**
 * The run's list of records left as copies already told (its array – one for each run): kept beyond the shell's mount, so a run
 * before it (the first copy, a screen without the shell) is told once it mounts, and never twice.
 */
let leftTold: readonly LeftRecord[] | null = null

/** „×” of the banners at the top (D826, D828, D829): a touch target of 44 px. */
function DismissButton({ onClick, testId }: { onClick: () => void; testId: string }) {
  return (
    <button className="flex h-[44px] w-[44px] shrink-0 items-center justify-center text-[22px] leading-none text-muted" aria-label="Zamknij" onClick={onClick} data-testid={testId}>
      ×
    </button>
  )
}

/** D813: a bar at the top for as long as the problem lasts; „×” (D826) hides it until another pair of versions (`versionWarningKey`). */
export function VersionBanner() {
  const w = usePhone((s) => s.version)
  const dismissed = useBanners((s) => s.warnDismissed)
  const loaded = useBanners((s) => s.loaded)
  if (!w || !loaded) return null
  const key = versionWarningKey(w, phoneHost().appVersion)
  if (key === dismissed) return null
  return (
    <div className="flex shrink-0 items-start border-b border-warn/50 bg-panel pl-3 text-[12.5px] leading-snug text-warn" role="status" data-testid="phone-version-banner" data-kind={w.kind}>
      <span className="min-w-0 flex-1 py-2">{w.text}</span>
      <DismissButton onClick={() => dismissVersionWarning(key)} testId="phone-version-dismiss" />
    </div>
  )
}

/** „Co nowego w wersji X ▸” after the app's update (D829): one line, a tap opens the notes, „×” closes them for this version. */
export function NotesBanner() {
  const notes = useBanners((s) => s.notes)
  const loaded = useBanners((s) => s.loaded)
  const [open, setOpen] = useState(false)
  if (!notes || !loaded) return null
  return (
    <div className="shrink-0 border-b border-line bg-panel text-[12.5px]" data-testid="phone-whats-new">
      <div className="flex items-center">
        <button className="flex min-h-[44px] min-w-0 flex-1 items-center px-3 text-left font-medium text-lamp" aria-expanded={open} onClick={() => setOpen(!open)} data-testid="phone-whats-new-toggle">
          {`Co nowego w wersji ${notes.version} ${open ? '▾' : '▸'}`}
        </button>
        <DismissButton onClick={dismissNotes} testId="phone-whats-new-dismiss" />
      </div>
      {open && (
        <ReleaseText text={notes.text || WHATS_NEW_EMPTY} className="max-h-[40vh] overflow-y-auto px-3 pb-2.5" data-testid="phone-whats-new-notes" />
      )}
    </div>
  )
}

/**
 * The bar of the phone's storage (D834): its own line under the memory-only one (T4778) – both say what the phone's memory does –
 * closed with „×” as the red message (`banners.ts`).
 */
export function StorageBanner() {
  const storage = usePhone((s) => s.storageBar)
  const dismissed = useBanners((s) => s.storageDismissed)
  return storage && storage !== dismissed ? <RedLine text={storage} testId="phone-storage" onDismiss={() => dismissStorage(storage)} /> : null
}

/**
 * The red message under the sync line; „×” (D828) hides it while it stands – a message changed or gone and back shows again
 * (T4382, `banners.ts`).
 */
export function MessageBanner() {
  const message = usePhone((s) => s.message)
  const dismissed = useBanners((s) => s.messageDismissed)
  return message && message !== dismissed ? <RedLine text={message} testId="phone-message" onDismiss={() => dismissMessage(message)} /> : null
}

function RedLine({ text, testId, onDismiss }: { text: string; testId: string; onDismiss: () => void }) {
  return (
    <div className="flex shrink-0 items-start border-b border-line pl-3 text-[12.5px] text-rose" data-testid={testId}>
      <span className="min-w-0 flex-1 py-2">{text}</span>
      <DismissButton onClick={onDismiss} testId={`${testId}-dismiss`} />
    </div>
  )
}

/**
 * The sync's own problem in full under the line (D849): the whole text, the line says only the state; the action – try again, or sign in.
 * An error: „×” (D828, D832) closes this occurrence (T4469, `banners.ts`); not the connection screens' message (`MessageBanner`). The
 * sign-in expired (D867, T4488): the banner „Zaloguj ponownie” stands on every screen until signed in – no „×”, with the changes waiting;
 * the one button of the sign-in (the phone's settings have none of their own).
 */
export function SyncMessageBanner() {
  const sync = usePhone((s) => s.sync)
  const connect = usePhone((s) => s.message)
  const busy = usePhone((s) => s.busy)
  const dismissed = useBanners((s) => s.syncDismissed)
  // Refused by a run or outside the runs (the folders' search, D841) – the one „Zaloguj ponownie” of the window (T4746).
  const auth = usePhone(signInNeeded)
  // An error's text the same as the red message above (the first copy's failure sets both) is said once.
  if (!auth && (sync.state !== 'error' || !sync.message || sync.message === dismissed || sync.message === connect)) return null
  return (
    <div className="flex shrink-0 items-start border-b border-line pl-3 text-[12.5px] text-rose" role="status" data-testid="phone-sync-message" data-state={sync.state}>
      <div className={cx('min-w-0 flex-1 py-2', auth && 'pr-3')}>
        <p className="break-words">{auth ? authText(sync.pending) : sync.message}</p>
        <button className="mt-2 h-[40px] rounded-lg border border-line-strong bg-panel px-3 text-[13px] text-fg disabled:opacity-50" disabled={busy} onClick={() => void (auth ? signIn() : syncNow())} data-testid="phone-sync-message-action">
          {auth ? (busy ? 'Logowanie…' : 'Zaloguj ponownie') : 'Spróbuj ponownie'}
        </button>
      </div>
      {!auth && <DismissButton onClick={() => dismissSyncMessage(sync.message!)} testId="phone-sync-message-dismiss" />}
    </div>
  )
}

const ICON = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const
const ICONS: Record<'today' | 'week' | 'add' | 'requests' | 'search' | 'more', ReactNode> = {
  add: (
    <svg {...ICON}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  ),
  today: (
    <svg {...ICON}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
    </svg>
  ),
  week: (
    <svg {...ICON}>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M9 5v15M15 5v15" />
    </svg>
  ),
  requests: (
    <svg {...ICON}>
      <path d="M9 7h11M9 12h11M9 17h11" />
      <path d="m3.5 7 1.2 1.2L6.8 6M3.5 12l1.2 1.2L6.8 11M3.5 17l1.2 1.2L6.8 16" />
    </svg>
  ),
  search: (
    <svg {...ICON}>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="m15 15 5 5" />
    </svg>
  ),
  more: (
    <svg {...ICON}>
      <circle cx="5.5" cy="12" r="1.2" />
      <circle cx="12" cy="12" r="1.2" />
      <circle cx="18.5" cy="12" r="1.2" />
    </svg>
  )
}

/** One of the six equal places of the menu (D951): the place shown is in the accent and in 600 (6a, D1030), the others muted – „+ Dodaj” included. */
function NavButton({ active, onClick, label, icon, testId, name }: { active: boolean; onClick: () => void; label: string; icon: ReactNode; testId: string; name?: string }) {
  return (
    <button type="button" className={cx('flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 self-stretch text-[10px] leading-none', active ? 'font-semibold text-accent' : 'text-muted')} onClick={onClick} aria-label={name} data-testid={testId} aria-current={active ? 'page' : undefined}>
      {icon}
      <span className="whitespace-nowrap">{label}</span>
    </button>
  )
}

export const PHONE_TOP_SHOW = 'Pokaż górę ekranu'
export const NAV_HIDE = 'Schowaj dolne menu'
/** D1007 (UX-TEL-14): the name of the bottom bar for a screen reader. */
export const NAV_LABEL = 'Menu główne'
export const NAV_SHOW = 'Pokaż dolne menu'

/** A chevron of 16 px (the icon of the top, the round button of the menu): `up` ⌃, else ⌄. */
function Chevron({ up }: { up: boolean }) {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={up ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'} />
    </svg>
  )
}

/**
 * The icon of the top of „Dziś” in the day's row (D898, T4900, T4901 – the window's `PhoneSlot`): ⌃ puts the top (the bar „Teraz” with the sync's
 * state) away, ⌄ brings it back – shown, not folded by a scroll (`showPhoneTop`); a top scrolled away (D830) is away for it too. Away, a dot says
 * the sync: pink – it failed or the sign-in expired, amber – changes wait, and its words are in the icon's name. 32×32, bare like the glyphs of the row (6a, D1030) – a transparent frame keeps the box of the hit area;
 * its hit area 44 wide and as tall as the row (39 px inside its border; the insets count from inside the button's 1 px frame: 30 + 2 × 7 by
 * 30 + 2 × 4.5) – nothing of it over the bar above or the day below (T4498). A drag of it toward its chevron does what its tap does. The same
 * button both ways: a key's toggle leaves the focus on it. The top away stays mounted (T4691, T4812).
 */
export function PhoneTopToggle() {
  const put = usePanelAway('top', true)
  // Scrolled away (D830): for the icon the top is away too – ⌄, and its tap brings it back at once.
  const scrolled = usePhoneChrome((s) => s.hidden)
  const away = put || scrolled
  const sync = usePhone((s) => s.sync)
  const expired = usePhone((s) => s.expired)
  const dot = away ? syncDot({ ...sync, expired }) : null
  const label = away ? (dot ? `${PHONE_TOP_SHOW} – ${SYNC_DOT_WORDS[dot]}` : PHONE_TOP_SHOW) : PHONE_TOP_HIDE
  const toggle = () => (away ? showPhoneTop() : setPanelHidden('top', true))
  // A drag of the icon toward its chevron does what its tap does (the handles' gesture of D883, kept).
  const drag = useSwipe(away ? 'down' : 'up', toggle, false)
  return (
    <button
      type="button"
      className="relative flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-lg border border-transparent bg-transparent p-0 text-fg [touch-action:none]"
      aria-label={label}
      aria-expanded={!away}
      aria-controls={panelId('top')}
      onClick={(e) => {
        if (e.detail === 0 || !drag.moved()) toggle()
      }}
      {...drag.handlers}
      data-dense=""
      data-no-axis=""
      data-panel-handle={away ? 'down' : 'up'}
      data-testid={away ? 'phone-top-show' : 'phone-top-hide'}
    >
      <span className="absolute -inset-x-[7px] -inset-y-[4.5px]" aria-hidden="true" />
      <Chevron up={!away} />
      {dot && <span className={cx('absolute top-[3px] right-[3px] h-[6px] w-[6px] rounded-full', dot === 'error' ? 'bg-rose' : 'bg-warn')} data-testid="phone-top-dot" data-dot={dot} />}
    </button>
  )
}

/** The phone's top: the safe area of the status bar; on „Więcej” and „Telefon” the sync line under it (away while the content scrolls down, D830) – the window's tab has it in the row of the bar (D898). */
export function PhoneTop() {
  const tab = usePhoneTab((s) => s.tab)
  const away = usePhoneChrome((s) => s.hidden)
  return (
    <div className="shrink-0 pt-[env(safe-area-inset-top)]">
      {tab !== 'main' && (
        <ScrollAway hidden={away} data-testid="phone-sync-away">
          <div className="flex items-center px-3">
            <SyncLine />
          </div>
        </ScrollAway>
      )}
    </div>
  )
}

/** The window's parts that say the sync (D898, T4900): stable – the window never renders again for a change of the sync. */
const SLOTS: PhoneSlots = { sync: BarSync, topToggle: PhoneTopToggle }

/**
 * The bar of the selection's place with the menu away (T4903): above the round button – the button (40 px) 8 px above the home indicator's area and 8 px
 * of room over it.
 */
export const NAV_AWAY_HEIGHT = 'calc(env(safe-area-inset-bottom) + 56px)'

/** The menu's height kept in `PHONE_NAV_VAR` (T4771): the bar of the selection stands above it, never over „Więcej” (D871); the menu away – above its round button. */
function useNavHeight(nav: RefObject<HTMLElement | null>, away: boolean): void {
  useLayoutEffect(() => {
    const root = document.documentElement
    const off = () => root.style.removeProperty(PHONE_NAV_VAR)
    if (away) {
      root.style.setProperty(PHONE_NAV_VAR, NAV_AWAY_HEIGHT)
      return off
    }
    const el = nav.current
    if (!el) return
    const set = () => root.style.setProperty(PHONE_NAV_VAR, `${el.offsetHeight}px`)
    set()
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(set)
    watch?.observe(el)
    return () => {
      watch?.disconnect()
      off()
    }
  }, [nav, away])
}

/**
 * The line on the menu's upper edge (D898, T4902): 28×4 in the strip of 8 px (the menu's border with 7 px); its hit area is the strip 120 px wide, and D1006
 * (UX-TEL-13) 20 pt high: the strip and 13 px over it, up into the content (`phone.css` – its pseudo-element) – never the menu's places below it (T4498). A tap, a drag of it down (any pointer) or a finger's swipe of the whole menu down puts
 * the menu away. A key's toggle gives the focus to the round button.
 */
function NavGrip({ onHide }: { onHide: () => void }) {
  const drag = useSwipe('down', onHide, false)
  const ref = useHandleFocus<HTMLButtonElement>('nav', true)
  return (
    <button
      ref={ref}
      type="button"
      className="relative flex h-full w-[120px] items-center justify-center p-0 [touch-action:none]"
      aria-label={NAV_HIDE}
      aria-expanded
      aria-controls={panelId('nav')}
      onClick={(e) => {
        if (e.detail === 0) {
          onHide()
          focusHandleOf('nav')
        } else if (!drag.moved()) onHide()
      }}
      {...drag.handlers}
      data-dense=""
      data-no-axis=""
      data-panel-handle="down"
      data-testid="phone-nav-hide"
    >
      <span className="h-[4px] w-[28px] rounded-full bg-line-strong" aria-hidden="true" />
    </button>
  )
}

/**
 * The menu away (D898, T4903): a round button of 40 px in the bottom right corner over the content, 8 px above the home indicator's area – its hit
 * area 44 pt, still above it (T4498). A tap or a drag of it up brings the menu back.
 */
function NavShow() {
  const show = () => setPanelHidden('nav', false)
  const drag = useSwipe('up', show, false)
  const ref = useHandleFocus<HTMLButtonElement>('nav', false)
  return (
    <button
      ref={ref}
      type="button"
      className="fixed right-3 bottom-[calc(env(safe-area-inset-bottom)_+_8px)] z-30 flex h-[40px] w-[40px] items-center justify-center rounded-full border border-line-strong bg-panel p-0 text-fg [touch-action:none]"
      aria-label={NAV_SHOW}
      aria-expanded={false}
      onClick={(e) => {
        if (e.detail === 0) {
          show()
          focusHandleOf('nav')
        } else if (!drag.moved()) show()
      }}
      {...drag.handlers}
      data-dense=""
      data-no-axis=""
      data-panel-handle="up"
      data-testid="phone-nav-show"
    >
      <span className="absolute -inset-[3px]" aria-hidden="true" />
      <Chevron up />
    </button>
  )
}

/**
 * The menu at the bottom (D813, D898): 56 px – the strip of the line (8 px with the border) over the row of the places (48 px: icons of 20 px, labels of
 * 10 px, six equal places – „+ Dodaj” is one of them, D951). On „Dziś” (D883) the line puts it away, so does a finger's swipe of the menu down – until
 * the round button in the corner brings it back. Elsewhere the strip stays empty (the same height on every screen).
 */
export function BottomNav() {
  const tab = usePhoneTab((s) => s.tab)
  const page = useUi((s) => s.page)
  const onWindow = tab === 'main'
  const onToday = onWindow && page === 'today'
  const searching = useSearch((s) => s.open)
  // UX-TEL-8: the search keeps the menu in front – it is the way out of it (the round button of a menu put away is no way for the search).
  const navAway = usePanelAway('nav', onToday) && !searching
  const nav = useRef<HTMLDivElement>(null)
  useNavHeight(nav, navAway)
  const hide = () => setPanelHidden('nav', true)
  const swipe = useSwipe('down', hide, true)
  if (navAway)
    return (
      // The content ends above the home indicator; the round button floats over it.
      <div ref={nav} className="shrink-0 pb-[env(safe-area-inset-bottom)]" data-testid="phone-nav-away">
        <NavShow />
      </div>
    )
  return (
    <div
      ref={nav}
      {...(onToday && !searching ? swipe.handlers : {})}
      className={cx('shrink-0 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)]', onToday && '[touch-action:pan-x]')}
      id={onToday ? panelId('nav') : undefined}
      data-testid="phone-nav-panel"
    >
      <div className="flex h-[7px] justify-center" data-testid="phone-nav-grip">
        {onToday && !searching && <NavGrip onHide={hide} />}
      </div>
      <nav className="flex h-[48px] items-stretch" aria-label={NAV_LABEL} data-testid="phone-nav">
        {/* D951: six equal places; „+” is one of them (an icon and „Dodaj”, muted as the others – only the place shown is in the accent, D1030). With the search open the place of the search is the shown one (UX-TEL-8) and a touch of another closes it. */}
        <NavButton active={!searching && onWindow && page === 'today'} onClick={() => leaveSearch(() => goPage('today'), onWindow && page === 'today')} label={PAGE_LABEL.today} icon={ICONS.today} testId="phone-nav-today" />
        <NavButton active={!searching && onWindow && page === 'week'} onClick={() => leaveSearch(() => goPage('week'), onWindow && page === 'week')} label={PAGE_LABEL.week} icon={ICONS.week} testId="phone-nav-week" />
        <NavButton active={false} onClick={openQuickFromNav} label="Dodaj" name="Dodaj – „Do Skrzynki”" icon={ICONS.add} testId="phone-nav-quick" />
        <NavButton active={!searching && onWindow && page === 'requests'} onClick={() => leaveSearch(() => goPage('requests'), onWindow && page === 'requests')} label={PAGE_LABEL.requests} icon={ICONS.requests} testId="phone-nav-requests" />
        <NavButton active={searching} onClick={showSearch} label={SEARCH_LABEL} icon={ICONS.search} testId="phone-nav-search" />
        <NavButton active={!searching && (!onWindow || !NAV_PAGES.includes(page))} onClick={() => leaveSearch(() => setPhoneTab('more'))} label="Więcej" icon={ICONS.more} testId="phone-nav-more" />
      </nav>
    </div>
  )
}

/** A row of the list: the whole button on the width, so its area is the row (D901) – 44 px (the 56 px the class said was always beaten by the 44 px of `phone.css`: the same on both densities). */
function MoreItem({ onClick, label, testId }: { onClick: () => void; label: string; testId: string }) {
  return (
    <button className="flex min-h-[44px] w-full items-center border-b border-line px-4 text-left text-[15px] text-fg active:bg-hover" onClick={onClick} data-testid={testId}>
      {label}
    </button>
  )
}

/** D1002 (UX-TEL-17): the word of „Więcej” that opens the glossary „Jak to działa” – the same as F1 on the computer. */
export const MORE_CONCEPTS_LABEL = 'Jak to działa'

/** D1002: „Jak to działa” from „Więcej” – the window comes back first (its `HelpHost` is on the window, hidden under „Więcej”), then the glossary opens. */
export function openConceptsFromMore(): void {
  setPhoneTab('main')
  openConcepts()
}

/** „Więcej”: the screens that are not in the menu and the phone's settings (the search has its own place, D823).
 * D990: the title stays at the top, the list is pushed to the bottom, just above the bar (the thumb's reach: `mt-auto` in a column – with a list longer than
 * the screen (a larger text) the margin is 0 and the page scrolls from the top as any, nothing is cut). */
export function MoreScreen() {
  // D1130: without the screens put away in „Czego nie używasz?”.
  const on = useFeatures()
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" data-testid="phone-more">
      <h2 className="shrink-0 px-4 pt-1.5 pb-1 text-[12.5px] font-medium text-muted" data-testid="more-title">
        Więcej
      </h2>
      <div className="mt-auto shrink-0" data-testid="more-list">
        {MORE_PAGES.filter((p) => pageShown(p, on)).map((p) => (
          <MoreItem key={p} onClick={() => goPage(p)} label={PAGE_LABEL[p]} testId={`phone-more-${p}`} />
        ))}
        <MoreItem onClick={openConceptsFromMore} label={MORE_CONCEPTS_LABEL} testId="phone-more-concepts" />
        <MoreItem onClick={() => setPhoneTab('phone')} label="Telefon i synchronizacja" testId="phone-more-phone" />
      </div>
    </div>
  )
}

/** The quick entry (D813): the computers' „Do Skrzynki” field as a sheet from the bottom (one name, D961); a saved title closes it, „×” and the backdrop too – the text typed stays (D847). */
export function QuickSheet() {
  const open = usePhoneTab((s) => s.quick)
  const text = usePhoneTab((s) => s.quickText)
  useEscapeLayer(open, closeQuick)
  if (!open) return null
  return <QuickSheetBody text={text} />
}

function QuickSheetBody({ text }: { text: string }) {
  const asRequest = usePhoneTab((s) => s.quickAsRequest)
  const important = usePhoneTab((s) => s.quickImportant)
  // D1007 (UX-TEL-14): a named modal dialog for a screen reader – the focus comes in, circles in it and goes back to the „Dodaj” of the menu.
  const box = useRef<HTMLDivElement>(null)
  useDialogFocus(box)
  const titleId = useId()
  return (
    <div className="fixed inset-x-0 top-0 bottom-[var(--kb-inset,0px)] z-40 flex flex-col justify-end" data-testid="phone-quick-sheet">
      <div className="absolute inset-0 scrim" onClick={closeQuick} data-testid="phone-quick-backdrop" />
      {/* D1125: never taller than the screen over the keyboard – the rows scroll, the saves stay at the bottom. */}
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} {...{ [BARE_DIALOG]: '' }} className="relative flex max-h-[calc(100%-env(safe-area-inset-top))] flex-col animate-slide-up rounded-t-lg border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] outline-none">
        <div className="flex shrink-0 items-center justify-between pl-4">
          <h2 id={titleId} className="text-[14px] font-medium">{QUICK_SHEET_TITLE}</h2>
          <button className="flex h-[44px] w-[52px] items-center justify-center text-[22px] leading-none text-muted" aria-label="Zamknij" onClick={closeQuick} data-testid="phone-quick-close">
            ×
          </button>
        </div>
        {/* One height for an empty field and a title's rows – the first letter never moves the field. The height is the content's, not the scroll's: over a high keyboard the scroll gets
            lower and the saves still stand above it. The space at the bottom is the field's (`QuickApp`). */}
        <div className="flex min-h-0 flex-col overflow-y-auto px-3 pt-1 [&>*]:min-h-[216px] [&>*]:shrink-0 [&>*]:grow">
          {/* The sheet stands outside the window's `CompactContext`: the phone's quick entry (D847) is its own. */}
          <CompactContext.Provider value>
            <QuickApp
              text={text}
              onText={(quickText) => usePhoneTab.setState({ quickText })}
              asRequest={asRequest}
              onAsRequest={(quickAsRequest) => usePhoneTab.setState({ quickAsRequest })}
              important={important}
              onImportant={(quickImportant) => usePhoneTab.setState({ quickImportant })}
              onDone={closeQuick}
              onNewBlock={newBlockFromQuick}
              onSaved={(title, request, placement) => {
                closeQuick()
                // D975: „Dodano do Skrzynki: X · Cofnij” („Dodano prośbę: …”, D1122; „Dodano na oś: …”, D1125) – one „Cofnij” standing at a time (D976).
                quickAddedToast(title, takeQuickBatch(), request, placement)
              }}
            />
          </CompactContext.Provider>
        </div>
      </div>
    </div>
  )
}

/** The shell's own global parts in their boundaries (dryf FI #6; FI T707 – as the window's `WINDOW_GUARDS`). */
const PHONE_GUARDS = {
  banners: WINDOW_GUARDS.banners,
  quick: { closed: `Arkusz „${QUICK_SHEET_TITLE}” zamknięty`, onClose: () => closeQuick() },
  left: { closed: 'Komunikat o kopiach z OneDrive ukryty' },
  toasts: WINDOW_GUARDS.toasts
} satisfies Record<string, WindowGuard>

export function Shell() {
  const tab = usePhoneTab((s) => s.tab)
  // D954, D962: the keyboard's height as `--kb-inset` – the sheets rest on it; the plugin's events, else the visual viewport (an old shell).
  const [keyboard] = useState(nativeKeyboard)
  useKeyboardInset(keyboard)
  // D830: the content's scroll takes the sync line and the bar „Teraz” away and back; the quick entry's sheet holds them.
  const content = useRef<HTMLDivElement>(null)
  useScrollAway(content, tab, () => usePhoneTab.getState().quick)
  useEffect(() => {
    boot()
    // A notification's tap, a screen asked for: the window in front (an open quick entry stays with its text).
    const off = phoneHost().navigateOut.on(() => usePhoneTab.setState({ tab: 'main' }))
    // A screen changed from inside (the search's pick, „← Tydzień”, a day opened): the window in front.
    const unsub = useUi.subscribe((s, prev) => {
      if (s.page !== prev.page || s.day !== prev.day) usePhoneTab.setState({ tab: 'main' })
    })
    return () => {
      off()
      unsub()
    }
  }, [])
  return (
    <div className="flex h-full flex-col bg-bg" data-testid="phone-shell">
      <PhoneTop />
      {/* T4733: the copy in memory alone – no „×”, it lasts as long as the app runs. */}
      <WindowBoundary {...PHONE_GUARDS.banners} resetKey={tab}>
        <MemoryOnlyBanner className="shrink-0 border-b border-line px-3 py-2 text-[12.5px] leading-snug text-rose" />
        <StorageBanner />
        <VersionBanner />
        <NotesBanner />
        <MessageBanner />
        <SyncMessageBanner />
      </WindowBoundary>
      {/* The content (D830: its scrolls – not a banner's – take the top away). */}
      <div ref={content} className="flex min-h-0 flex-1 flex-col" data-testid="phone-content">
        {/* The window stays mounted: its state (the day shown, an open panel) is kept under „Więcej” and the phone's settings – not on view
            there (`OnView`, T4825): its bar says no question as seen (D231), its Esc layers let the key through (T4810, T4811). */}
        <div className={cx('min-h-0 flex-1', tab !== 'main' && 'hidden')} data-phone-window="">
          <OnView when={tab === 'main'}>
            <CompactContext.Provider value>
              <PhoneSlotsContext.Provider value={SLOTS}>
                <App />
              </PhoneSlotsContext.Provider>
            </CompactContext.Provider>
          </OnView>
        </div>
        {/* Dryf FI #3: a screen of the shell that fails to draw says so – the menu at the bottom still leads elsewhere. */}
        {tab !== 'main' && (
          <ErrorBoundary resetKey={tab} onHome={() => goPage('today')}>
            {tab === 'more' && <MoreScreen />}
            {tab === 'phone' && <PhoneSettings />}
          </ErrorBoundary>
        )}
      </div>
      <BottomNav />
      <WindowBoundary {...PHONE_GUARDS.quick}>
        <QuickSheet />
      </WindowBoundary>
      {/* Outside the hidden window: the messages are seen under „Więcej” and the phone's settings too (the quick entry's „Dodano do Skrzynki”). */}
      <WindowBoundary {...PHONE_GUARDS.left}>
        <LeftNotice />
      </WindowBoundary>
      <WindowBoundary {...PHONE_GUARDS.toasts}>
        <Toasts />
      </WindowBoundary>
    </div>
  )
}
