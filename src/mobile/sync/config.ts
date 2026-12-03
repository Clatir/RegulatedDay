/**
 * The phone app's sign-in to OneDrive (D807, T4066): the app's own registration in Azure (Entra – „Tylko osobiste konta
 * Microsoft”, a public client: its id is public, in this repository and in the build). The id comes from the phone's build
 * (`import.meta.env.VITE_RD_CLIENT_ID` – Vite takes it from the environment of `npm run build:mobile`; CI sets it from the
 * repository variable `RD_CLIENT_ID`); without it, or not a GUID – the placeholder, and the connection screen says the app
 * has no registration yet (`clientIdReady`).
 */

/** No registration yet: the user registers the app in Azure (D807) and builds the phone with its id. */
export const AZURE_CLIENT_ID_PLACEHOLDER = '00000000-0000-0000-0000-000000000000'

/**
 * The sign-in that no longer works: its one button is the banner „Zaloguj ponownie” at the top of the screen (D867, T4665) – not a place in
 * „Więcej” (the phone's settings only say the state); the connection screens have the same button under the text.
 */
export const SIGN_IN_AGAIN_TEXT = 'Zaloguj się ponownie do OneDrive – dotknij „Zaloguj ponownie”.'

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

/** The app's Azure client id (`VITE_RD_CLIENT_ID` of the build). */
export const RD_AZURE_CLIENT_ID: string = clientIdFrom(import.meta.env.VITE_RD_CLIENT_ID)

/** The app can sign in: it was built with a registration's id. */
export const clientIdReady = (id: string = RD_AZURE_CLIENT_ID): boolean => id !== AZURE_CLIENT_ID_PLACEHOLDER && GUID.test(id)
