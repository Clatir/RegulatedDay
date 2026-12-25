// adapted from FI src/mobile/platform.ts @ adfd8dd
/**
 * The phone's platform (TEL3): on the iPhone Capacitor's plugins (Preferences, LocalNotifications, App, Browser, the native
 * HTTP for the token) and the app's own (`native.ts` – the keychain, mailto:, the signature's expiry); in the browser of the
 * tests and of `npm run dev:mobile` their stand-ins (localStorage, a list of
 * notices, a fake sign-in, `fetch` to the fake OneDrive – `window.__RD_PHONE_TEST__`).
 */
import { App } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { Preferences } from '@capacitor/preferences'
import { isSigningKey, type PlannedNotice } from '@shared/notifyPlan'
import type { KeyValue, NoticePermission, Notifications, PhoneNotice } from './host/host'
import { AUTHORITY, REDIRECT_URI } from './sync/auth'
import { clientIdFrom, RD_AZURE_CLIENT_ID } from './sync/config'
import { rdNative } from './native'
import { GRAPH_BASE } from './sync/graph'
import { capacitorHttp, fetchHttp, type Http } from './sync/http'
import { webUpdateOver, type WebUpdateNative } from './webUpdate'

/** The tests' and the browser's settings (set before the app's script runs). */
export interface PhoneTestConfig {
  graphBase?: string
  authority?: string
  /** The redirect the fake sign-in answers with ('code-1' by default). */
  code?: string
  /** The Azure registration's id the build would have (D807) – without it the app says it has no registration. */
  clientId?: string
  version?: string
  /** The changelog's section of that version (D829) – instead of the build's own. */
  notes?: string
  /** The address the app was started with (D1128), handed to the first listener once – as iOS keeps it for Capacitor. */
  launchUrl?: string
}

declare global {
  interface Window {
    __RD_PHONE_TEST__?: PhoneTestConfig
    /** The notices shown or planned in the browser (tests read them). */
    __RD_NOTICES__?: { shown: PhoneNotice[]; planned: PlannedNotice[] }
  }
}

export interface Platform {
  native: boolean
  version: string
  kv: KeyValue
  /** The sign-in's token (P-37): the iOS keychain; none – the phone's values (`kv`; the browser and the tests). */
  secret?: KeyValue
  /** When the app's signature expires (AltStore's profile, D861; ms); null – not known (no profile, the browser). */
  signingExpiry?: () => Promise<number | null>
  notifications: Notifications & {
    permission(): Promise<boolean>
    /**
     * The folder's ones iOS showed already removed from the lock screen and the notification centre (signing out; FI T681) – the
     * signature's (D861, `signing:`) stays: it is the phone's, kept through signing out (T4738), and never planned again past its moment.
     */
    clearDelivered(): Promise<void>
  }
  openUrl(url: string): Promise<void>
  copyText(text: string): Promise<void>
  /** Graph and the downloads: `fetch` (Graph allows the browser's CORS; the files' links too). */
  graphHttp: Http
  /** The token endpoint: native on the phone (a web page's request for an app's code is refused by Microsoft). */
  tokenHttp: Http
  graphBase: string
  authority: string
  /** Microsoft's sign-in page shown; resolves with the redirect (`regulatedday://auth?…`). */
  signIn(url: string): Promise<string>
  /**
   * Every address iOS opens the app with (D1128 – „add to Skrzynka”, also the sign-in's redirect). One that started the app waits in
   * Capacitor's App plugin (`retainUntilConsumed`) till the first listener – listen at the start.
   */
  onLink?(cb: (url: string) => void): void
  onForeground(cb: (front: boolean) => void): void
  /** The network back (the WebView's `online`): a first copy broken off goes on by itself (D855). */
  onOnline?(cb: () => void): void
  /** The Azure registration built into the app (D807, T4066): its client id, or the placeholder (`clientIdReady` false). */
  clientId: string
  /** The phone's own update of its web app (D833, `webUpdate.ts`); none – the browser and the tests (no update). */
  web?: WebUpdateNative
}

/** A number for a notification from its key (iOS wants integers). */
export function noticeId(key: string): number {
  let h = 0
  for (let i = 0; i < key.length; i++) h = (Math.imul(31, h) + key.charCodeAt(i)) | 0
  return Math.abs(h) % 2_000_000_000
}

/** The build's registration (`VITE_RD_CLIENT_ID` ← the repository variable `RD_CLIENT_ID`, T4134), else the sync's own. */
const builtClientId = (): string => clientIdFrom(import.meta.env.VITE_RD_CLIENT_ID ?? RD_AZURE_CLIENT_ID)

/** iOS plays the system's sound for a name that is no file of the app; no name – no sound (Capacitor's LocalNotifications). */
const SYSTEM_SOUND = 'default'

const copyText = async (text: string): Promise<void> => {
  await navigator.clipboard.writeText(text)
}

/** Capacitor's Browser shows only web pages (another address – its English error, H-11). */
const webPage = (url: string): boolean => /^https?:/i.test(url)

/** An address iOS has no app for (no Mail installed). */
export const NO_APP_TEXT = 'iPhone nie ma aplikacji, która otworzy ten adres.'

/** An address the plugins refused (their own English words – an address iOS cannot read, a build without `RdNative`; T4665). */
export const OPEN_FAILED_TEXT = 'iPhone nie otworzył tego adresu.'

/** An address opened on the iPhone: a web page in the app's browser, another (mailto: – D860) in iOS's app for it (Mail). */
export async function openNative(url: string): Promise<void> {
  let opened: boolean
  try {
    if (webPage(url)) return void (await Browser.open({ url }))
    opened = (await rdNative().openExternal({ url })).opened
  } catch (e) {
    console.warn('adres nie otworzył się', e)
    throw new Error(OPEN_FAILED_TEXT)
  }
  if (!opened) throw new Error(NO_APP_TEXT)
}

const keychain: KeyValue = {
  get: async (key) => (await rdNative().secretGet({ key })).value ?? null,
  set: async (key, value) => void (await rdNative().secretSet({ key, value })),
  remove: async (key) => void (await rdNative().secretRemove({ key }))
}

const signingExpiry = async (): Promise<number | null> => {
  const at = (await rdNative().signing()).expiresAt
  return typeof at === 'number' && Number.isFinite(at) ? at : null
}

function nativePlatform(version: string): Platform {
  const kv: KeyValue = {
    get: async (key) => (await Preferences.get({ key })).value,
    set: async (key, value) => void (await Preferences.set({ key, value })),
    remove: async (key) => void (await Preferences.remove({ key }))
  }
  // The host listens from its start – before a tap can come over the bridge.
  let tap: ((n: { line: string | null; day: string | null }) => void) | null = null
  void LocalNotifications.addListener('localNotificationActionPerformed', (a) => {
    const extra = (a.notification.extra ?? {}) as { line?: string | null; day?: string | null }
    tap?.({ line: extra.line ?? null, day: extra.day ?? null })
  })
  /** iOS's own question – asked only by the settings' card „Włącz powiadomienia” (D842, D892); an answer given before stays. */
  const permission = async (): Promise<boolean> => {
    const cur = await LocalNotifications.checkPermissions()
    if (cur.display === 'granted') return true
    if (cur.display === 'denied') return false
    return (await LocalNotifications.requestPermissions()).display === 'granted'
  }
  /** Allowed now – known without asking (D892: showing and planning never ask iOS; not allowed – nothing, T4661). */
  const allowed = async (): Promise<boolean> => (await LocalNotifications.checkPermissions()).display === 'granted'
  const notifications: Platform['notifications'] = {
    show: async (n) => {
      if (!(await allowed())) return false
      // The same one planned for its moment: not shown twice.
      await LocalNotifications.cancel({ notifications: [{ id: noticeId(n.key) }] }).catch(() => undefined)
      await LocalNotifications.schedule({ notifications: [{ id: noticeId(`now:${n.key}`), title: n.title, body: n.body, ...(n.silent ? {} : { sound: SYSTEM_SOUND }), extra: { key: n.key, line: n.line, day: n.day } }] })
      return true
    },
    plan: async (list) => {
      // Every planned one is the app's: all replaced by the new list.
      const pending = (await LocalNotifications.getPending()).notifications.map((x) => ({ id: x.id }))
      if (pending.length) await LocalNotifications.cancel({ notifications: pending })
      if (!list.length || !(await allowed())) return
      await LocalNotifications.schedule({
        notifications: list.map((n) => ({ id: noticeId(n.key), title: n.title, body: n.body, schedule: { at: new Date(n.at), allowWhileIdle: true }, ...(n.silent ? {} : { sound: SYSTEM_SOUND }), extra: { key: n.key, line: n.line, day: n.day } }))
      })
    },
    onTap: (cb) => {
      tap = cb
    },
    // Allowed, refused in iOS's settings – or not asked yet (`prompt`, also `prompt-with-rationale`): only the settings' card asks
    // („Włącz powiadomienia” – `permission`, D892, T4661); a notice never does.
    permissionState: async (): Promise<NoticePermission> => {
      const display = (await LocalNotifications.checkPermissions()).display
      return display === 'granted' || display === 'denied' ? display : 'prompt'
    },
    // adapted from FI src/mobile/platform.ts @ 8ebcf98 (clearDelivered; RD: only the folder's – the signature's notice stays)
    clearDelivered: async () => {
      const { notifications: shown } = await LocalNotifications.getDeliveredNotifications()
      const folder = shown.filter((n) => !isSigningKey((n.extra as { key?: unknown } | undefined)?.key))
      if (folder.length) await LocalNotifications.removeDeliveredNotifications({ notifications: folder })
    },
    permission
  }
  return {
    native: true,
    version,
    kv,
    secret: keychain,
    signingExpiry,
    notifications,
    openUrl: openNative,
    copyText,
    graphHttp: fetchHttp,
    tokenHttp: capacitorHttp((opts) => CapacitorHttp.request(opts as unknown as Parameters<typeof CapacitorHttp.request>[0]) as Promise<{ status: number; headers: Record<string, string>; data: unknown }>),
    graphBase: GRAPH_BASE,
    authority: AUTHORITY,
    signIn: (url) =>
      new Promise<string>((resolve, reject) => {
        let done = false
        const handles: Array<Promise<{ remove: () => Promise<void> }>> = []
        const finish = (fn: () => void) => {
          if (done) return
          done = true
          for (const h of handles) void h.then((x) => x.remove())
          fn()
        }
        handles.push(
          App.addListener('appUrlOpen', ({ url: back }) => {
            if (!back.startsWith(REDIRECT_URI)) return
            void Browser.close().catch(() => undefined)
            finish(() => resolve(back))
          })
        )
        handles.push(Browser.addListener('browserFinished', () => setTimeout(() => finish(() => reject(new Error('Logowanie przerwane – zamknięto okno Microsoft.'))), 800)))
        void Browser.open({ url, presentationStyle: 'popover' }).catch((e: unknown) => finish(() => reject(e instanceof Error ? e : new Error(String(e)))))
      }),
    onLink: (cb) => {
      void App.addListener('appUrlOpen', ({ url }) => cb(url))
    },
    onForeground: (cb) => {
      void App.addListener('appStateChange', ({ isActive }) => cb(isActive))
    },
    onOnline: (cb) => window.addEventListener('online', () => cb()),
    clientId: builtClientId(),
    // The plugin's calls made at their first use (the tests' stand-ins of `@capacitor/core` need no `registerPlugin` before).
    web: webUpdateOver({
      webState: () => rdNative().webState(),
      webCheck: () => rdNative().webCheck(),
      webInstall: (o) => rdNative().webInstall(o),
      webBoot: (o) => rdNative().webBoot(o),
      webSetAuto: (o) => rdNative().webSetAuto(o)
    })
  }
}

function webPlatform(cfg: PhoneTestConfig, version: string): Platform {
  const notices = (window.__RD_NOTICES__ ??= { shown: [], planned: [] })
  const kv: KeyValue = {
    get: async (key) => localStorage.getItem(key),
    set: async (key, value) => localStorage.setItem(key, value),
    remove: async (key) => localStorage.removeItem(key)
  }
  let tap: ((n: { line: string | null; day: string | null }) => void) | null = null
  // The tests tap a notice by its line.
  window.addEventListener('rd:notice-tap', (e) => tap?.({ line: (e as CustomEvent<string>).detail ?? null, day: null }))
  return {
    native: false,
    version,
    kv,
    notifications: {
      show: async (n) => {
        notices.shown.push(n)
        notices.planned = notices.planned.filter((p) => p.key !== n.key)
        return true
      },
      plan: async (list) => {
        notices.planned = [...list]
      },
      onTap: (cb) => {
        tap = cb
      },
      permissionState: async () => 'granted',
      permission: async () => true,
      // The browser shows none of its own (`shown` is the tests' record of what was shown).
      clearDelivered: async () => undefined
    },
    openUrl: async (url) => void window.open(url, '_blank'),
    copyText: (text) => copyText(text).catch(() => undefined),
    graphHttp: fetchHttp,
    tokenHttp: fetchHttp,
    graphBase: cfg.graphBase ?? GRAPH_BASE,
    authority: cfg.authority ?? AUTHORITY,
    signIn: async (url) => {
      const state = new URL(url).searchParams.get('state') ?? ''
      return `${REDIRECT_URI}?code=${encodeURIComponent(cfg.code ?? 'code-1')}&state=${encodeURIComponent(state)}`
    },
    // The tests open a link by this event; `launchUrl` – the one the app was started with.
    onLink: (cb) => {
      window.addEventListener('rd:open-url', (e) => cb((e as CustomEvent<string>).detail))
      if (cfg.launchUrl) cb(cfg.launchUrl)
    },
    onForeground: (cb) => document.addEventListener('visibilitychange', () => cb(document.visibilityState === 'visible')),
    onOnline: (cb) => window.addEventListener('online', () => cb()),
    clientId: cfg.clientId ? clientIdFrom(cfg.clientId) : builtClientId()
  }
}

export function createPlatform(): Platform {
  const version = window.__RD_PHONE_TEST__?.version ?? __APP_VERSION__
  return Capacitor.isNativePlatform() ? nativePlatform(version) : webPlatform(window.__RD_PHONE_TEST__ ?? {}, version)
}
