// adapted from FI src/mobile/env.d.ts @ adfd8dd
/// <reference types="vite/client" />

/** The app's version (package.json), set by the build. */
declare const __APP_VERSION__: string

interface ImportMetaEnv {
  /** The Azure app registration's client id built into the phone's app (D807) – optional: the user can type it. */
  readonly VITE_RD_CLIENT_ID?: string
}
