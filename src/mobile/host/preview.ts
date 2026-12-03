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
}
