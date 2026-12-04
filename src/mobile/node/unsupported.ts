// adapted from FI src/mobile/node/unsupported.ts @ adfd8dd
/**
 * `node:zlib`, `node:stream`, `node:stream/promises` and `node:child_process` on the phone (T4060): the data folder imports
 * them for the ZIP backups and their restore (`zip.ts`, `backup.ts`), the attachments' copies (`attachments.ts`) and the
 * computer's tools (`hub.ts` – `attrib.exe`), which the phone never runs – backups are made by the computers. Calling one
 * says so.
 */

function unsupported(name: string): never {
  throw new Error(`${name} nie działa na telefonie – kopie zapasowe robi komputer.`)
}

// zlib (`zip.ts`: crc32, deflateRawSync, inflateRaw)
export const crc32 = (): never => unsupported('zlib')
export const deflateRawSync = (): never => unsupported('zlib')
export const inflateRawSync = (): never => unsupported('zlib')
export const inflateRaw = (): never => unsupported('zlib')
export const createDeflateRaw = (): never => unsupported('zlib')
export const createInflateRaw = (): never => unsupported('zlib')
// stream, stream/promises (`attachments.ts`: pipeline)
export const pipeline = (): never => unsupported('stream')
export class Readable {
  constructor() {
    unsupported('stream')
  }
}
export class Writable {
  constructor() {
    unsupported('stream')
  }
}
// child_process (`hub.ts`, `config.ts`: execFile, spawn)
export const execFile = (): never => unsupported('child_process')
export const spawn = (): never => unsupported('child_process')
export const spawnSync = (): never => unsupported('child_process')

export default { crc32, deflateRawSync, inflateRawSync, inflateRaw, createDeflateRaw, createInflateRaw, pipeline, Readable, Writable, execFile, spawn, spawnSync }
