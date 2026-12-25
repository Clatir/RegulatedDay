// adapted from FI src/renderer/app/App.tsx @ de81f2b
/**
 * The side menu of the main window: one list in the order of PAGES (the settings right under the history, D306) and, at the
 * bottom, „Szukaj” – the visible way into the search palette (D469), with its shortcut shown like the screens' ones – and „Skróty”, the list
 * of shortcuts (F1, UX15). A screen put away in „Czego nie używasz?” (D1130) is not here; the others keep their digits.
 */
import { navigate, PAGES, type Page } from '../store/ui'
import { openSearch } from '../features/search/searchStore'
import { pageShown, useFeatures } from '../store/features'
import { toggleShortcuts } from '../store/help'
import { cx } from '../components/ui'
import { PAGE_LABEL, pageKeys, SEARCH_KEYS, SEARCH_LABEL, SHORTCUTS_KEYS, SHORTCUTS_LABEL } from './pages'

// 6a (T5753): a row of 32 px with a radius of 8 px, the chosen one on the soft accent in the text colour, 600; the shortcut muted.
const ITEM = 'flex h-[32px] w-full shrink-0 items-center gap-2 rounded-lg px-2.5 text-left transition-colors duration-100'

function NavItem({ page, active, keys }: { page: Page; active: boolean; keys: string | null }) {
  return (
    <button
      onClick={() => navigate(page)}
      title={keys ? `${PAGE_LABEL[page]} (${keys})` : PAGE_LABEL[page]}
      data-testid={`nav-${page}`}
      aria-current={active ? 'page' : undefined}
      className={cx(ITEM, active ? 'bg-accent-soft font-medium text-fg' : 'text-fg hover:bg-line')}
    >
      <span className="min-w-0 flex-1 truncate">{PAGE_LABEL[page]}</span>
      {keys && <span className="num text-[11px] text-muted">{keys}</span>}
    </button>
  )
}

/** Not a screen (never „current”): opens the palette like Ctrl K – the same guards (a dialog or the wizard open: nothing). */
function SearchItem() {
  return (
    <button onClick={() => openSearch()} title={`${SEARCH_LABEL} (${SEARCH_KEYS})`} data-testid="nav-search" className={cx(ITEM, 'text-fg hover:bg-line')}>
      <span className="min-w-0 flex-1 truncate">{SEARCH_LABEL}</span>
      <span className="num text-[11px] text-muted">{SEARCH_KEYS}</span>
    </button>
  )
}

/** The list of shortcuts (UX15, D565 P23): not a screen either – opens the window like F1 (the same guards). */
function ShortcutsItem() {
  return (
    <button onClick={() => toggleShortcuts()} title={`${SHORTCUTS_LABEL} (${SHORTCUTS_KEYS})`} data-testid="nav-shortcuts" className={cx(ITEM, 'text-fg hover:bg-line')}>
      <span className="min-w-0 flex-1 truncate">{SHORTCUTS_LABEL}</span>
      <span className="num text-[11px] text-muted">{SHORTCUTS_KEYS}</span>
    </button>
  )
}

export function SideMenu({ page }: { page: Page }) {
  const on = useFeatures()
  return (
    <nav className="flex w-[176px] shrink-0 flex-col overflow-y-auto border-r border-line bg-side px-2 py-3" data-testid="side-menu">
      <div className="flex flex-col gap-0.5">
        {PAGES.filter((p) => pageShown(p, on)).map((p) => (
          <NavItem key={p} page={p} active={page === p} keys={pageKeys(p)} />
        ))}
      </div>
      <div className="mt-auto flex flex-col gap-0.5 pt-2">
        <SearchItem />
        <ShortcutsItem />
      </div>
    </nav>
  )
}
