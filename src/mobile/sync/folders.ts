/**
 * The data folders on the account's OneDrive (D811, T4067): after signing in the phone looks for the folders holding
 * `rd.json` and shows each with its name, its place and the devices in its `.presence/` – the user confirms one (several
 * – a list). Only reading: nothing is written until a folder is chosen.
 */
import { SETTINGS_FILE, PRESENCE_DIR } from '@shared/data/paths'
import { rdFrom } from '@shared/model/rd'
import { presenceFrom } from '@shared/sync/presence'
import { stillForgotten } from '../../main/data/presenceStore'
import { GraphError, isItemError, type DriveItem, type GraphClient } from './graph'

export interface FoundDevice {
  /** The device's id in the folder (`.presence/<id>.json`). */
  id: string
  name: string
  appVersion: string
  /** The last presence at it (ms), else when its presence was written. */
  lastSeen: number
  /** Forgotten in the settings (`rd.json` `forgotten`) and not used since. */
  forgotten: boolean
}

export interface FoundFolder {
  /** The folder's OneDrive item (the sync's `rootId`). */
  id: string
  name: string
  /** Its place from the drive's root, e.g. „Dokumenty/Regulated Day” (null: OneDrive did not say). */
  path: string | null
  /** The devices of its presence, the most recently seen first; unreadable files are left out. */
  devices: FoundDevice[]
  /** `rd.json` could be read (else forgotten devices are not known). */
  settingsRead: boolean
}

const dec = new TextDecoder()

/** The folder's place from the drive's root: its parent's path („/drive/root:/Dokumenty”) and its name. */
function placeOf(folder: DriveItem): string | null {
  const parent = folder.parentReference?.path
  if (parent == null || !folder.name) return null
  const i = parent.indexOf('root:')
  if (i < 0) return null
  const rest = decodeURIComponent(parent.slice(i + 'root:'.length)).replace(/^\/+/, '')
  return rest ? `${rest}/${folder.name}` : folder.name
}

async function readJson(graph: GraphClient, item: DriveItem): Promise<unknown> {
  try {
    return JSON.parse(dec.decode(await graph.download(item))) as unknown
  } catch (e) {
    if (e instanceof GraphError || e instanceof SyntaxError) return undefined
    throw e
  }
}

/** One folder holding `rd.json`: its devices (`.presence/`) and the forgotten ones (`rd.json`). */
async function describe(graph: GraphClient, folder: DriveItem, settings: DriveItem): Promise<FoundFolder> {
  const rd = await readJson(graph, settings)
  const forgotten = rd === undefined ? {} : rdFrom(rd).forgotten
  const devices: FoundDevice[] = []
  for (const it of await presenceFiles(graph, folder)) {
    if (!it.file || !it.name?.toLowerCase().endsWith('.json') || it.name.includes('.tmp-')) continue
    const p = presenceFrom(await readJson(graph, it))
    if (!p) continue
    const was = forgotten[p.computer]
    devices.push({ id: p.computer, name: p.name, appVersion: p.appVersion, lastSeen: p.lastPresence ?? p.writtenAt, forgotten: !!was && stillForgotten(was.lastPresence, p.lastPresence) })
  }
  devices.sort((a, b) => b.lastSeen - a.lastSeen || (a.id < b.id ? -1 : 1))
  return { id: folder.id, name: folder.name ?? '', path: placeOf(folder), devices, settingsRead: rd !== undefined }
}

const isSettingsFile = (it: DriveItem): boolean => !!it.file && !it.deleted && it.name?.toLowerCase() === SETTINGS_FILE

// adapted from FI src/mobile/ictj/find.ts @ 8ebcf98 (asked)
/**
 * A lasting refusal of one hit (a 4xx but the passing ones – 401, 408, 423, 429; `isItemError`): the folder gone or not readable (403 –
 * its sharing taken back, 404, 410) or a hit OneDrive answers oddly (400, 406, 409, 412…) – that hit only is passed over, never the list
 * blocked for good. OneDrive's passing trouble (5xx after the retries, 423 – locked, 408), its limits, no connection and the sign-in fail
 * the search – the screen offers „Szukaj ponownie” – never a folder dropped or shown as new as if it were so.
 */
const lasting = (e: unknown): boolean => isItemError(e) && e.status !== 423

/** One hit's request: `none` when its refusal is lasting (`lasting`); anything else fails the search. */
async function asked<T>(what: () => Promise<T>, none: T): Promise<T> {
  try {
    return await what()
  } catch (e) {
    if (!lasting(e)) throw e
    console.warn('folder OneDrive nieczytelny – pominięty przy szukaniu folderu danych', e)
    return none
  }
}

/**
 * The files of the folder's `.presence/`: its list refused for good (`lasting`) – none, the folder listed with no devices; a passing refusal
 * fails the search like `asked` (a folder in use never shown as new, at the bottom, while OneDrive is in trouble).
 */
async function presenceFiles(graph: GraphClient, folder: DriveItem): Promise<DriveItem[]> {
  try {
    const dir = await graph.itemUnder(folder.id, PRESENCE_DIR)
    return dir?.folder ? await graph.children(dir.id) : []
  } catch (e) {
    if (!lasting(e)) throw e
    console.warn('obecność folderu OneDrive nieczytelna – folder bez urządzeń', e)
    return []
  }
}

/**
 * The account's folders with RD's data (D811): every folder holding a file `rd.json` OneDrive's search finds, the one seen
 * most recently in use first. OneDrive indexes a new file with a delay – a folder made a moment ago may be missing, and one whose
 * `rd.json` went a moment ago is still among the hits: a hit counts only with the file still in its folder. A hit refused for good is left
 * out (`asked`); its devices refused for good – listed without them (`presenceFiles`); OneDrive's passing trouble fails the search.
 */
export async function findDataFolders(graph: GraphClient): Promise<FoundFolder[]> {
  const hits = (await graph.search(SETTINGS_FILE)).filter((it) => isSettingsFile(it) && it.parentReference?.id)
  const folderIds = new Set(hits.map((it) => it.parentReference!.id!))
  const out: FoundFolder[] = []
  for (const folderId of folderIds) {
    const folder = await asked(() => graph.item(folderId), null)
    if (!folder?.folder || folder.deleted) continue
    const settings = await asked(() => graph.itemUnder(folder.id, SETTINGS_FILE), null)
    if (!settings || !isSettingsFile(settings)) continue
    out.push(await describe(graph, folder, settings))
  }
  const newest = (f: FoundFolder) => f.devices.find((d) => !d.forgotten)?.lastSeen ?? 0
  return out.sort((a, b) => newest(b) - newest(a) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}
