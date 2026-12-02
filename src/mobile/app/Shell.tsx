// adapted from FI src/mobile/app/Shell.tsx @ adfd8dd
/**
 * The phone's window (TEL3): the computers' main window (`App`) in one narrow column (`CompactContext` – no side menu), a thin
 * line with the sync, the banner of versions (D810, D815 – a warning, saving goes on) and, at the bottom, „Dziś” and the
 * phone's own settings. The full menu of screens and their phone layouts follow (TEL4, TEL5).
 */
import { useEffect } from 'react'
import { create } from 'zustand'
import { App } from '@renderer/app/App'
import { CompactContext } from '@renderer/components/compact'
import { cx } from '@renderer/components/ui'
import { commitActiveField } from '@renderer/lib/commit'
import { installEscape } from '@renderer/lib/escape'
import { loadData } from '@renderer/store/data'
import { loadMachinePrefs } from '@renderer/store/machine'
import { loadUpdate } from '@renderer/store/update'
import { loadWidget } from '@renderer/store/widget'
import { navigate } from '@renderer/store/ui'
import { phoneHost } from '../hostRef'
import { usePhone } from '../phone'
import { PhoneSettings, syncText } from './PhoneSettings'

export type PhoneTab = 'today' | 'phone'
export const usePhoneTab = create<{ tab: PhoneTab }>(() => ({ tab: 'today' }))

/** Another tab: the field being typed in saves first (the screen goes without a blur). */
export function setPhoneTab(tab: PhoneTab): void {
  commitActiveField()
  usePhoneTab.setState({ tab })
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

function SyncLine() {
  const sync = usePhone((s) => s.sync)
  const tone = sync.state === 'error' || sync.state === 'auth' ? 'text-rose' : sync.state === 'offline' || sync.pending ? 'text-accent' : 'text-muted'
  return (
    <button className={cx('ml-auto h-[22px] shrink-0 px-1 text-[11px]', tone)} onClick={() => setPhoneTab('phone')} data-testid="phone-sync" data-state={sync.state} data-pending={sync.pending}>
      {syncText(sync)}
    </button>
  )
}

function VersionBanner() {
  const w = usePhone((s) => s.version)
  if (!w) return null
  return (
    <div className="shrink-0 border-b border-line bg-lamp-soft px-3 py-2 text-[12.5px] leading-snug text-fg" role="status" data-testid="phone-version-banner" data-kind={w.kind}>
      {w.text}
    </div>
  )
}

function NavButton({ active, onClick, label, testId }: { active: boolean; onClick: () => void; label: string; testId: string }) {
  return (
    <button className={cx('flex flex-1 items-center justify-center text-[13px]', active ? 'text-lamp' : 'text-muted')} onClick={onClick} data-testid={testId} aria-current={active ? 'page' : undefined}>
      {label}
    </button>
  )
}

export function Shell() {
  const tab = usePhoneTab((s) => s.tab)
  const message = usePhone((s) => s.message)
  useEffect(() => {
    boot()
    // A notification's tap, a screen asked for: „Dziś” in front.
    return phoneHost().navigateOut.on(() => setPhoneTab('today'))
  }, [])
  return (
    <div className="flex h-full flex-col bg-bg" data-testid="phone-shell">
      <div className="flex shrink-0 items-center px-3 pt-[env(safe-area-inset-top)]">
        <SyncLine />
      </div>
      <VersionBanner />
      {message && (
        <div className="shrink-0 border-b border-line px-3 py-2 text-[12.5px] text-rose" data-testid="phone-message">
          {message}
        </div>
      )}
      {/* The window stays mounted on the phone's settings: its state (the day shown, an open panel) is kept. */}
      <div className={cx('min-h-0 flex-1', tab !== 'today' && 'hidden')}>
        <CompactContext.Provider value>
          <App />
        </CompactContext.Provider>
      </div>
      {tab === 'phone' && <PhoneSettings />}
      <nav className="flex h-[52px] shrink-0 items-stretch border-t border-line bg-panel pb-[env(safe-area-inset-bottom)]" data-testid="phone-nav">
        <NavButton
          active={tab === 'today'}
          onClick={() => {
            setPhoneTab('today')
            navigate('today')
          }}
          label="Dziś"
          testId="phone-nav-today"
        />
        <NavButton active={tab === 'phone'} onClick={() => setPhoneTab('phone')} label="Telefon" testId="phone-nav-phone" />
      </nav>
    </div>
  )
}
