// adapted from FI src/renderer/app/windowGuards.ts @ 8ebcf98
/**
 * The window's global parts outside the screen's boundary and what closes each of them after a rendering error (dryf FI #6; FI
 * T707) – and what gives each up when it fails again at once (`onGiveUp`, none – its close): the computer's window (`App.tsx`) and
 * the phone's (`Shell.tsx`) draw each inside `WindowBoundary` with these. A part with no store of its own is hidden until the screen
 * changes.
 */
import { closeOnScale } from '../features/costWizard/onScaleStore'
import { closeSearch } from '../features/search/searchStore'
import { cancelScopeAsk } from '../features/series/scopeAsk'
import { cancelDeleteAsk } from '../lib/deleteKey'
import { closeHelp } from '../store/help'
import { closeNow } from '../store/phoneChrome'
import { closeToast, useUi } from '../store/ui'
import type { WindowGuard } from './WindowBoundary'

export const WINDOW_GUARDS = {
  head: { closed: 'Pasek „Teraz” u góry okna ukryty' },
  // The phone's sheet (D1127): the line it was opened from stays.
  now: { closed: 'Arkusz „Teraz” zamknięty', onClose: closeNow },
  banners: { closed: 'Paski komunikatów nad ekranem ukryte' },
  palette: { closed: 'Wyszukiwarka zamknięta', onClose: closeSearch },
  help: { closed: 'Pomoc zamknięta', onClose: closeHelp },
  // As „Anuluj”: the block of the series is not changed.
  scope: { closed: 'Pytanie o zakres serii zamknięte', after: 'Blok serii nie został zmieniony.', onClose: cancelScopeAsk },
  onScale: { closed: 'Okno „Na skali” zamknięte', onClose: closeOnScale },
  // As „Anuluj”: nothing removed.
  remove: { closed: 'Pytanie o usunięcie zamknięte', after: 'Nic nie zostało usunięte.', onClose: cancelDeleteAsk },
  celebration: { closed: 'Świętowanie ukryte' },
  toasts: {
    closed: 'Komunikaty w rogu zamknięte',
    onClose: () => {
      for (const t of useUi.getState().toasts) closeToast(t.id)
    }
  }
} satisfies Record<string, WindowGuard>
