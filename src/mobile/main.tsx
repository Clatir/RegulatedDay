// adapted from FI src/mobile/main.tsx @ adfd8dd
/**
 * The phone's start (TEL3): Node's globals the data folder needs first, then the host (`window.rd`) – the computers' renderer
 * reads it when its modules load –, then the screens (the start's own first – never an empty page while the mirror, the
 * account and the folder load or the first copy is made, T4184), then the mirror, the account and the folder (`phone.ts`).
 * The screens log `RD_PHONE_BOOT_OK` once first shown (the simulator check of CI waits for it, T4134).
 */
import './globals'
import { createPlatform } from './platform'
import { PhoneHost } from './host/host'
import { setPhoneHost } from './hostRef'
import { loadBanners } from './banners'
import { loadTextSize } from './textSize'
import { startPhone, usePhone } from './phone'

const platform = createPlatform()
const host = new PhoneHost({ version: platform.version, kv: platform.kv, notifications: platform.notifications, openUrl: platform.openUrl, copyText: platform.copyText, showFile: async (file) => (await import('./app/filePreview')).showFilePreview(file) })
setPhoneHost(host)
window.rd = host.api

void (async () => {
  // The closed banners and „Co nowego” of this version (D826, D829) load beside the screens – never in their way; the two banners wait
  // for them (`loaded`), so a closed one never flashes and goes.
  void loadBanners(platform.kv, platform.version, window.__RD_PHONE_TEST__?.notes ?? __APP_NOTES__)
  // „Rozmiar tekstu” (D863) on the page before the first screen – read beside the screens' code.
  const [{ mount }] = await Promise.all([import('./app/PhoneApp'), loadTextSize(platform.kv)])
  mount()
  try {
    await startPhone(host, platform)
  } catch (e) {
    console.error('start telefonu', e)
    usePhone.setState({ phase: 'signin', message: e instanceof Error ? e.message : String(e) })
  }
})()
