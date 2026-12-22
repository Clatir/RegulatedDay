// adapted from FI src/main/datastore/atomic.ts @ de81f2b
import { createHash, randomBytes } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { basename, dirname, join } from 'node:path'

const RETRYABLE = new Set(['EPERM', 'EBUSY', 'EACCES', 'ENOTEMPTY', 'EMFILE'])

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Retry an fs operation that may transiently fail on Windows when OneDrive, an antivirus
 * or the indexer briefly locks a file.
 */
export async function withRetry<T>(op: () => Promise<T>, attempts = 8): Promise<T> {
  let delay = 15
  for (let i = 0; ; i++) {
    try {
      return await op()
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code
      if (i >= attempts - 1 || !code || !RETRYABLE.has(code)) throw e
      await sleep(delay)
      delay = Math.min(delay * 2, 500)
    }
  }
}

export function sha1(data: string | Uint8Array): string {
  return createHash('sha1').update(data).digest('hex')
}

/** Temp files are hidden (leading dot) and contain ".tmp-", so scanners and the watcher ignore them. */
export function tempPathFor(target: string): string {
  return join(dirname(target), `.${basename(target)}.tmp-${randomBytes(4).toString('hex')}`)
}

// adapted from FI src/main/datastore/atomic.ts @ 8ebcf98 (isTargetReadOnly – a00bea4, 9ee52f2)
/**
 * A regular file with the attribute „read-only” (Windows gives it a mode without any write bit). The phone's files
 * (`src/mobile/node/fs.ts`) have no mode: never read-only.
 */
async function isReadOnlyFile(target: string): Promise<boolean> {
  try {
    const st = await fs.stat(target)
    return st.isFile() && typeof st.mode === 'number' && (st.mode & 0o222) === 0
  } catch {
    return false
  }
}

/** The refusal of a read-only target (code EPERM, as Windows' own): what to do, in the user's words. */
function readOnlyError(target: string, cause?: unknown): NodeJS.ErrnoException {
  const message = `Plik ${target} ma atrybut „tylko do odczytu” – zdejmij go we właściwościach pliku.`
  return Object.assign(new Error(message, cause === undefined ? undefined : { cause }), { code: 'EPERM', path: target })
}

/**
 * `e` of a write refused (EPERM, EACCES) because the target has the attribute „read-only”: that refusal in the user's
 * words; any other error as it is. For the writes that cannot ask first (an append to a log – a check before each would
 * double its calls).
 */
export async function readOnlyOr(target: string, e: unknown): Promise<unknown> {
  const code = (e as NodeJS.ErrnoException).code
  return (code === 'EPERM' || code === 'EACCES') && (await isReadOnlyFile(target)) ? readOnlyError(target, e) : e
}

/**
 * Atomic write: write to a temp file in the same directory, fsync, then rename over the target.
 * A crash leaves either the old or the new file, never a truncated one. A target with the attribute „read-only” fails at
 * once with a plain message – Windows refuses to replace it (EPERM), and the retries meant for a file held a moment by
 * OneDrive or an antivirus would only end in a „file busy”.
 */
export async function writeFileAtomic(target: string, data: string | Uint8Array): Promise<void> {
  await fs.mkdir(dirname(target), { recursive: true })
  const tmp = tempPathFor(target)
  const handle = await fs.open(tmp, 'w')
  try {
    try {
      await handle.writeFile(data)
      await handle.sync()
    } finally {
      await handle.close()
    }
    if (await isReadOnlyFile(target)) throw readOnlyError(target)
    try {
      await withRetry(() => fs.rename(tmp, target))
    } catch (e) {
      // The attribute set meanwhile, or its check failed a moment ago: told apart from a lock once the retries end.
      throw await readOnlyOr(target, e)
    }
  } catch (e) {
    // e.g. disk full or the target locked for too long: never leave a half-written temp file behind.
    await fs.rm(tmp, { force: true }).catch(() => undefined)
    throw e
  }
}

export async function removeFile(target: string): Promise<void> {
  await withRetry(() => fs.rm(target, { force: true }))
}

export async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.access(p)
    return true
  } catch {
    return false
  }
}
