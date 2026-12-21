/**
 * The data folders on the account's OneDrive (D811, T4067): after signing in the phone looks for the folders holding
 * `rd.json` and shows each with its name, its place and the devices in its `.presence/` – the user confirms one (several
 * – a list). Only reading: nothing is written until a folder is chosen.
 */
import { SETTINGS_FILE, PRESENCE_DIR } from '@shared/data/paths'
import { rdFrom } from '@shared/model/rd'
import { presenceFrom } from '@shared/sync/presence'
import { stillForgotten } from '../../main/data/presenceStore'
import { AuthError, GraphError, isThrottled, type DriveItem, type GraphClient } from './graph'
import { NetworkError } from './http'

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
  const presenceDir = await graph.itemUnder(folder.id, PRESENCE_DIR)
  const devices: FoundDevice[] = []
  if (presenceDir?.folder)
    for (const it of await graph.children(presenceDir.id)) {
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

// adapted from FI src/mobile/ictj/find.ts @ 8ebcf98 (stops, asked)
/** A failure the search never passes over: no connection, the sign-in, OneDrive's limits – the search fails (tried again later). */
const stops = (e: unknown): boolean => e instanceof NetworkError || e instanceof AuthError || isThrottled(e)

/**
 * One hit's request: OneDrive's refusal other than `stops` (403 of a folder no longer shared, 423, 5xx after the retries) passes that
 * folder over – `none` – and the other folders are still found.
 */
async function asked<T>(what: () => Promise<T>, none: T): Promise<T> {
  try {
    return await what()
  } catch (e) {
    if (stops(e) || !(e instanceof GraphError)) throw e
    console.warn('folder OneDrive nieczytelny – pominięty przy szukaniu folderu danych', e)
    return none
  }
}

/**
 * The account's folders with RD's data (D811): every folder holding a file `rd.json` OneDrive's search finds, the one seen
 * most recently in use first. OneDrive indexes a new file with a delay – a folder made a moment ago may be missing, and one whose
 * `rd.json` went a moment ago is still among the hits: a hit counts only with the file still in its folder. A folder OneDrive refuses
 * to read is left out (`asked`).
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
    const found = await asked(() => describe(graph, folder, settings), null)
    if (found) out.push(found)
  }
  const newest = (f: FoundFolder) => f.devices.find((d) => !d.forgotten)?.lastSeen ?? 0
  return out.sort((a, b) => newest(b) - newest(a) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}
