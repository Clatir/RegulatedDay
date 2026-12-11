// adapted from FI src/mobile/main.tsx @ adfd8dd
/**
 * The phone's start (TEL3): Node's globals the data folder needs first, then the host (`window.rd`) – the computers' renderer
 * reads it when its modules load –, then the screens (the start's own first – never an empty page while the mirror, the
 * account and the folder load or the first copy is made, T4184), then the mirror, the account and the folder (`phone.ts`).
 * The screens log `RD_PHONE_BOOT_OK` once first shown (the simulator check of CI waits for it, T4134).
 * The phone's own update of these screens (D833, T4504): mounted – the native watchdog of a downloaded version on trial stops; a phase
 * reached – the trial is kept and the check runs; a failed start – the native part goes back to the last good version (and then this
 * start's failure is not counted, D890).
 */
import './globals'
import { createPlatform } from './platform'
import { startKeyboard } from './keyboard'
import { PhoneHost } from './host/host'
import { setPhoneHost } from './hostRef'
import { loadBanners } from './banners'
import { loadDensity } from './density'
import { loadTextSize } from './textSize'
import { slowStart, startFailed, startPhone, usePhone } from './phone'
import { pageVersion, startWebUpdate, webBootFailed, webBootSlow } from './webUpdate'
import { toast } from '@renderer/store/ui'
import { startLook } from '@renderer/store/machine'

const platform = createPlatform()
// The system's bar over the keyboard stays (T5249) – before the first screen with a field.
startKeyboard()
const host = new PhoneHost({
  version: platform.version,
  kv: platform.kv,
  notifications: platform.notifications,
  openUrl: platform.openUrl,
  copyText: platform.copyText,
  showFile: async (file) => (await import('./app/filePreview')).showFilePreview(file),
  // D861: AltStore's signature – its expiry in Więcej → Telefon and a notice a day before.
  ...(platform.signingExpiry ? { signing: platform.signingExpiry } : {})
})
setPhoneHost(host)
window.rd = host.api
// The phone's mode is its system's (D1034): on the page before the first screen, and again whenever the system's changes.
startLook()

/** The start's whole course – done when the start is or its failure is said (the tests wait for it, never for a fixed time). */
export const booted: Promise<void> = (async () => {
  // The closed banners and „Co nowego” of this version (D826, D829) load beside the screens – never in their way; the two banners wait
  // for them (`loaded`), so a closed one never flashes and goes.
  void loadBanners(platform.kv, platform.version, window.__RD_PHONE_TEST__?.notes ?? __APP_NOTES__)
  // „Rozmiar tekstu” (D863) and „Gęstość” (D899) on the page before the first screen – read beside the screens' code, waited for a moment at most
  // (T4792): a read of the phone's values that does not answer never keeps the page blank (its size comes when it does).
  const [{ mount }] = await Promise.all([import('./app/PhoneApp'), loadTextSize(platform.kv), loadDensity(platform.kv)])
  mount()
  // D833: the phone's own update of its web app – the first screen is up (`mounted`), the start's phase keeps a new version (`started`).
  void startWebUpdate({
    web: platform.web,
    kv: platform.kv,
    onForeground: (cb) => platform.onForeground(cb),
    watchPhase: (cb) => {
      cb(usePhone.getState().phase)
      return usePhone.subscribe((s) => cb(s.phase))
    },
    notify: (text) => void toast(text, 'info', 8000),
    page: pageVersion()
  })
  try {
    await startPhone(host, platform)
  } catch (e) {
    console.error('start telefonu', e)
    // A new web app on its trial launch that did not start: the native part goes back to the last good one and reloads the page (D833) –
    // never the failure's screen (nor its count, D890) for a version that is not kept. A copy read too slowly is the storage's, not the
    // version's (T4525): its screen („Spróbuj ponownie”) on the spot – no reload, the trial without a verdict; `slow` keeps it a trial, so
    // the app closed on that screen never makes it a suspect (T4532). Never waited for (T4546): the screen comes at once.
    if (slowStart(e)) void webBootSlow()
    else if (await webBootFailed()) return
    // The copy not read (D852): its own screen with the cause and „Spróbuj ponownie” – never the sign-in's.
    await startFailed(e)
  }
})()
