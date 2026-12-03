/**
 * The data folders on the account's OneDrive (D811, T4067): after signing in the phone looks for the folders holding
 * `rd.json` and shows each with its name, its place and the devices in its `.presence/` – the user confirms one (several
 * – a list). Only reading: nothing is written until a folder is chosen.
 */
import { SETTINGS_FILE, PRESENCE_DIR } from '@shared/data/paths'
import { rdFrom } from '@shared/model/rd'
import { presenceFrom } from '@shared/sync/presence'
import { stillForgotten } from '../../main/data/presenceStore'
import { GraphError, type DriveItem, type GraphClient } from './graph'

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
  // The folder's id as Graph gave it (its requests name it so after a restart too – T4373); compared by `idOf`.
  return { id: graph.rawId(folder.id), name: folder.name ?? '', path: placeOf(folder), devices, settingsRead: rd !== undefined }
}

/**
 * The account's folders with RD's data (D811): every folder holding a file `rd.json` OneDrive's search finds, the one seen
 * most recently in use first. OneDrive indexes a new file with a delay – a folder made a moment ago may be missing.
 */
export async function findDataFolders(graph: GraphClient): Promise<FoundFolder[]> {
  const hits = (await graph.search(SETTINGS_FILE)).filter((it) => it.file && !it.deleted && it.name?.toLowerCase() === SETTINGS_FILE && it.parentReference?.id)
  const byFolder = new Map<string, DriveItem>()
  for (const it of hits) if (!byFolder.has(it.parentReference!.id!)) byFolder.set(it.parentReference!.id!, it)
  const out: FoundFolder[] = []
  for (const [folderId, settings] of byFolder) {
    const folder = await graph.item(folderId)
    if (!folder?.folder || folder.deleted) continue
    out.push(await describe(graph, folder, settings))
  }
  const newest = (f: FoundFolder) => f.devices.find((d) => !d.forgotten)?.lastSeen ?? 0
  return out.sort((a, b) => newest(b) - newest(a) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}
