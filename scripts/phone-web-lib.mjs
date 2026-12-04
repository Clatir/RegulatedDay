// The phone's web app published for the phone's own update (D833, T4500–T4513): the folder `public/` of the iPhone build in a zip, its
// manifest signed with Ed25519 (the private key – the repository's secret `RD_PHONE_WEB_SIGNING_KEY`; the public one – built into the app,
// `ios/App/App/RdWebBundles.swift`), and the oldest native part the web app runs on (`minNative`, from the tags of the releases).
// The phone (Swift, `RdWebBundles.swift`) reads the zip by the same strict rules as `readZip` here – CI checks every package with them
// before it is published, so the phone never gets one it would refuse.
import { createHash, createPrivateKey, createPublicKey, sign as edSign, verify as edVerify } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib'

/** The assets of a release `v<version>` (and the manifest also at the fixed address of the release `altstore`). */
export const PACKAGE_NAME = 'Regulated-Day-web.zip'
export const MANIFEST_NAME = 'phone-web.json'
/** The file of every web app with its own version (the phone checks it against the signed one). */
export const VERSION_FILE = 'rd-web.json'
/** Where the phone's public key lives (one source: the Swift constant; the scripts read it from there). */
export const SWIFT_KEY_FILE = 'ios/App/App/RdWebBundles.swift'
/** The value of the constant until a real key is set: the phone's update is off with it. */
export const PLACEHOLDER_KEY = 'PLACEHOLDER'
/** The phone refuses larger packages (the zip, the files unpacked, their number). */
export const MAX_ZIP_BYTES = 64 * 1024 * 1024
export const MAX_UNPACKED_BYTES = 256 * 1024 * 1024
export const MAX_ENTRIES = 10_000
export const MAX_NAME_BYTES = 512

const VERSION_RE = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/

/** „1.50.0” – the only form of a version the update knows (released versions; anything else is refused). */
export function isVersion(v) {
  return typeof v === 'string' && VERSION_RE.test(v)
}

/** -1, 0 or 1; null – either is not a version. */
export function compareVersions(a, b) {
  if (!isVersion(a) || !isVersion(b)) return null
  const x = a.split('.').map(Number)
  const y = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1
  return 0
}

/**
 * Why a name of a zip entry is not a safe relative path of a file (null – safe): never absolute, never a drive, a backslash, a control
 * character, an empty part, „.” or „..” – nothing can be written outside the folder of the web app. ASCII only (T4517): the phone checks
 * the same bytes (`RdWebPath` splits its bytes, not Swift's characters – a combining mark after „/” would hide a „..” there), and no
 * Unicode normalization or case mapping can make two entries one file on the phone (the build names its files in ASCII).
 */
export function unsafeName(name) {
  if (typeof name !== 'string' || !name) return 'empty'
  if (Buffer.byteLength(name, 'utf8') > MAX_NAME_BYTES) return 'too long'
  if (/[^\u0000-\u007f]/.test(name)) return 'not ASCII'
  if (name.startsWith('/')) return 'absolute'
  if (name.endsWith('/')) return 'folder entry'
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\:]/.test(name)) return 'forbidden character'
  for (const part of name.split('/')) {
    if (!part) return 'empty part'
    if (part === '.' || part === '..') return 'dot part'
  }
  return null
}

/** `unsafeName` of a zip entry's own bytes (T4527) – `RdWebPath.unsafe` of the phone: the same checks in the same order. */
export function unsafeNameBytes(bytes) {
  if (!bytes.length) return 'empty'
  if (bytes.length > MAX_NAME_BYTES) return 'too long'
  if (bytes.some((c) => c >= 0x80)) return 'not ASCII'
  return unsafeName(Buffer.from(bytes).toString('latin1'))
}

/** Every file under `dir` – relative names with „/”, sorted (the zip's order). */
export function listFiles(dir) {
  const out = []
  const walk = (rel) => {
    for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name
      if (e.isDirectory()) walk(r)
      else if (e.isFile()) out.push(r)
      else throw new Error(`${r}: not a file nor a folder (a link?) – not packed`)
    }
  }
  walk('')
  return out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
}

const u16 = (n) => {
  const b = Buffer.alloc(2)
  b.writeUInt16LE(n)
  return b
}
const u32 = (n) => {
  const b = Buffer.alloc(4)
  b.writeUInt32LE(n >>> 0)
  return b
}
/** 1980-01-01 00:00 in DOS form: the same bytes for the same files, whenever they were built. */
const DOS_TIME = 0
const DOS_DATE = (0 << 9) | (1 << 5) | 1
/** Bit 11: the names are UTF-8. Nothing else – no encryption, no data descriptor. */
const FLAG_UTF8 = 0x0800

/**
 * A zip of `{ name, data }` – deterministic (fixed time, given order) and only what the phone reads: stored or deflated entries, sizes in
 * the headers, no descriptors, no zip64, no comment, no extra fields. `rawName` – the tests' unsafe names, written as they are.
 */
export function zipFiles(files) {
  const locals = []
  const centrals = []
  let offset = 0
  for (const f of files) {
    const name = Buffer.from(f.rawName ?? f.name, 'utf8')
    if (!f.rawName && unsafeName(f.name)) throw new Error(`${f.name}: ${unsafeName(f.name)}`)
    const data = Buffer.from(f.data)
    const deflated = deflateRawSync(data, { level: 9 })
    const stored = deflated.length >= data.length
    const body = stored ? data : deflated
    const method = stored ? 0 : 8
    const crc = crc32(data)
    const local = Buffer.concat([u32(0x04034b50), u16(20), u16(FLAG_UTF8), u16(method), u16(DOS_TIME), u16(DOS_DATE), u32(crc), u32(body.length), u32(data.length), u16(name.length), u16(0), name])
    const central = Buffer.concat([
      u32(0x02014b50),
      u16(0x031e),
      u16(20),
      u16(FLAG_UTF8),
      u16(method),
      u16(DOS_TIME),
      u16(DOS_DATE),
      u32(crc),
      u32(body.length),
      u32(data.length),
      u16(name.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0o100644 * 0x10000),
      u32(offset),
      name
    ])
    locals.push(local, body)
    centrals.push(central)
    offset += local.length + body.length
  }
  if (files.length > 0xffff || offset > 0xfffffffe) throw new Error('too large for a zip without zip64')
  const cd = Buffer.concat(centrals)
  const end = Buffer.concat([u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(cd.length), u32(offset), u16(0)])
  return Buffer.concat([...locals, cd, end])
}

/** The folder `dir` as a zip (`listFiles` order). */
export function packDir(dir) {
  return zipFiles(listFiles(dir).map((name) => ({ name, data: readFileSync(join(dir, name)) })))
}

export class ZipError extends Error {}

/**
 * The files of a zip, read by the phone's rules (`RdZip` in `RdWebBundles.swift` – the same checks, in the same order): the end record last
 * with no comment, one disk, the central directory right before it; each entry stored or deflated, only the UTF-8 flag, sizes in the local
 * header equal to the central ones, its data after the previous entry's and before the directory, a safe name (`unsafeName`) not repeated in
 * any letter case, the unpacked size and its CRC-32 as declared; no file where another one's folder is.
 */
export function readZip(zip) {
  const b = Buffer.from(zip)
  const bad = (why) => new ZipError(`zip: ${why}`)
  const r16 = (i) => {
    if (i < 0 || i + 2 > b.length) throw bad('short')
    return b.readUInt16LE(i)
  }
  const r32 = (i) => {
    if (i < 0 || i + 4 > b.length) throw bad('short')
    return b.readUInt32LE(i)
  }
  if (b.length > MAX_ZIP_BYTES) throw bad('too large')
  const eocd = b.length - 22
  if (eocd < 0 || r32(eocd) !== 0x06054b50) throw bad('no end record')
  if (r16(eocd + 4) !== 0 || r16(eocd + 6) !== 0) throw bad('more disks')
  const count = r16(eocd + 8)
  if (r16(eocd + 10) !== count) throw bad('entry counts differ')
  const cdSize = r32(eocd + 12)
  const cdStart = r32(eocd + 16)
  if (r16(eocd + 20) !== 0) throw bad('comment')
  if (cdStart + cdSize !== eocd) throw bad('directory not before the end record')
  if (count > MAX_ENTRIES) throw bad('too many entries')
  const out = []
  const seen = new Set()
  let p = cdStart
  let dataEnd = 0
  let total = 0
  for (let n = 0; n < count; n++) {
    if (r32(p) !== 0x02014b50) throw bad('directory entry')
    const flags = r16(p + 8)
    if ((flags & ~FLAG_UTF8) !== 0) throw bad('flags (encryption or data descriptor)')
    const method = r16(p + 10)
    if (method !== 0 && method !== 8) throw bad('method')
    const crc = r32(p + 16)
    const csize = r32(p + 20)
    const size = r32(p + 24)
    const nlen = r16(p + 28)
    const elen = r16(p + 30)
    const clen = r16(p + 32)
    if (r16(p + 34) !== 0) throw bad('disk')
    const local = r32(p + 42)
    if (csize === 0xffffffff || size === 0xffffffff || local === 0xffffffff) throw bad('zip64')
    if (p + 46 + nlen + elen + clen > eocd) throw bad('directory entry past the directory')
    const nameBytes = b.subarray(p + 46, p + 46 + nlen)
    // The rules on the zip's own bytes, as the phone does (T4527): a decoder drops a leading BOM and refuses a broken sequence – the name
    // checked would not be the name written. ASCII by then: the name is its bytes.
    const why = unsafeNameBytes(nameBytes)
    const name = new TextDecoder('utf-8', { ignoreBOM: true }).decode(nameBytes)
    if (why) throw bad(`unsafe name ${JSON.stringify(name)} (${why})`)
    const key = name.toLowerCase()
    if (seen.has(key)) throw bad(`repeated name ${JSON.stringify(name)}`)
    seen.add(key)
    if (local < dataEnd || r32(local) !== 0x04034b50) throw bad('local header')
    if (r16(local + 6) !== flags || r16(local + 8) !== method) throw bad('local header differs')
    if (r32(local + 14) !== crc || r32(local + 18) !== csize || r32(local + 22) !== size) throw bad('local sizes differ')
    const lnlen = r16(local + 26)
    const lelen = r16(local + 28)
    if (lnlen !== nlen || !b.subarray(local + 30, local + 30 + lnlen).equals(nameBytes)) throw bad('local name differs')
    const start = local + 30 + lnlen + lelen
    if (start + csize > cdStart) throw bad('data past the directory')
    dataEnd = start + csize
    total += size
    if (total > MAX_UNPACKED_BYTES) throw bad('unpacked too large')
    const raw = b.subarray(start, start + csize)
    let data
    if (method === 0) {
      if (csize !== size) throw bad('stored sizes differ')
      data = Buffer.from(raw)
    } else {
      if (size === 0) throw bad('empty deflated entry')
      try {
        data = inflateRawSync(raw)
      } catch {
        throw bad('deflate')
      }
    }
    if (data.length !== size || crc32(data) !== crc) throw bad(`content of ${JSON.stringify(name)}`)
    out.push({ name, data })
    p += 46 + nlen + elen + clen
  }
  if (p !== eocd) throw bad('directory size')
  for (const f of out) {
    const parts = f.name.toLowerCase().split('/')
    for (let i = 1; i < parts.length; i++) if (seen.has(parts.slice(0, i).join('/'))) throw bad(`file where a folder is: ${parts.slice(0, i).join('/')}`)
  }
  return out
}

export const sha256 = (data) => createHash('sha256').update(data).digest('hex')

/** The text the signature is made over: every field the phone acts on, one per line, after the purpose (never another message signed). */
export function signedMessage(m) {
  return Buffer.from(`RD-PHONE-WEB 1\nversion=${m.version}\nminNative=${m.minNative}\nurl=${m.url}\nsize=${m.size}\nsha256=${m.sha256}\n`, 'utf8')
}

/** The address of the zip of a version. */
export const packageUrl = (repo, version) => `https://github.com/${repo}/releases/download/v${version}/${PACKAGE_NAME}`

/** A private key from the secret: base64 of PKCS#8 DER (what `phone-web-keys.mjs` makes) or PEM. */
export function privateKeyFrom(text) {
  const t = String(text ?? '').trim()
  if (!t) throw new Error('no key')
  const key = t.startsWith('-----BEGIN') ? createPrivateKey(t) : createPrivateKey({ key: Buffer.from(t, 'base64'), format: 'der', type: 'pkcs8' })
  if (key.asymmetricKeyType !== 'ed25519') throw new Error('not an Ed25519 key')
  return key
}

/** The raw 32 bytes of an Ed25519 public key in base64 – the form the Swift constant holds. */
export function rawPublicKey(key) {
  const pub = key.type === 'private' ? createPublicKey(key) : key
  return Buffer.from(pub.export({ format: 'jwk' }).x, 'base64url').toString('base64')
}

/** The public key object from its raw base64. */
export function publicKeyFrom(raw) {
  const bytes = Buffer.from(String(raw), 'base64')
  if (bytes.length !== 32) throw new Error('not a raw Ed25519 public key')
  return createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: bytes.toString('base64url') }, format: 'jwk' })
}

/** The manifest of a version: its fields and the signature (base64) over `signedMessage`. */
export function makeManifest({ version, minNative, url, zip }, privateKey) {
  if (!isVersion(version)) throw new Error(`version ${version}: not x.y.z`)
  if (!isVersion(minNative)) throw new Error(`minNative ${minNative}: not x.y.z`)
  if (compareVersions(minNative, version) > 0) throw new Error(`minNative ${minNative} is newer than the version ${version}`)
  if (!/^https:\/\//.test(url)) throw new Error('the address is not https')
  if (zip.length > MAX_ZIP_BYTES) throw new Error('the zip is too large for the phone')
  const fields = { format: 1, version, minNative, url, size: zip.length, sha256: sha256(zip) }
  return { ...fields, signature: edSign(null, signedMessage(fields), privateKey).toString('base64') }
}

/** Whether the manifest's signature is good for the public key (raw base64). */
export function verifyManifest(m, publicRaw) {
  try {
    const sig = Buffer.from(String(m.signature ?? ''), 'base64')
    if (sig.length !== 64) return false
    return edVerify(null, signedMessage(m), publicKeyFrom(publicRaw), sig)
  } catch {
    return false
  }
}

/**
 * The checks of the phone for a manifest and its zip, in its order: the form of the manifest, the signature, the size, the sum, the zip's
 * files (`readZip`), `index.html` and `rd-web.json` with the signed version. Returns the files; throws what is wrong.
 */
export function checkPackage(manifest, zip, publicRaw) {
  const m = manifest
  if (m?.format !== 1 || !isVersion(m.version) || !isVersion(m.minNative) || typeof m.url !== 'string' || !Number.isInteger(m.size) || !/^[0-9a-f]{64}$/.test(m.sha256 ?? ''))
    throw new Error('manifest: wrong form')
  if (!verifyManifest(m, publicRaw)) throw new Error('manifest: bad signature')
  if (zip.length !== m.size) throw new Error(`zip: size ${zip.length}, signed ${m.size}`)
  if (sha256(zip) !== m.sha256) throw new Error('zip: sum differs from the signed one')
  const files = readZip(zip)
  if (!files.some((f) => f.name === 'index.html')) throw new Error('zip: no index.html')
  const own = files.find((f) => f.name === VERSION_FILE)
  let inside = null
  try {
    inside = own ? JSON.parse(own.data.toString('utf8')).version : null
  } catch {
    inside = null
  }
  if (inside !== m.version) throw new Error(`zip: ${VERSION_FILE} says ${inside}, signed ${m.version}`)
  return files
}

/** The public key built into the app (the Swift constant); null – none found. */
export function publicKeyInSwift(source) {
  const m = /static let publicKey = "([^"]*)"/.exec(source)
  return m ? m[1] : null
}

/** The Swift source with another public key in its constant. */
export function withPublicKey(source, raw) {
  if (publicKeyInSwift(source) == null) throw new Error('no publicKey constant in the Swift source')
  return source.replace(/static let publicKey = "[^"]*"/, `static let publicKey = "${raw}"`)
}

/** The exit codes of the signals a script ends by: 128 + the signal's number; SIGBREAK – Windows' Ctrl+Break (T4542). */
export const SIGNAL_EXIT = { SIGINT: 130, SIGHUP: 129, SIGTERM: 143, SIGBREAK: 149 }

/**
 * `step` (async; it writes `file`) with `file` put back to `before` unless `step` returns true (T4537): it returns false or throws, or the
 * process exits before it is done (`process.exit`, an uncaught error). A signal (Ctrl+C, Ctrl+Break, SIGTERM, a closed terminal) is only
 * noted (T4543) – no handler runs while synchronous code does, so nothing is done in its middle: `step` (its `gh` awaited, the event loop
 * free) asks `interrupted()`, and the caller ends the process with the `signal` returned. The listeners always go; a restore that fails is
 * said together with the step's own error (T4544). Returns `{ kept, signal }`.
 */
export async function restoringOnExit(file, before, step) {
  let armed = true
  let signal = null
  const restore = () => {
    if (!armed) return null
    armed = false
    try {
      writeFileSync(file, before)
      return null
    } catch (e) {
      return e
    }
  }
  const sayLost = (lost, failure) =>
    console.error(
      `Nie udało się przywrócić ${file}: ${lost.message}${failure ? ` (po błędzie kroku: ${failure.message})` : ''} – przywróć ręcznie: git checkout -- ${file}`
    )
  const onExit = () => {
    const lost = restore()
    if (lost) sayLost(lost, null)
  }
  const onSignal = (name) => {
    signal = signal ?? name
  }
  const names = Object.keys(SIGNAL_EXIT)
  process.on('exit', onExit)
  for (const name of names) process.on(name, onSignal)
  let kept = false
  let failure = null
  try {
    kept = (await step(() => signal)) === true
  } catch (e) {
    failure = e
  } finally {
    if (kept) armed = false
    const lost = restore()
    process.off('exit', onExit)
    for (const name of names) process.off(name, onSignal)
    if (lost) sayLost(lost, failure)
  }
  if (failure) throw failure
  return { kept, signal }
}

/**
 * What a `gh secret set` that ended so did (T4545): 'set'; 'failed' – it did not (not found, refused); 'unknown' – it ended by a signal,
 * or a signal came while it ran and it did not finish well: it may have set the secret before it ended.
 */
export function secretOutcome(r, interrupted) {
  if (r.error) return 'failed'
  if (r.status === 0 && !r.signal) return 'set'
  if (r.signal || r.status === null || interrupted) return 'unknown'
  return 'failed'
}

/** What to do when the secret's state is not known (T4545): the new constant stays – how to tell, and what to do in each case. */
export function unknownSecretText({ secret, file, signal, privateOut }) {
  return [
    `gh secret set ${secret} przerwany (${signal ?? 'bez kodu wyjścia'}) – nie wiadomo, czy sekret został ustawiony; nowy klucz publiczny zostaje w ${file}.`,
    `Sprawdź: gh secret list (kolumna UPDATED przy ${secret}).`,
    `Zmieniony przed chwilą – sekret i stała są parą, nic więcej nie trzeba.`,
    `Starszy – sekret ma poprzedni klucz: przywróć stałą (git checkout -- ${file}) albo ustaw nową parę: node scripts/phone-web-keys.mjs --write --gh-secret --rotate.`,
    ...(privateOut ? [`Klucz prywatny nowej pary: ${privateOut}.`] : [])
  ].join('\n')
}

function git(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${(r.stderr || '').trim()}`)
  return r.stdout
}

/**
 * The fingerprint of the native part at a revision (T4507): the tracked files of `ios/` and `capacitor.config.json` (their blobs – the same on
 * every system) and the versions of the Capacitor packages. Equal fingerprints – the same native app.
 */
export function nativeFingerprint(cwd, rev) {
  const tree = git(cwd, ['ls-tree', '-r', rev, '--', 'ios', 'capacitor.config.json'])
  const pkg = JSON.parse(git(cwd, ['show', `${rev}:package.json`]))
  const caps = Object.entries({ ...pkg.dependencies, ...pkg.devDependencies })
    .filter(([n]) => n.startsWith('@capacitor/'))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return sha256(`${tree}\n${JSON.stringify(caps)}`)
}

/**
 * The oldest native part a web app of `version` runs on (T4507): the oldest release `v<x.y.z>` (up to `version`) from which on every release
 * had the native part of HEAD; none such – `version` itself (the native part changed in it). Never set by hand – nothing to forget.
 */
export function minNative(cwd, version) {
  // A version the phone cannot compare would name no release at all (T4521).
  if (!isVersion(version)) throw new Error(`minNative: wersja ${JSON.stringify(version)} nie ma postaci x.y.z`)
  const head = nativeFingerprint(cwd, 'HEAD')
  const tags = git(cwd, ['tag', '-l', 'v*'])
    .split('\n')
    .map((t) => t.trim())
    .filter((t) => isVersion(t.slice(1)) && t.startsWith('v') && compareVersions(t.slice(1), version) <= 0)
    .sort((a, b) => compareVersions(b.slice(1), a.slice(1)))
  let min = version
  for (const tag of tags) {
    if (nativeFingerprint(cwd, tag) !== head) break
    min = tag.slice(1)
  }
  return min
}
