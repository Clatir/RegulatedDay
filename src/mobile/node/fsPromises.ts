/**
 * `node:fs/promises` on the phone (T4060): the same calls as `promises` of `node/fs.ts` (`folder.ts` makes the state
 * folder with `mkdir`, the hub reads and removes with `readdir`/`readFile`/`rm`/`stat`; `rmdir` and `realpath` for the
 * attachments' files).
 */
import { constants, promises } from './fs'

export const stat = promises.stat
export const lstat = promises.lstat
export const access = promises.access
export const readFile = promises.readFile
export const writeFile = promises.writeFile
export const appendFile = promises.appendFile
export const mkdir = promises.mkdir
export const readdir = promises.readdir
export const rm = promises.rm
export const rmdir = promises.rmdir
export const realpath = promises.realpath
export const unlink = promises.unlink
export const rename = promises.rename
export const copyFile = promises.copyFile
export const open = promises.open
export { constants }

export default { ...promises, constants }
