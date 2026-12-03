/**
 * The phone's „Rozmiar tekstu” (D863, P-30; T4649, T4650): 100 / 115 / 130 % of the whole screen – the text and the controls with it, so
 * nothing breaks. The page's layout viewport is made narrower by the size (`width` = the screen's width ÷ the size) and iOS scales it to
 * the screen (`initial-scale`) – the same zoom for every coordinate (a touch, a tile, a sheet), as a computer's „Skala interfejsu”; no
 * coordinate of a gesture is counted again. Kept in the phone's small values, never synced.
 */
import { create } from 'zustand'
import type { KeyValue } from './host/host'

export const TEXT_SIZES = [1, 1.15, 1.3] as const
export type TextSize = (typeof TEXT_SIZES)[number]

const KEY = 'rd.phone.textSize'
/** The viewport of `index.html` – the size of 100 %. */
export const VIEWPORT_100 = 'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover'

export const useTextSize = create<{ size: TextSize }>(() => ({ size: 1 }))

let store: KeyValue | null = null

/** A kept value read back: one of the sizes, else 100 %. */
export function textSizeOf(raw: string | null): TextSize {
  const n = Number(raw)
  return (TEXT_SIZES as readonly number[]).includes(n) ? (n as TextSize) : 1
}

/** The viewport for `size` on a screen `screenWidth` CSS px wide (portrait – the iPhone's only orientation). */
export function viewportContent(size: TextSize, screenWidth: number): string {
  if (size === 1 || !(screenWidth > 0)) return VIEWPORT_100
  const width = Math.round(screenWidth / size)
  const scale = Math.round((screenWidth / width) * 10_000) / 10_000
  return `width=${width}, initial-scale=${scale}, minimum-scale=${scale}, maximum-scale=${scale}, viewport-fit=cover`
}

/** The size on the page now: the viewport's meta changed (iOS follows a change of it at once). */
export function applyTextSize(size: TextSize, doc: Document = document, screenWidth: number = screen.width): void {
  const meta = doc.querySelector<HTMLMetaElement>('meta[name="viewport"]')
  const content = viewportContent(size, screenWidth)
  if (meta && meta.content !== content) meta.content = content
  useTextSize.setState({ size })
}

/** The start: the kept size on the page before the first screen (a failed read – 100 %). */
export async function loadTextSize(kv: KeyValue): Promise<void> {
  store = kv
  let raw: string | null = null
  try {
    raw = await kv.get(KEY)
  } catch (e) {
    console.warn('rozmiar tekstu: odczyt nie powiódł się', e)
  }
  applyTextSize(textSizeOf(raw))
}

/** „Rozmiar tekstu” chosen: on the page at once, kept for the next start (a failed write loses only the memory). */
export function setTextSize(size: TextSize): void {
  applyTextSize(size)
  void store?.set(KEY, String(size)).catch((e: unknown) => console.warn('rozmiar tekstu: zapis nie powiódł się', e))
}

/** Tests: a start with an empty memory. */
export function resetTextSize(): void {
  store = null
  useTextSize.setState({ size: 1 })
}
