// adapted from FI src/renderer/app/App.tsx @ de81f2b
/**
 * The main window (D287): the side menu with the screens' names; at the top the name „Regulated Day” and the bar; the
 * game's celebration over everything (D322). Ctrl+1…9 switch the screens by the
 * physical keys of the digits (any keyboard layout), Ctrl+, opens the settings, Ctrl+S commits the active field, Ctrl+N
 * creates a record in the current view (when it has records), Ctrl+K opens the search (D387), F1 the list of shortcuts (UX15).
 */
import { useContext, useEffect } from 'react'
import type { WidgetView } from '@shared/widget'
import { navigate, openRitual, PAGES, useUi, type Page } from '../store/ui'
import { useWidget } from '../store/widget'
import { setBarOpen, usePhoneChrome } from '../store/phoneChrome'
import { ScrollAway } from '../components/ScrollAway'
import { commitActiveField } from '../lib/commit'
import { modalOpen } from '../lib/escape'
import { useDeleteKey } from '../lib/deleteKey'
import { useUndoKey } from '../lib/undoKey'
import { DeleteDialog } from '../components/DeleteDialog'
import { Bar } from '../widget/Bar'
import { OnScaleHost } from '../features/costWizard/OnScaleDialog'
import { Palette } from '../features/search/Palette'
import { SeriesScopeDialog } from '../features/series/scopeAsk'
import { openSearch } from '../features/search/searchStore'
import { HelpHost } from '../features/help/HelpDialog'
import { toggleShortcuts } from '../store/help'
import { DIGIT_PAGES } from './pages'
import { SideMenu } from './SideMenu'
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
import { Banners } from './Banners'
import { PhoneKeptNotice, ProblemsBanner, QuestionsBanner } from './Questions'
import { CompactContext } from '../components/compact'

/** Screens that need the data folder (without it they point to the wizard). */
const NEEDS_DATA = new Set<Page>(['today', 'calendar', 'week', 'requests', 'templates', 'routines', 'room', 'stats', 'history'])

export function useHotkeys(): void {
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
      // A dialog open: no other screen under it (A6-21); Ctrl+S still commits its field.
      if ((digit || e.code === 'Comma' || e.code === 'KeyK') && modalOpen()) return
      if (digit && !e.shiftKey) {
        const page = DIGIT_PAGES[Number(digit) - 1]
        if (page) {
          e.preventDefault()
          navigate(page)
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
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

/**
 * The phone's top of the window (TEL4, D813): no name – the bar takes the whole width; folded to one line at every start (D827 – the
 * unfolded state is `usePhoneChrome`'s, memory only), and away while the content scrolls down (D830, `ScrollAway`).
 */
function PhoneHead({ view }: { view: WidgetView | null }) {
  const open = usePhoneChrome((s) => s.barOpen)
  const hidden = usePhoneChrome((s) => s.hidden)
  return (
    <ScrollAway hidden={hidden && !open} data-testid="phone-header-away">
      <header className="flex shrink-0 items-center border-b border-line bg-bg px-2 py-1.5" data-testid="phone-header">
        <div className="min-w-0 flex-1">{view && <Bar view={view} mode="main" grows="down" fold={{ open, toggle: setBarOpen }} />}</div>
      </header>
    </ScrollAway>
  )
}

/** The top of the window: the name „Regulated Day” and the bar – the same bar as in the icon's panel and on the desktop bar (the engine's view, a neutral line without a folder). */
export function WindowHead({ compact, view }: { compact: boolean; view: WidgetView | null }) {
  if (compact) return <PhoneHead view={view} />
  return (
    <header className="flex shrink-0 items-center gap-3 border-b border-line bg-bg px-3 py-2">
      <span className="shrink-0 text-[15px] font-medium tracking-wide text-fg" data-testid="app-name">
        Regulated Day
      </span>
      <div className="min-w-0 flex-1">{view && <Bar view={view} mode="main" grows="down" />}</div>
    </header>
  )
}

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
  const page = useUi((s) => s.page)
  const view = useWidget((s) => s.view)
  const status = useData((s) => s.view?.status ?? null)
  const wizardOpen = useWizard((s) => s.open)
  const wizardAsked = useWizard((s) => s.asked)
  // The phone (TEL3): one column without the side menu – its own menu is at the bottom of its shell.
  const compact = useContext(CompactContext)
  useHotkeys()
  useDeleteKey()
  useUndoKey()
  useGameFeed()
  useEffect(() => window.rd.onNavigate((p) => (p === 'ritual' ? openRitual() : (PAGES as string[]).includes(p) && navigate(p as Page))), [])
  // No folder on this computer: the wizard (until „Później”). A folder that did not open (OneDrive not ready at the
  // start) is tried again by itself – the wizard only when you ask for it.
  const wizard = wizardShown(wizardOpen, wizardAsked, status)
  return (
    // Below 1024×700 (a small work area, the scale 150 %) the whole window scrolls vertically.
    <div className={compact ? 'flex h-full min-h-0 flex-col overflow-y-auto' : 'flex h-full min-h-[460px] flex-col overflow-y-auto'} data-testid="main-window" data-compact={compact ? 'true' : undefined}>
      <WindowHead compact={compact} view={view} />
      <Banners />
      <QuestionsBanner />
      <ProblemsBanner />
      <PhoneKeptNotice />
      {wizard ? (
        <Wizard />
      ) : (
        <div className="flex min-h-0 flex-1">
          {!compact && <SideMenu page={page} />}
          <main className="flex min-w-0 flex-1 flex-col overflow-y-auto" key={page} data-testid={`page-${page}`}>
            <PageView page={page} />
          </main>
        </div>
      )}
      <Palette />
      <HelpHost />
      <SeriesScopeDialog />
      <OnScaleHost />
      <DeleteDialog />
      {/* The phone's shell shows them itself (outside this window, which is hidden under „Więcej”). */}
      {!compact && <Toasts />}
      <Celebration />
    </div>
  )
}
