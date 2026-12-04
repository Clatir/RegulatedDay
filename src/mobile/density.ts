/**
 * The phone's „Gęstość” (D898, D899): „Gęsta” (the default) or „Zwykła” – how much of the day fits on the screen. „Gęsta”: controls 28–32 px (a touch
 * area of 44 pt around them), an axis of 44 px an hour, a strip of the pools of 34 px, the tiles tighter; „Zwykła”: the sizes of 1.48.0. The choice is
 * `html[data-density]` (the style sheet's rules) and `useDensity` (the screens' sizes in code: `renderer/store/density.ts`). Kept in the phone's small
 * values (`rd.phone.density`), never synced; read before the first screen as the „Rozmiar tekstu” is (`textSize.ts`).
 */
import { useDensity, type Density } from '@renderer/store/density'
import type { KeyValue } from './host/host'

export const DENSITIES: readonly Density[] = ['dense', 'normal']
export const DENSITY_LABEL: Record<Density, string> = { dense: 'Gęsta', normal: 'Zwykła' }

const KEY = 'rd.phone.density'

let store: KeyValue | null = null
/** A density chosen in the settings since the start: a kept one read late never replaces it. */
let chosen = false

/** The start waits this long at most for the kept density: a read of the phone's values that does not answer never keeps the page blank. */
export const DENSITY_WAIT_MS = 500

/** A kept value read back: one of the two, else „Gęsta”. */
export function densityOf(raw: string | null): Density {
  return raw === 'normal' ? 'normal' : 'dense'
}

/** The density on the page now: the attribute of `<html>` and the store the screens read. */
export function applyDensity(density: Density, doc: Document = document): void {
  doc.documentElement.dataset.density = density
  useDensity.setState({ density })
}

/** The start: the kept density on the page before the first screen (a failed read – „Gęsta”), waited for `waitMs` at most; a later answer applies then, unless one was chosen meanwhile. */
export async function loadDensity(kv: KeyValue, waitMs = DENSITY_WAIT_MS): Promise<void> {
  store = kv
  const read = (async () => {
    let raw: string | null = null
    try {
      raw = await kv.get(KEY)
    } catch (e) {
      console.warn('gęstość: odczyt nie powiódł się', e)
    }
    if (!chosen) applyDensity(densityOf(raw))
  })()
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([read, new Promise<void>((r) => (timer = setTimeout(r, waitMs)))]).finally(() => clearTimeout(timer))
  // A read that did not answer in time: the default stands until it does (never a page without the attribute).
  if (!chosen && document.documentElement.dataset.density == null) applyDensity('dense')
}

/** „Gęstość” chosen: on the page at once, kept for the next start (a failed write loses only the memory). */
export function setDensity(density: Density): void {
  chosen = true
  applyDensity(density)
  void store?.set(KEY, density).catch((e: unknown) => console.warn('gęstość: zapis nie powiódł się', e))
}

/** Tests: a start with an empty memory. */
export function resetDensity(): void {
  store = null
  chosen = false
  delete document.documentElement.dataset.density
  useDensity.setState({ density: 'normal' })
}
