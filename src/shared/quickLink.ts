/**
 * The app's own link (D1128): `regulatedday://dodaj?tekst=…` adds one sprawa to „Skrzynka” and does nothing else – any app may call it, so
 * only the text is read. Everything after `tekst=` is that text: a `&`, `#` or `+` a shortcut left unencoded is a part of it, never another
 * order. The same words as in the field „Do Skrzynki” then apply to it (`quickEntry`). Pure.
 */
import { TITLE_MAX } from './model/requests'

/** What the iPhone's shortcut „Do Skrzynki” puts its encoded text after – the settings copy it. */
export const QUICK_LINK = 'regulatedday://dodaj?tekst='
/** A longer link is read only this far (200 characters encode to well under it). */
export const QUICK_LINK_MAX = 4000

const START = /^regulatedday:\/\/dodaj\/?\?tekst=/i
/** Control characters, lone surrogates, zero-width and direction marks – nothing the field can be typed with (ZWJ of an emoji stays). */
const HIDDEN = /[\p{Cc}\p{Cs}\u200B\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069]/gu

export interface QuickLinkText {
  /** One line, trimmed, at most `TITLE_MAX` (the field's own limit); empty – nothing to add. */
  text: string
  /** It was longer and lost its end. */
  cut: boolean
}

/** Percent-escapes decoded run by run: one that is no UTF-8 (a bare „%” before letters) stays as written. */
const decoded = (s: string): string =>
  s.replace(/(?:%[0-9a-f]{2})+/gi, (run) => {
    try {
      return decodeURIComponent(run)
    } catch {
      return run
    }
  })

/** The text of the link; null – not this link (the sign-in's redirect, any other address). */
export function quickLinkFrom(url: unknown): QuickLinkText | null {
  if (typeof url !== 'string') return null
  const start = START.exec(url)
  if (!start) return null
  const text = decoded(url.slice(start[0].length, QUICK_LINK_MAX))
    .replace(/\s+/g, ' ')
    .replace(HIDDEN, '')
    .replace(/ {2,}/g, ' ')
    .trim()
  // Never half of a pair of surrogates at the end.
  const kept = text.slice(0, TITLE_MAX).replace(/[\uD800-\uDBFF]$/, '').trim()
  return { text: kept, cut: url.length > QUICK_LINK_MAX || text.length > TITLE_MAX }
}
