// adapted from FI src/mobile/main.tsx @ adfd8dd
/**
 * The phone's start (TEL3): Node's globals the data folder needs first, then the host (`window.rd`) – the computers' renderer
 * reads it when its modules load –, then the mirror, the account and the folder (`phone.ts`), then the screens. The screens
 * log `RD_PHONE_BOOT_OK` once shown (the simulator check of CI waits for it, T4134).
 */
import './globals'
import { createPlatform } from './platform'
import { PhoneHost } from './host/host'
import { setPhoneHost } from './hostRef'
import { startPhone, usePhone } from './phone'

const platform = createPlatform()
const host = new PhoneHost({ version: platform.version, kv: platform.kv, notifications: platform.notifications, openUrl: platform.openUrl, copyText: platform.copyText, showFile: async (file) => (await import('./app/filePreview')).showFilePreview(file) })
setPhoneHost(host)
window.rd = host.api

void (async () => {
  try {
    await startPhone(host, platform)
  } catch (e) {
    console.error('start telefonu', e)
    usePhone.setState({ phase: 'signin', message: e instanceof Error ? e.message : String(e) })
  }
  const { mount } = await import('./app/PhoneApp')
  mount()
})()
