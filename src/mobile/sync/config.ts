/**
 * The phone app's sign-in to OneDrive (D807, T4066): the app's own registration in Azure (Entra – „Tylko osobiste konta
 * Microsoft”, a public client: its id is public, in this repository and in the build). The id comes from the phone's build
 * (`__RD_AZURE_CLIENT_ID__`, defined by `vite.mobile.config.mts` from the variable `RD_AZURE_CLIENT_ID`); without it – the
 * placeholder, and the connection screen says the app has no registration yet (`clientIdReady`).
 */

/** Set by the phone's build (Vite `define`); not defined in the tests and the computer's build. */
declare const __RD_AZURE_CLIENT_ID__: string | undefined

/** No registration yet: the user registers the app in Azure (D807) and builds the phone with its id. */
export const AZURE_CLIENT_ID_PLACEHOLDER = '00000000-0000-0000-0000-000000000000'

/** The bundle of the iPhone app (Capacitor `appId`, the Azure registration's iOS platform). */
export const APP_BUNDLE_ID = 'app.regulatedday.ios'

/** Where Microsoft sends the code back (the app's URL scheme `regulatedday`, a „Mobile and desktop” redirect in Azure). */
export const REDIRECT_URI = 'regulatedday://auth'

/** OneDrive files of the account, the refresh token, the account's name (as FI). */
export const SCOPES = 'Files.ReadWrite offline_access User.Read'

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The client id of a build: a GUID given at build time, else the placeholder. */
export function clientIdFrom(built: unknown): string {
  return typeof built === 'string' && GUID.test(built.trim()) ? built.trim() : AZURE_CLIENT_ID_PLACEHOLDER
}

/** The app's Azure client id (`RD_AZURE_CLIENT_ID` of the build). */
export const RD_AZURE_CLIENT_ID: string = clientIdFrom(typeof __RD_AZURE_CLIENT_ID__ === 'string' ? __RD_AZURE_CLIENT_ID__ : undefined)

/** The app can sign in: it was built with a registration's id. */
export const clientIdReady = (id: string = RD_AZURE_CLIENT_ID): boolean => id !== AZURE_CLIENT_ID_PLACEHOLDER && GUID.test(id)
