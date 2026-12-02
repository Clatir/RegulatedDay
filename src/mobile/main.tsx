/**
 * Temporary entry of the phone's web app (TEL7a): proves the build, Capacitor and the CI's boot check work. TEL3 replaces
 * it with the real start (the host of `window.rd`, the mirror, the account); it keeps the `RD_PHONE_BOOT_OK` console
 * line the simulator check of CI waits for.
 */
import { createRoot } from 'react-dom/client'

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <main style={{ padding: 'env(safe-area-inset-top) 16px', color: '#f2e9dd', background: '#211b23', minHeight: '100vh' }}>
      <h1 data-testid="phone-title">Regulated Day – telefon</h1>
      <p>Wersja {__APP_VERSION__}</p>
    </main>
  )
}
console.log('RD_PHONE_BOOT_OK')
