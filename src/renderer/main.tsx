// adapted from FI src/renderer/main.tsx @ de81f2b
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-ext-400.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-ext-600.css'
import './styles/index.css'
import { App } from './app/App'
import { ErrorBoundary } from './app/ErrorBoundary'
import { DesktopBarApp } from './widget/DesktopBarApp'
import { PanelApp } from './widget/PanelApp'
import { QuickApp } from './widget/QuickApp'
import { SoundApp } from './widget/SoundApp'
import { installEscape } from './lib/escape'
import { loadMachinePrefs } from './store/machine'
import { loadWidget } from './store/widget'
import { loadUpdate } from './store/update'
import { loadData } from './store/data'

const view = window.rd.view
document.documentElement.dataset.view = view
installEscape()
void loadMachinePrefs()
void loadWidget()
if (view === 'main') {
  void loadUpdate()
  void loadData()
}

const root = view === 'bar' ? <DesktopBarApp /> : view === 'panel' ? <PanelApp /> : view === 'sound' ? <SoundApp /> : view === 'quick' ? <QuickApp /> : <App />
// Dryf FI #3, #6 (FI T707): every window in a boundary – a rendering error no inner boundary took never leaves a white window (React 19
// unmounts the whole root); the desktop bar, the icon's panel and the small windows – one line with „Spróbuj ponownie” (D72).
const openLogs = (): void => void window.rd.openLogs().catch(() => undefined)
const guarded = view === 'main' ? <ErrorBoundary onLogs={openLogs}>{root}</ErrorBoundary> : <ErrorBoundary small>{root}</ErrorBoundary>
createRoot(document.getElementById('root') as HTMLElement).render(<StrictMode>{guarded}</StrictMode>)
