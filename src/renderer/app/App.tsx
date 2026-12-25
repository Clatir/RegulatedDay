// adapted from FI src/renderer/app/App.tsx @ de81f2b
/**
 * The main window (D287): the side menu with the screens' names; at the top the name „Regulated Day” and the bar; the
 * game's celebration over everything (D322). Ctrl+1…9 switch the screens by the
 * physical keys of the digits (any keyboard layout), Ctrl+, opens the settings, Ctrl+S commits the active field, Ctrl+N
 * creates a record in the current view (when it has records), Ctrl+K opens the search (D387), F1 the list of shortcuts (UX15). On „Dziś”
 * the top of the window and the side menu can be put away (D883 – `DayPanels.tsx`; Ctrl+\ – all the panels at once).
 */
import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { WidgetView } from '@shared/widget'
import { navigate, openCheckin, openRitual, openRitualCases, PAGES, useUi, type Page } from '../store/ui'
import { RITUAL_CASES_PAGE } from '@shared/engine/cases'
import { CHECKIN_PAGE } from '@shared/engine/checkin'
import { useWidget } from '../store/widget'
import { tellMorningHeld } from '../store/morningHeld'
import { closeNow, openNow, setChromeHidden, usePhoneChrome } from '../store/phoneChrome'
import { panelId, setPanelHidden, usePanelAway } from '../store/dayPanels'
import { ScrollAway } from '../components/ScrollAway'
import { OnView } from '../lib/onView'
import { useSwipe } from '../components/PanelHandle'
import { PhoneSlot } from '../components/phoneSlots'
import { commitActiveField } from '../lib/commit'
import { modalOpen } from '../lib/escape'
import { isEditable, useDeleteKey } from '../lib/deleteKey'
import { useUndoKey } from '../lib/undoKey'
import { DeleteDialog } from '../components/DeleteDialog'
import { Bar, useReceivedAt } from '../widget/Bar'
import { PhoneNow, TapShield } from './PhoneNow'
import { PhoneParallel } from './PhoneParallel'
import { OnScaleHost } from '../features/costWizard/OnScaleDialog'
import { Palette } from '../features/search/Palette'
import { SeriesScopeDialog } from '../features/series/scopeAsk'
import { openSearch } from '../features/search/searchStore'
import { HelpHost } from '../features/help/HelpDialog'
import { toggleShortcuts } from '../store/help'
import { DIGIT_PAGES } from './pages'
import { SideMenu } from './SideMenu'
import { MenuAway, MenuFrame, toggleWindowPanels, TopAway, TopFrame } from './DayPanels'
import { Toasts } from '../components/Toasts'
import { EmptyState } from '../components/ui'
import { SettingsPage } from '../features/settings/SettingsPage'
import { TodayPage } from '../features/today/TodayPage'
import { CalendarPage } from '../features/calendar/CalendarPage'
import { CasesPage } from '../features/cases/CasesPage'
import { TemplatesPage } from '../features/templates/TemplatesPage'
import { RoutinesPage } from '../features/routines/RoutinesPage'
import { HistoryPage } from '../features/history/HistoryPage'
import { StatsPage } from '../features/stats/StatsPage'
import { WeekPage } from '../features/week/WeekPage'
import { Celebration } from '../features/game/Celebration'
import { RoomPage } from '../features/game/RoomPage'
import { useGameFeed } from '../store/game'
import { Wizard } from '../features/wizard/Wizard'
import { patchWizard, useWizard, wizardShown } from '../features/wizard/wizardStore'
import { useData } from '../store/data'
import { featuresNow, pageShown, useFeatures } from '../store/features'
import { Banners } from './Banners'
import { PhoneKeptNotice, ProblemsBanner, QuestionsBanner } from './Questions'
import { CompactContext } from '../components/compact'
import { ErrorBoundary } from './ErrorBoundary'
import { WindowBoundary } from './WindowBoundary'
import { WINDOW_GUARDS } from './windowGuards'

/** Screens that need the data folder (without it they point to the wizard). */
const NEEDS_DATA = new Set<Page>(['today', 'calendar', 'week', 'requests', 'templates', 'routines', 'room', 'stats', 'history'])

/**
 * `panels` – Ctrl+\ (D883 p. 6): the window's panels of „Dziś” away or back, all at once (the window says whether it is on „Dziś”; elsewhere
 * nothing). In a field to type in the key is the field's (T4690) – the panels stay.
 */
export function useHotkeys(panels?: () => void): void {
  const panelsNow = useRef(panels)
  panelsNow.current = panels
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // F1 (UX15, D565 P23): the list of shortcuts; again – closes it. A dialog of the page open or the wizard: nothing (as for Ctrl K).
      if (e.key === 'F1' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) {
        e.preventDefault()
        if (!e.repeat) toggleShortcuts()
        return
      }
      if (!e.ctrlKey || e.altKey || e.metaKey) return
      const digit = /^Digit([1-9])$/.exec(e.code)?.[1]
      // A dialog open: no other screen under it (A6-21); Ctrl+S still commits its field. Nor the panels behind it (Ctrl+\).
      if ((digit || e.code === 'Comma' || e.code === 'KeyK' || e.code === 'Backslash') && modalOpen()) return
      if (digit && !e.shiftKey) {
        const page = DIGIT_PAGES[Number(digit) - 1]
        if (page) {
          e.preventDefault()
          // A screen put away (D1130) keeps its digit: the others do not move, its own does nothing.
          if (pageShown(page, featuresNow())) navigate(page)
        }
      } else if (e.code === 'KeyS' && !e.shiftKey) {
        e.preventDefault()
        commitActiveField()
      } else if (e.code === 'KeyK' && !e.shiftKey) {
        // The search (D387): the field being edited commits first; a dialog open – nothing (the test above).
        e.preventDefault()
        openSearch()
      } else if (e.code === 'Comma') {
        e.preventDefault()
        navigate('settings')
      } else if (e.code === 'Backslash' && !e.shiftKey && panelsNow.current && !isEditable(e.target)) {
        e.preventDefault()
        if (!e.repeat) panelsNow.current()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

/** The phone's top of „Dziś” back (D883, D898): its icon's tap in the day's row (`Shell.tsx`) – the top shown again, not away by a scroll either. */
export function showPhoneTop(): void {
  setChromeHidden(false)
  setPanelHidden('top', false)
}

export const PHONE_TOP_HIDE = 'Schowaj górę ekranu'

/**
 * The phone's top of the window (TEL4, D813, D898): no name – one row of 40 px, the bar „Teraz” as one line (D827) and after it the sync's short state (the shell's
 * `PhoneSlot`, D898 – no line of the sync above), and away while the content scrolls down (D830, `ScrollAway`). A tap of the line opens the sheet „Teraz” from the bottom
 * (D1127, `PhoneNow` – `usePhoneChrome.now`, memory only); the line, its button and the row under it stay as they are. On
 * „Dziś” (D883) the top goes away by the icon ⌃ in the day's row (`TodayPage` – the shell's `topToggle`) or a swipe of it up, until
 * the icon ⌄ brings it back – no row of a handle under it nor under the notch (D898). Away it stays mounted, hidden and inert (T4691): the bar
 * keeps what it holds – not on view (`OnView`, T4810, T4811: no Esc of its own, no question seen); nor is the one scrolled away: its row asks a question
 * (D1126 – one row under the line, over the whole width).
 */
function PhoneHead({ view }: { view: WidgetView | null }) {
  const now = usePhoneChrome((s) => s.now)
  const hidden = usePhoneChrome((s) => s.hidden)
  const today = useUi((s) => s.page === 'today')
  const place = useUi((s) => `${s.page}|${s.day ?? ''}`)
  const away = usePanelAway('top', today)
  const swipe = useSwipe('up', () => setPanelHidden('top', true), true)
  const receivedAt = useReceivedAt(view)
  // D1024: the sheet of the group opened by „+K w tle” of the line (`PhoneParallel`) – one sheet at a time: closed for good when „Teraz” opens (or its view is gone), it never comes back by itself.
  const [group, setGroup] = useState(false)
  const closeGroup = useCallback(() => setGroup(false), [])
  const open = useCallback((steps?: string) => openNow(steps ?? null), [])
  const isOpen = now != null
  const noView = view == null
  useEffect(() => {
    if (isOpen || noView) setGroup(false)
    if (noView) closeNow()
  }, [isOpen, noView])
  // Another screen or day shown under „Teraz” – the sheet goes with the one it was opened over.
  useEffect(() => closeNow, [place])
  return (
    <>
      <div className="shrink-0" hidden={away} inert={away} data-testid="phone-head-kept">
        <OnView when={!away && !hidden}>
          <ScrollAway hidden={hidden} data-testid="phone-header-away">
            <div {...(today ? swipe.handlers : {})} className={today ? '[touch-action:pan-x]' : undefined} id={today ? panelId('top') : undefined} data-testid={today ? 'phone-top-panel' : undefined}>
              {/* The bar's line and the row under it (D1126) are items of this row: the row under takes the whole width, the sync's state stands beside the line. */}
              <header className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-line bg-bg px-2 py-1" data-testid="phone-header">
                {view && <Bar view={view} mode="main" grows="down" fold={{ opened: isOpen, open, parallel: () => setGroup(true) }} />}
                <PhoneSlot name="sync" />
              </header>
            </div>
          </ScrollAway>
        </OnView>
      </div>
      {/* Outside the swipe's div and `OnView`: the sheets' events bubble through the React tree – a drag of a grip would swipe the top away. */}
      {group && !isOpen && view && <PhoneParallel view={view} onClose={closeGroup} />}
      <WindowBoundary {...WINDOW_GUARDS.now}>{now && view && <PhoneNow view={view} receivedAt={receivedAt} steps={now.steps} onClose={closeNow} />}</WindowBoundary>
      <TapShield on={isOpen} />
    </>
  )
}

/** The top of the window: the name „Regulated Day” and the bar – the same bar as in the icon's panel and on the desktop bar (the engine's view, a neutral line without a folder). */
export function WindowHead({ compact, view }: { compact: boolean; view: WidgetView | null }) {
  if (compact) return <PhoneHead view={view} />
  return (
    <header className="flex shrink-0 items-center gap-3 border-b border-line bg-panel px-3 py-2">
      <span className="shrink-0 text-[13px] font-medium text-fg" data-testid="app-name">
        Regulated Day
      </span>
      <div className="min-w-0 flex-1">{view && <Bar view={view} mode="main" grows="down" />}</div>
    </header>
  )
}

/** The computer's folder of logs – from the screen of a view that failed (`ErrorBoundary`). */
const openLogs = (): void => void window.rd.openLogs().catch(() => undefined)

function PageView({ page }: { page: Page }) {
  const status = useData((s) => s.view?.status ?? null)
  const error = useData((s) => s.view?.error ?? null)
  if (page === 'settings') return <SettingsPage />
  if (NEEDS_DATA.has(page) && status !== 'open') {
    if (status === 'opening' || status == null) return <EmptyState why="Otwieram folder danych…" data-testid="data-opening" />
    if (status === 'failed')
      return <EmptyState why={`Folder danych nie otworzył się: ${error ?? 'nieznany błąd'}. Aplikacja próbuje ponownie co 30 s; możesz też wybrać inny folder.`} action={{ label: 'Otwórz kreator', run: () => patchWizard({ open: true, asked: true }) }} data-testid="data-failed" />
    return <EmptyState why="Ten komputer nie ma jeszcze folderu danych – kreator ustawi go w kilka minut." action={{ label: 'Otwórz kreator', run: () => patchWizard({ open: true, asked: true }) }} data-testid="no-data" />
  }
  if (page === 'today') return <TodayPage />
  if (page === 'calendar') return <CalendarPage />
  if (page === 'requests') return <CasesPage />
  if (page === 'templates') return <TemplatesPage />
  if (page === 'routines') return <RoutinesPage />
  if (page === 'room') return <RoomPage />
  if (page === 'stats') return <StatsPage />
  if (page === 'week') return <WeekPage />
  return <HistoryPage />
}

export function App() {
  const asked = useUi((s) => s.page)
  // D1130: a screen put away while it is open (here, on another device, by Ctrl K) or asked for before the folder was read – „Dziś” instead.
  const page: Page = pageShown(asked, useFeatures()) ? asked : 'today'
  useEffect(() => {
    if (page !== asked) navigate(page)
  }, [page, asked])
  const view = useWidget((s) => s.view)
  const status = useData((s) => s.view?.status ?? null)
  const wizardOpen = useWizard((s) => s.open)
  const wizardAsked = useWizard((s) => s.asked)
  // The phone (TEL3): one column without the side menu – its own menu is at the bottom of its shell.
  const compact = useContext(CompactContext)
  // No folder on this computer: the wizard (until „Później”). A folder that did not open (OneDrive not ready at the
  // start) is tried again by itself – the wizard only when you ask for it.
  const wizard = wizardShown(wizardOpen, wizardAsked, status)
  // D883: the computer's panels of „Dziś” (the phone's top is its `PhoneHead`'s, its other panels its shell's).
  const onToday = page === 'today' && !wizard && !compact
  const topAway = usePanelAway('top', onToday)
  const menuAway = usePanelAway('menu', onToday)
  useHotkeys(onToday ? toggleWindowPanels : undefined)
  useDeleteKey()
  useUndoKey()
  useGameFeed()
  // D1109: the answers chosen on the card „Plan poranny”, not written yet – the bar's „Zatwierdź” waits for them.
  useEffect(tellMorningHeld, [])
  // D1069: the bar's „pytania ▸” – „Dziś” with the check-in's questions (`CHECKIN_PAGE`); D1096: „Pokaż ▸” of the sprawy left – the ritual on them.
  // D1127: what the app shows you (a tapped notification) never stands under the phone's sheet „Teraz” – also when the window is on that screen already.
  useEffect(() => window.rd.onNavigate((p) => (closeNow(), p === 'ritual' ? openRitual() : p === RITUAL_CASES_PAGE ? openRitualCases() : p === CHECKIN_PAGE ? openCheckin() : (PAGES as string[]).includes(p) && navigate(p as Page))), [])
  return (
    // Below 1024×700 (a small work area, the scale 150 %) the whole window scrolls vertically.
    <div className={compact ? 'flex h-full min-h-0 flex-col overflow-y-auto' : 'flex h-full min-h-[460px] flex-col overflow-y-auto'} data-testid="main-window" data-compact={compact ? 'true' : undefined}>
      {/* Dryf FI #6 (FI T707): each global part in its own boundary – its rendering error closes it, never blanks the window. */}
      {compact ? (
        <WindowBoundary {...WINDOW_GUARDS.head} resetKey={page}>
          <WindowHead compact={compact} view={view} />
        </WindowBoundary>
      ) : (
        <>
          {topAway && <TopAway />}
          {/* Away the top stays mounted, hidden (T4691) – the bar „Teraz” keeps its text, its open cost, what is unfolded. */}
          <TopFrame handle={onToday} away={topAway}>
            <WindowBoundary {...WINDOW_GUARDS.head} resetKey={page}>
              <WindowHead compact={compact} view={view} />
            </WindowBoundary>
          </TopFrame>
        </>
      )}
      <WindowBoundary {...WINDOW_GUARDS.banners} resetKey={page}>
        <Banners />
        <QuestionsBanner />
        <ProblemsBanner />
        <PhoneKeptNotice />
      </WindowBoundary>
      {wizard ? (
        <ErrorBoundary onLogs={compact ? undefined : openLogs}>
          <Wizard />
        </ErrorBoundary>
      ) : (
        <div className="flex min-h-0 flex-1">
          {!compact &&
            (menuAway ? (
              <MenuAway />
            ) : (
              <MenuFrame handle={onToday}>
                <SideMenu page={page} />
              </MenuFrame>
            ))}
          <main className="flex min-w-0 flex-1 flex-col overflow-y-auto" key={page} data-testid={`page-${page}`}>
            {/* Dryf FI #3, #6: a screen that fails to draw says so – the rest of the window (menu, bar, dialogs) goes on. */}
            <ErrorBoundary onHome={() => navigate('today')} home={page === 'today'} onLogs={compact ? undefined : openLogs}>
              <PageView page={page} />
            </ErrorBoundary>
          </main>
        </div>
      )}
      <WindowBoundary {...WINDOW_GUARDS.palette}>
        <Palette />
      </WindowBoundary>
      <WindowBoundary {...WINDOW_GUARDS.help}>
        <HelpHost />
      </WindowBoundary>
      <WindowBoundary {...WINDOW_GUARDS.scope}>
        <SeriesScopeDialog />
      </WindowBoundary>
      <WindowBoundary {...WINDOW_GUARDS.onScale}>
        <OnScaleHost />
      </WindowBoundary>
      <WindowBoundary {...WINDOW_GUARDS.remove}>
        <DeleteDialog />
      </WindowBoundary>
      {/* The phone's shell shows them itself (outside this window, which is hidden under „Więcej”). */}
      {!compact && (
        <WindowBoundary {...WINDOW_GUARDS.toasts}>
          <Toasts />
        </WindowBoundary>
      )}
      <WindowBoundary {...WINDOW_GUARDS.celebration} resetKey={page}>
        <Celebration />
      </WindowBoundary>
    </div>
  )
}
