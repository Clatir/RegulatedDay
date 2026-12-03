/**
 * What the phone shows of an attachment's file in the app itself (TEL5, T4265): an image or a PDF or a plain text – by the
 * file's name. A page, a picture of SVG or any other file would run or need a program the phone does not give the app: those are
 * said not to open here (the computer opens them).
 */
import { extOf } from '@shared/model/attachment'

export type PreviewKind = 'image' | 'pdf' | 'text' | 'none'

const IMAGES: Readonly<Record<string, string>> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', heic: 'image/heic', heif: 'image/heif' }
const TEXTS: Readonly<Record<string, string>> = { txt: 'text/plain', md: 'text/plain', csv: 'text/plain', log: 'text/plain', json: 'text/plain' }

export const NO_PREVIEW_TEXT = 'Tego typu pliku nie da się obejrzeć na telefonie – otwórz go na komputerze.'

/** How the file is shown, and the type of its blob. */
export function previewOf(fileName: string): { kind: PreviewKind; type: string } {
  const ext = extOf(fileName).toLowerCase()
  if (IMAGES[ext]) return { kind: 'image', type: IMAGES[ext]! }
  if (ext === 'pdf') return { kind: 'pdf', type: 'application/pdf' }
  if (TEXTS[ext]) return { kind: 'text', type: TEXTS[ext]! }
  return { kind: 'none', type: 'application/octet-stream' }
}

/** A file ready to be shown (the host reads it from the mirror). */
export interface PreviewFile {
  name: string
  bytes: Uint8Array
  kind: Exclude<PreviewKind, 'none'>
  type: string
  /** Several files of one „Otwórz wszystko” – this is the first of them. */
  nav?: PreviewNav
}

/** The largest file the app shows (T4267): a bigger one is said so before it is downloaded – the computer opens it. */
export const PREVIEW_MAX_BYTES = 25 * 1024 * 1024

/** A size in MB with one decimal place, rounded up (T4367): a file just above the limit never reads as the limit itself. */
const mbText = (size: number): string => String(Math.ceil((size * 10) / (1024 * 1024)) / 10).replace('.', ',')

export const tooBigText = (size: number): string => `Ten plik jest za duży, żeby go obejrzeć na telefonie (${mbText(size)} MB, najwięcej ${mbText(PREVIEW_MAX_BYTES)} MB) – otwórz go na komputerze.`

/**
 * The files of one „Otwórz wszystko” in one preview (T4267): the buttons ‹ › move between them, each file is fetched and read
 * only when it is entered – never all at once.
 */
export interface PreviewNav {
  /** The names of the files, in order. */
  names: readonly string[]
  /** The one shown first. */
  index: number
  /** The file at `to`, fetched now if it is only on OneDrive; throws an `Error` with the words of why it cannot be shown. */
  load(to: number): Promise<PreviewFile>
}

/** A text longer than this is cut (a log of megabytes would hang the screen). */
export const TEXT_MAX_BYTES = 1_000_000
export const TEXT_CUT_LINE = 'Plik ucięty – całość na komputerze.'

/**
 * The text of a file for the screen (T4267): at most `max` bytes, cut where a character ends – a character the cut falls in
 * the middle of is left out whole, never shown as a broken sign – and `cut` says it was cut.
 */
export function previewText(bytes: Uint8Array, max = TEXT_MAX_BYTES): { text: string; cut: boolean } {
  // `stream`: an incomplete sequence at the end of the piece is held back, not turned into a replacement character.
  return { text: new TextDecoder('utf-8').decode(bytes.subarray(0, max), { stream: true }), cut: bytes.length > max }
}
