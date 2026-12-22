// adapted from FI src/mobile/app/PhoneApp.tsx @ adfd8dd
/** The phone's app (TEL3): the connecting screens until the folder is on the phone, then the window. */
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-ext-400.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-ext-600.css'
import './phone.css'
import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { ErrorBoundary } from '@renderer/app/ErrorBoundary'
import { usePhone } from '../phone'
import { FirstSyncScreen, FolderScreen, SignInScreen, Splash, StartFailedScreen } from './Connect'
import { Shell } from './Shell'

let shown = false

function PhoneApp() {
  const phase = usePhone((s) => s.phase)
  useEffect(() => {
    if (shown) return
    shown = true
    // The simulator's check of the build (CI, T4134) waits for this line in the system log – the first screen is up.
    console.log('RD_PHONE_BOOT_OK')
  }, [])
  if (phase === 'starting') return <Splash text="Uruchamianie…" />
  if (phase === 'failed') return <StartFailedScreen />
  if (phase === 'signin') return <SignInScreen />
  if (phase === 'folder') return <FolderScreen />
  if (phase === 'first-sync') return <FirstSyncScreen />
  return <Shell />
}

export function mount(): void {
  // The screens of the computers' window lay themselves out for the phone by this (`phone:` classes, `phone.css`, TEL5, T4250).
  document.documentElement.dataset.phone = ''
  createRoot(document.getElementById('root') as HTMLElement).render(
    <StrictMode>
      {/* Dryf FI #3 (FI PhoneApp @ adfd8dd, T707): a rendering error no inner boundary took never leaves a white page (React 19 unmounts
          the root) – the words and „Spróbuj ponownie”; the window's screens have their own boundaries (`App`, `Shell`). */}
      <ErrorBoundary>
        <PhoneApp />
      </ErrorBoundary>
    </StrictMode>
  )
}
