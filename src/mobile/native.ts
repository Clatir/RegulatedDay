/**
 * The app's own native plugin (`ios/App/App/RdNative.swift`, P-37, D860, D861): the iOS keychain for the sign-in's token,
 * an address iOS opens in its own app (mailto: – Mail; Capacitor's Browser opens only http and https), and the moment the
 * app's signature (AltStore's provisioning profile) expires. Registered at its first use – the tests' stand-ins of
 * `@capacitor/core` need no `registerPlugin`.
 */
import { registerPlugin } from '@capacitor/core'

export interface RdNativePlugin {
  secretGet(o: { key: string }): Promise<{ value?: string | null }>
  secretSet(o: { key: string; value: string }): Promise<void>
  secretRemove(o: { key: string }): Promise<void>
  /** iOS's own app for the address; `opened` false – none took it. */
  openExternal(o: { url: string }): Promise<{ opened: boolean }>
  /** The provisioning profile's expiry (ms); none – the app has no profile (the simulator) or it could not be read. */
  signing(): Promise<{ expiresAt?: number | null }>
  /** The phone's own update of its web app (D833, `webUpdate.ts`; `RdWebBundles.swift`): the state, the signed manifest, the download. */
  webState(): Promise<unknown>
  webCheck(): Promise<{ manifest?: { version: string; minNative: string; size: number; sha256: string } | null; error?: string | null }>
  webInstall(o: { version: string }): Promise<{ installed?: string | null; refused?: string | null; error?: string | null }>
  webBoot(o: { stage: 'mounted' | 'started' | 'failed' | 'slow'; page?: string }): Promise<{ reloading?: boolean | null }>
  webSetAuto(o: { on: boolean }): Promise<void>
}

let plugin: RdNativePlugin | null = null

export function rdNative(): RdNativePlugin {
  return (plugin ??= registerPlugin<RdNativePlugin>('RdNative'))
}
