// The phone's web app for its own update (D833, T4500–T4513): the zip CI makes of `public/`, the rules the phone reads it by (the same as
// `RdZip` in ios/App/App/RdWebBundles.swift – its own tests in tests/ios), the signed manifest, `minNative` from the release tags, and the
// scripts of CI (`scripts/phone-web.mjs`) and of the keys (`scripts/phone-web-keys.mjs`).
import { spawnSync } from 'node:child_process'
import { generateKeyPairSync } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  checkPackage,
  compareVersions,
  makeManifest,
  minNative,
  packageUrl,
  packDir,
  privateKeyFrom,
  publicKeyInSwift,
  rawPublicKey,
  readZip,
  secretOutcome,
  signedMessage,
  unknownSecretText,
  unsafeName,
  verifyManifest,
  ZipError,
  zipFiles
} from '../../scripts/phone-web-lib.mjs'

const SCRIPT = join(process.cwd(), 'scripts', 'phone-web.mjs')
const KEYS = join(process.cwd(), 'scripts', 'phone-web-keys.mjs')
let root = ''
let n = 0
const fresh = (name: string) => {
  const dir = join(root, `${name}-${n++}`)
  mkdirSync(dir, { recursive: true })
  return dir
}
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-phone-web-'))
})
afterAll(() => rmSync(root, { recursive: true, force: true }))

const write = (dir: string, rel: string, data: string | Buffer) => {
  mkdirSync(dirname(join(dir, rel)), { recursive: true })
  writeFileSync(join(dir, rel), data)
}

/** A web app as the phone's build makes it (`rd-web.json` with its version). */
function webApp(version: string): string {
  const dir = fresh('public')
  write(dir, 'index.html', '<!doctype html><html><body><div id="root"></div><script type="module" src="./assets/index.js"></script></body></html>')
  write(dir, 'assets/index.js', `console.log('RD ${version}');\n`.repeat(200))
  write(dir, 'assets/font.woff2', Buffer.from(Array.from({ length: 3000 }, (_, i) => (i * 7919) % 256)))
  write(dir, 'cordova.js', '')
  write(dir, 'rd-web.json', JSON.stringify({ version }))
  return dir
}

const pair = () => {
  const { privateKey } = generateKeyPairSync('ed25519')
  return { privateKey, raw: rawPublicKey(privateKey) }
}
const REPO = 'Clatir/RegulatedDay'

describe('wersje', () => {
  it('porównuje x.y.z liczbowo; inne zapisy – null (aktualizacja ich nie zna)', () => {
    expect(compareVersions('1.50.0', '1.49.9')).toBe(1)
    expect(compareVersions('1.9.0', '1.10.0')).toBe(-1)
    expect(compareVersions('2.0.0', '2.0.0')).toBe(0)
    expect(compareVersions('1.50', '1.50.0')).toBeNull()
    expect(compareVersions('1.50.0-beta.1', '1.50.0')).toBeNull()
    expect(compareVersions('01.2.3', '1.2.3')).toBeNull()
  })
})

describe('zip paczki (zasady telefonu)', () => {
  it('ten sam folder – te same bajty; odczyt zwraca każdy plik bez zmian (także pusty i binarny)', () => {
    const dir = webApp('1.50.0')
    const a = packDir(dir)
    const b = packDir(dir)
    expect(a.equals(b)).toBe(true)
    const files = readZip(a)
    expect(files.map((f) => f.name)).toEqual(['assets/font.woff2', 'assets/index.js', 'cordova.js', 'index.html', 'rd-web.json'])
    for (const f of files) expect(f.data.equals(readFileSync(join(dir, f.name)))).toBe(true)
  })

  it.each([
    ['../evil.js', 'dot part'],
    ['assets/../../evil.js', 'dot part'],
    ['./index.html', 'dot part'],
    ['/etc/passwd', 'absolute'],
    ['C:/Windows/evil.js', 'forbidden character'],
    ['assets\\..\\..\\evil.js', 'forbidden character'],
    ['assets//index.js', 'empty part'],
    ['assets/', 'folder entry'],
    ['a\u0000b.js', 'forbidden character'],
    ['a\nb.js', 'forbidden character'],
    // T4517: names are ASCII – a combining mark after „/” (one character for Swift, two code points here) never hides a „..”; no Unicode
    // normalization or case mapping can make two names one file.
    ['../́x.js', 'not ASCII'],
    ['assets/́/../../evil.js', 'not ASCII'],
    ['a/b/c/żółć.txt', 'not ASCII'],
    ['é.txt', 'not ASCII']
  ])('path traversal: nazwa %j odrzucona (%s) – nic nie trafia poza folder', (name, why) => {
    expect(unsafeName(name)).toBe(why)
    const zip = zipFiles([
      { name: 'index.html', data: 'ok' },
      { name: 'x', rawName: name, data: 'zło' }
    ])
    expect(() => readZip(zip)).toThrow(ZipError)
    expect(() => readZip(zip)).toThrow(/unsafe name/)
  })

  it('bezpieczne nazwy przechodzą (podfoldery, kropki i spacje w nazwie, znaki ASCII)', () => {
    for (const name of ['index.html', 'assets/index-AbC123.js', '.well-known/x', 'a/b/c/plik ze spacja~1.txt', 'a/..b/c..']) expect(unsafeName(name)).toBeNull()
  })

  it('ta sama nazwa dwa razy (też inną wielkością liter) i plik w miejscu folderu – odrzucone', () => {
    expect(() => readZip(zipFiles([{ name: 'a.js', data: '1' }, { name: 'A.js', data: '2' }]))).toThrow(/repeated name/)
    expect(() => readZip(zipFiles([{ name: 'Assets/X.js', data: '1' }, { name: 'assets/x.JS', data: '2' }]))).toThrow(/repeated name/)
    // NFC and NFD of one name (one file on APFS) – never two entries: non-ASCII names are refused first (T4517).
    expect(() => readZip(zipFiles([{ name: 'x', rawName: 'é.txt', data: '1' }, { name: 'y', rawName: 'é.txt', data: '2' }]))).toThrow(/not ASCII/)
    expect(() => readZip(zipFiles([{ name: 'assets', data: '1' }, { name: 'assets/x.js', data: '2' }]))).toThrow(/file where a folder is/)
  })

  it('nazwa sprawdzana na bajtach z zipa, nie po dekodowaniu: BOM na początku (dekoder by go zgubił) i zły UTF-8 – „not ASCII” jak na telefonie (T4527)', () => {
    const bom = zipFiles([{ name: 'x', rawName: '﻿evil.js', data: 'zło' }])
    expect(() => readZip(bom)).toThrow(/unsafe name .*\(not ASCII\)/)
    // Twice the same name, once behind a BOM: never one file written over the other.
    expect(() => readZip(zipFiles([{ name: 'index.html', data: 'ok' }, { name: 'x', rawName: '﻿index.html', data: 'zło' }]))).toThrow(/not ASCII/)
    const broken = Buffer.from(zipFiles([{ name: 'ab.js', data: '1' }]))
    // The name's bytes in both headers: a lone continuation byte – no UTF-8.
    for (let i = 0; i + 5 <= broken.length; i++) if (broken.subarray(i, i + 5).toString('latin1') === 'ab.js') broken[i + 1] = 0x80
    expect(() => readZip(broken)).toThrow(/unsafe name .*\(not ASCII\)/)
  })

  it('zip spoza zasad – szyfrowanie, deskryptor, inna metoda, komentarz, śmieci na końcu, zmieniona treść – odrzucony', () => {
    const good = zipFiles([{ name: 'index.html', data: 'x'.repeat(500) }])
    expect(readZip(good)).toHaveLength(1)
    const cd = good.length - 22 - (46 + 'index.html'.length)
    const patch = (at: number, value: number, size: 2 | 4 = 2) => {
      const b = Buffer.from(good)
      if (size === 2) b.writeUInt16LE(value, at)
      else b.writeUInt32LE(value, at)
      return b
    }
    // The central entry's flags: encryption (bit 0), a data descriptor (bit 3).
    expect(() => readZip(patch(cd + 8, 0x0801))).toThrow(/flags/)
    expect(() => readZip(patch(cd + 8, 0x0808))).toThrow(/flags/)
    // Method 12 (bzip2) – not read.
    expect(() => readZip(patch(cd + 10, 12))).toThrow(/method/)
    // A comment after the end record; bytes after it.
    const withComment = Buffer.concat([patch(good.length - 2, 3), Buffer.from('abc')])
    expect(() => readZip(withComment)).toThrow(/no end record|comment/)
    expect(() => readZip(Buffer.concat([good, Buffer.from([0])]))).toThrow(ZipError)
    // One byte of the data changed: its CRC-32 (or the inflate) says so.
    const b = Buffer.from(good)
    b[40] = b[40]! ^ 0xff
    expect(() => readZip(b)).toThrow(ZipError)
  })
})

describe('podpis i skrót (manifest)', () => {
  const version = '1.50.0'
  let zip: Buffer
  let keys: ReturnType<typeof pair>
  beforeAll(() => {
    zip = packDir(webApp(version))
    keys = pair()
  })
  const manifest = () => makeManifest({ version, minNative: '1.49.0', url: packageUrl(REPO, version), zip }, keys.privateKey)

  it('dobra paczka: podpis, rozmiar i suma się zgadzają – pliki do rozpakowania', () => {
    const m = manifest()
    expect(m).toMatchObject({ format: 1, version, minNative: '1.49.0', url: `https://github.com/${REPO}/releases/download/v1.50.0/Regulated-Day-web.zip`, size: zip.length })
    expect(m.sha256).toMatch(/^[0-9a-f]{64}$/)
    expect(verifyManifest(m, keys.raw)).toBe(true)
    expect(checkPackage(m, zip, keys.raw).map((f) => f.name)).toContain('index.html')
  })

  it('podpis innym kluczem albo zmienione pole manifestu – zły podpis', () => {
    const m = manifest()
    expect(() => checkPackage(m, zip, pair().raw)).toThrow(/bad signature/)
    for (const changed of [{ version: '9.0.0' }, { minNative: '1.0.0' }, { url: 'https://example.com/x.zip' }, { sha256: '0'.repeat(64) }, { size: m.size + 1 }])
      expect(() => checkPackage({ ...m, ...changed }, zip, keys.raw)).toThrow(/bad signature/)
    // The signature covers every field the phone acts on – one text, one field per line.
    expect(signedMessage(m).toString()).toBe(`RD-PHONE-WEB 1\nversion=1.50.0\nminNative=1.49.0\nurl=${m.url}\nsize=${m.size}\nsha256=${m.sha256}\n`)
  })

  it('zmieniony zip (ten sam rozmiar) – suma się nie zgadza; zły rozmiar – odrzucony przed sumą', () => {
    const m = manifest()
    const changed = Buffer.from(zip)
    changed[100] = changed[100]! ^ 1
    expect(() => checkPackage(m, changed, keys.raw)).toThrow(/sum differs/)
    expect(() => checkPackage(m, Buffer.concat([zip, Buffer.from([0])]), keys.raw)).toThrow(/size/)
    expect(() => checkPackage(m, zip.subarray(0, zip.length - 1), keys.raw)).toThrow(/size/)
  })

  it('w paczce inna wersja niż podpisana albo brak index.html – odrzucona', () => {
    const other = packDir(webApp('1.49.0'))
    const m = makeManifest({ version, minNative: '1.49.0', url: packageUrl(REPO, version), zip: other }, keys.privateKey)
    expect(() => checkPackage(m, other, keys.raw)).toThrow(/rd-web.json says 1.49.0/)
    const bare = zipFiles([{ name: 'rd-web.json', data: JSON.stringify({ version }) }])
    expect(() => checkPackage(makeManifest({ version, minNative: '1.49.0', url: packageUrl(REPO, version), zip: bare }, keys.privateKey), bare, keys.raw)).toThrow(/no index.html/)
  })

  it('minNative nowsza niż wersja, adres bez https – manifest nie powstaje', () => {
    expect(() => makeManifest({ version, minNative: '1.51.0', url: packageUrl(REPO, version), zip }, keys.privateKey)).toThrow(/minNative/)
    expect(() => makeManifest({ version, minNative: '1.49.0', url: 'http://github.com/x.zip', zip }, keys.privateKey)).toThrow(/https/)
  })
})

/** A git repository in a temporary folder (the release tags of `minNative`). */
function repo() {
  const dir = fresh('repo')
  const run = (...args: string[]) => {
    const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8' })
    if (r.status !== 0) throw new Error(r.stderr)
    return r.stdout
  }
  run('init', '-q')
  const commit = (files: Record<string, string>, tag?: string) => {
    for (const [rel, text] of Object.entries(files)) write(dir, rel, text)
    run('add', '-A')
    run('commit', '-q', '-m', 'c')
    if (tag) run('tag', tag)
  }
  const pkg = (version: string, core = '8.5.2') => JSON.stringify({ version, dependencies: { '@capacitor/core': core, react: '19.0.0' } })
  return { dir, commit, pkg }
}

describe('minNative z tagów wydań (T4507)', () => {
  it('najstarsze wydanie, od którego natywna część jest taka jak teraz; zmiana w ios/ lub wersji Capacitor – ta wersja', () => {
    const r = repo()
    r.commit({ 'package.json': r.pkg('1.0.0'), 'ios/App/App/RdNative.swift': 'a', 'capacitor.config.json': '{}', 'src/a.ts': '1' }, 'v1.0.0')
    r.commit({ 'package.json': r.pkg('1.1.0'), 'src/a.ts': '2' }, 'v1.1.0')
    r.commit({ 'package.json': r.pkg('1.2.0'), 'src/a.ts': '3' })
    // Only the web app changed since 1.0.0.
    expect(minNative(r.dir, '1.2.0')).toBe('1.0.0')
    // A Swift file changed: the version being made is the oldest.
    r.commit({ 'package.json': r.pkg('1.3.0'), 'ios/App/App/RdNative.swift': 'b' })
    expect(minNative(r.dir, '1.3.0')).toBe('1.3.0')
    spawnSync('git', ['tag', 'v1.3.0'], { cwd: r.dir })
    r.commit({ 'package.json': r.pkg('1.4.0'), 'src/a.ts': '4' }, 'v1.4.0')
    expect(minNative(r.dir, '1.5.0')).toBe('1.3.0')
    // A Capacitor package's version, the config of Capacitor: native too.
    r.commit({ 'package.json': r.pkg('1.5.0', '8.6.0') })
    expect(minNative(r.dir, '1.5.0')).toBe('1.5.0')
  })

  it('wersja spoza x.y.z – błąd, nie minNative z niczego (T4521)', () => {
    const r = repo()
    r.commit({ 'package.json': r.pkg('1.0.0'), 'ios/x': 'a' }, 'v1.0.0')
    for (const v of ['1.0', '1.0.0-beta.1', '', 'v1.0.0']) expect(() => minNative(r.dir, v), v).toThrow(/x\.y\.z/)
  })

  it('tagi nowsze niż wersja i inne niż v<x.y.z> się nie liczą', () => {
    const r = repo()
    r.commit({ 'package.json': r.pkg('2.0.0'), 'ios/x': 'a' }, 'v2.0.0')
    r.commit({ 'package.json': r.pkg('2.1.0') }, 'altstore')
    spawnSync('git', ['tag', 'v9.0.0'], { cwd: r.dir })
    spawnSync('git', ['tag', 'v2.0.5-beta'], { cwd: r.dir })
    expect(minNative(r.dir, '2.1.0')).toBe('2.0.0')
  })
})

const SWIFT = (key: string) => `import Foundation\nenum RdWebKey {\n    static let publicKey = "${key}" // the phone's key\n}\n`

function node(script: string, args: string[], cwd: string, env: Record<string, string> = {}) {
  const r = spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8', env: { ...process.env, RD_PHONE_WEB_SIGNING_KEY: '', ...env } })
  return { status: r.status, out: `${r.stdout}${r.stderr}` }
}

describe('scripts/phone-web.mjs (kroki CI)', () => {
  /** A tree of the repository at a release: the Swift key, a tag of the version, the zip of `public/`. */
  function tree(key: string, version = '1.50.0') {
    const r = repo()
    r.commit({ 'package.json': r.pkg(version), 'ios/App/App/RdWebBundles.swift': SWIFT(key), 'capacitor.config.json': '{}' }, `v${version}`)
    const zip = join(r.dir, 'web.zip')
    expect(node(SCRIPT, ['pack', webApp(version), zip, version], r.dir).status).toBe(0)
    return { dir: r.dir, zip }
  }

  it('pack: folder bez index.html albo z inną wersją w rd-web.json – błąd; dobry – zip czytelny regułami telefonu', () => {
    const dir = fresh('empty')
    write(dir, 'a.txt', 'x')
    const out = join(root, 'bad.zip')
    expect(node(SCRIPT, ['pack', dir, out, '1.50.0'], root).status).toBe(1)
    const other = node(SCRIPT, ['pack', webApp('1.49.0'), out, '1.50.0'], root)
    expect(other.status).toBe(1)
    expect(other.out).toContain('rd-web.json podaje wersję 1.49.0')
    expect(existsSync(out)).toBe(false)
    const t = tree('PLACEHOLDER')
    expect(readZip(readFileSync(t.zip)).length).toBe(5)
  })

  it('sign: bez sekretu i przy kluczu-zaślepce w aplikacji – kod 3, komunikat, nic nie powstaje', () => {
    const keys = pair()
    const t = tree(keys.raw)
    const out = join(t.dir, 'phone-web.json')
    const none = node(SCRIPT, ['sign', '1.50.0', t.zip, REPO, out], t.dir)
    expect(none.status).toBe(3)
    expect(none.out).toContain('Brak sekretu RD_PHONE_WEB_SIGNING_KEY')
    const placeholder = tree('PLACEHOLDER')
    const secret = keys.privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64')
    const off = node(SCRIPT, ['sign', '1.50.0', placeholder.zip, REPO, out], placeholder.dir, { RD_PHONE_WEB_SIGNING_KEY: secret })
    expect(off.status).toBe(3)
    expect(off.out).toContain('klucz-zaślepkę')
    expect(existsSync(out)).toBe(false)
  })

  it('sign: klucz z sekretu nie pasuje do klucza w aplikacji – czerwono, nic nie powstaje', () => {
    const t = tree(pair().raw)
    const out = join(t.dir, 'phone-web.json')
    const other = pair().privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64')
    const r = node(SCRIPT, ['sign', '1.50.0', t.zip, REPO, out], t.dir, { RD_PHONE_WEB_SIGNING_KEY: other })
    expect(r.status).toBe(1)
    expect(r.out).toContain('nie pasuje do klucza publicznego w aplikacji')
    expect(existsSync(out)).toBe(false)
  })

  it('sign: manifest z wersją, minNative z tagów, adresem zipa, rozmiarem, sumą i podpisem; verify – reguły telefonu', () => {
    const keys = pair()
    const t = tree(keys.raw)
    const out = join(t.dir, 'phone-web.json')
    const secret = keys.privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64')
    const r = node(SCRIPT, ['sign', '1.50.0', t.zip, REPO, out], t.dir, { RD_PHONE_WEB_SIGNING_KEY: secret })
    expect(r.status, r.out).toBe(0)
    const m = JSON.parse(readFileSync(out, 'utf8'))
    const zip = readFileSync(t.zip)
    expect(m).toMatchObject({ format: 1, version: '1.50.0', minNative: '1.50.0', url: packageUrl(REPO, '1.50.0'), size: zip.length })
    expect(verifyManifest(m, keys.raw)).toBe(true)
    expect(node(SCRIPT, ['verify', out, t.zip], t.dir).status).toBe(0)
    const changed = Buffer.from(zip)
    changed[60] = changed[60]! ^ 1
    writeFileSync(t.zip, changed)
    const bad = node(SCRIPT, ['verify', out, t.zip], t.dir)
    expect(bad.status).toBe(1)
    expect(bad.out).toContain('sum differs')
  })
})

describe('scripts/phone-web-keys.mjs (para kluczy)', () => {
  it('--write --private-out: klucz publiczny w stałej Swift, prywatny – w pliku poza repozytorium, para pasuje; prywatny nie jest wypisany', () => {
    const dir = fresh('keys')
    write(dir, 'ios/App/App/RdWebBundles.swift', SWIFT('PLACEHOLDER'))
    const file = join(fresh('outside'), 'rd-web-key.txt')
    const r = node(KEYS, ['--write', '--private-out', file], dir)
    expect(r.status, r.out).toBe(0)
    const raw = publicKeyInSwift(readFileSync(join(dir, 'ios/App/App/RdWebBundles.swift'), 'utf8'))
    expect(raw).not.toBe('PLACEHOLDER')
    const privateText = readFileSync(file, 'utf8').trim()
    expect(rawPublicKey(privateKeyFrom(privateText))).toBe(raw)
    expect(r.out).toContain(`Klucz publiczny: ${raw}`)
    expect(r.out).not.toContain(privateText)
  })

  // T4520: never run against an older script – it would call the real `gh secret set`; the environment below gives gh no token nor PATH.
  it('--gh-secret bez --write – odmowa (sekret bez klucza w aplikacji to paczki, których żaden telefon nie przyjmie); nic nie jest ustawiane', () => {
    const dir = fresh('keys')
    write(dir, 'ios/App/App/RdWebBundles.swift', SWIFT('PLACEHOLDER'))
    const r = node(KEYS, ['--gh-secret'], dir, { GH_TOKEN: 'nie-token', GH_REPO: 'example/example', PATH: '', Path: '' })
    expect(r.status).toBe(1)
    expect(r.out).toContain('Bez --write')
    expect(r.out).not.toContain('Sekret')
  })

  it('każda nowa para tylko z --write: --private-out i --print-private bez niego – odmowa, nic nie powstaje (T4530)', () => {
    const dir = fresh('keys')
    write(dir, 'ios/App/App/RdWebBundles.swift', SWIFT('PLACEHOLDER'))
    const file = join(fresh('outside'), 'k.txt')
    const out = node(KEYS, ['--private-out', file], dir)
    expect(out.status).toBe(1)
    expect(out.out).toContain('--write')
    expect(existsSync(file)).toBe(false)
    const printed = node(KEYS, ['--print-private'], dir)
    expect(printed.status).toBe(1)
    expect(printed.out).not.toContain('Klucz prywatny (do sekretu')
  })

  // gh is never reachable here (no PATH, no token): the order is read from what the script says and leaves (T4530).
  it('najpierw stała Swift (zapisana i sprawdzona), dopiero potem sekret: brak pliku Swift – gh nie jest wołany; gh zawodzi – stała wraca', () => {
    const noGh = { GH_TOKEN: 'nie-token', GH_REPO: 'example/example', PATH: '', Path: '' }
    const empty = fresh('keys')
    const missing = node(KEYS, ['--write', '--gh-secret'], empty, noGh)
    expect(missing.status).toBe(1)
    expect(missing.out).toContain('RdWebBundles.swift')
    expect(missing.out).not.toContain('gh secret set')
    const dir = fresh('keys')
    write(dir, 'ios/App/App/RdWebBundles.swift', SWIFT('PLACEHOLDER'))
    const failed = node(KEYS, ['--write', '--gh-secret'], dir, noGh)
    expect(failed.status).toBe(1)
    expect(failed.out).toContain('gh secret set')
    expect(failed.out).toContain('przywrócony')
    expect(readFileSync(join(dir, 'ios/App/App/RdWebBundles.swift'), 'utf8')).toBe(SWIFT('PLACEHOLDER'))
  })

  // T4537, T4543: the constant is written before `gh` runs – the step's end decides: kept only when it went well; an exception or
  // `process.exit` in between puts it back; a signal is only noted (no handler runs in synchronous code) and the step goes on to its end.
  // Each way in a child process of its own – never a real `gh`.
  const LIB = pathToFileURL(join(process.cwd(), 'scripts', 'phone-web-lib.mjs')).href
  /** A child that runs `restoringOnExit` on a file of its own: `body` – the step's code after it wrote „AFTER”. */
  function restoreChild(body: string, after = '') {
    const dir = fresh('restore')
    const file = join(dir, 'RdWebBundles.swift')
    writeFileSync(file, 'BEFORE')
    const child = join(dir, 'child.mjs')
    writeFileSync(
      child,
      [
        "import { writeFileSync, rmSync } from 'node:fs'",
        "import { spawn } from 'node:child_process'",
        "import { dirname } from 'node:path'",
        `import { restoringOnExit, SIGNAL_EXIT } from ${JSON.stringify(LIB)}`,
        `const file = ${JSON.stringify(file)}`,
        "const done = await restoringOnExit(file, 'BEFORE', async (interrupted) => {",
        "  writeFileSync(file, 'AFTER')",
        body,
        '})',
        "console.log('done', done.kept, done.signal, process.listenerCount('SIGINT'), process.listenerCount('exit'))",
        after,
        'if (done.signal) process.exit(SIGNAL_EXIT[done.signal])'
      ].join('\n')
    )
    return { dir, file, child }
  }
  const runChild = (child: string) => {
    const r = spawnSync(process.execPath, [child], { encoding: 'utf8' })
    return { status: r.status, out: r.stdout, err: r.stderr }
  }

  it.each([
    ['wyjątek', "  throw new Error('gh padł')", 1],
    ['process.exit', '  process.exit(1)', 1],
    ['krok nieudany', '  return false', 0]
  ])('stała Swift wraca, gdy krok się nie udał albo proces kończy się przed jego końcem: %s', (_name, body, code) => {
    const c = restoreChild(body)
    expect(runChild(c.child).status).toBe(code)
    expect(readFileSync(c.file, 'utf8')).toBe('BEFORE')
  })

  it('krok udany – stała zostaje, a późniejsze wyjście już jej nie rusza; nasłuch zdjęty', () => {
    const c = restoreChild('  return true', 'process.exitCode = 3')
    const r = runChild(c.child)
    expect(r.status).toBe(3)
    expect(r.out).toContain('done true null 0 0')
    expect(readFileSync(c.file, 'utf8')).toBe('AFTER')
  })

  // A signal comes as the event loop delivers it – here between two awaits of the step (as while `gh` runs).
  it.each([
    ['Ctrl+C', 'SIGINT', 130],
    ['Ctrl+Break (Windows, T4542)', 'SIGBREAK', 149],
    ['zamknięty terminal', 'SIGHUP', 129],
    ['SIGTERM', 'SIGTERM', 143]
  ])('sygnał w trakcie kroku (%s) – tylko zapamiętany: krok dochodzi do końca, potem stała wraca i proces kończy się kodem sygnału', (_name, signal, code) => {
    const c = restoreChild(
      [
        `  setTimeout(() => process.emit(${JSON.stringify(signal)}, ${JSON.stringify(signal)}), 0)`,
        '  await new Promise((r) => setTimeout(r, 50))',
        "  writeFileSync(file + '.end', String(interrupted()))",
        '  return !interrupted()'
      ].join('\n')
    )
    const r = runChild(c.child)
    expect(r.status).toBe(code)
    expect(readFileSync(`${c.file}.end`, 'utf8')).toBe(signal)
    expect(readFileSync(c.file, 'utf8')).toBe('BEFORE')
  })

  // A real signal to the child (POSIX; on Windows a signal sent to a process ends it at once – CI on Linux checks it).
  it.skipIf(process.platform === 'win32')('prawdziwy SIGINT, gdy krok czeka na proces (jak na gh) – stała wraca po jego końcu, kod 130', async () => {
    const c = restoreChild(
      [
        "  const sleeper = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 1500)'], { stdio: 'ignore' })",
        "  console.log('ready')",
        "  await new Promise((r) => sleeper.on('close', r))",
        '  return !interrupted()'
      ].join('\n')
    )
    const { spawn } = await import('node:child_process')
    const child = spawn(process.execPath, [c.child], { stdio: ['ignore', 'pipe', 'pipe'] })
    let out = ''
    child.stdout.on('data', (d) => {
      out += String(d)
      if (out.includes('ready')) child.kill('SIGINT')
    })
    const status = await new Promise<number | null>((r) => child.on('close', (code) => r(code)))
    expect(status).toBe(130)
    expect(out).toContain('done false SIGINT 0 0')
    expect(readFileSync(c.file, 'utf8')).toBe('BEFORE')
  })

  it('przywrócenie się nie udało – oba błędy wypisane, nasłuch zawsze zdjęty (T4544)', () => {
    const failing = restoreChild(['  rmSync(dirname(file), { recursive: true, force: true })', "  throw new Error('gh padł')"].join('\n'))
    const r = runChild(failing.child)
    expect(r.status).toBe(1)
    expect(r.err).toContain('Nie udało się przywrócić')
    expect(r.err).toContain('gh padł')
    const quiet = restoreChild(['  rmSync(dirname(file), { recursive: true, force: true })', '  return false'].join('\n'))
    const q = runChild(quiet.child)
    expect(q.err).toContain('Nie udało się przywrócić')
    expect(q.out).toContain('done false null 0 0')
  })

  it('wynik gh secret set: ustawiony, nieudany, nieznany (przerwany sygnałem) – nieznanego nie przywraca się po cichu (T4545)', () => {
    expect(secretOutcome({ status: 0, signal: null, error: null }, false)).toBe('set')
    expect(secretOutcome({ status: 0, signal: null, error: null }, true)).toBe('set')
    expect(secretOutcome({ status: 1, signal: null, error: null }, false)).toBe('failed')
    expect(secretOutcome({ status: null, signal: null, error: new Error('spawn gh ENOENT') }, true)).toBe('failed')
    expect(secretOutcome({ status: null, signal: 'SIGINT', error: null }, false)).toBe('unknown')
    expect(secretOutcome({ status: null, signal: null, error: null }, false)).toBe('unknown')
    // Windows: Ctrl+C ends gh with an exit code, Node noted the signal.
    expect(secretOutcome({ status: 3221225786, signal: null, error: null }, true)).toBe('unknown')
    const text = unknownSecretText({ secret: 'RD_PHONE_WEB_SIGNING_KEY', file: 'ios/App/App/RdWebBundles.swift', signal: 'SIGINT', privateOut: '/poza/k.txt' })
    expect(text).toContain('nie wiadomo, czy sekret został ustawiony')
    expect(text).toContain('gh secret list')
    expect(text).toContain('git checkout -- ios/App/App/RdWebBundles.swift')
    expect(text).toContain('--write --gh-secret --rotate')
    expect(text).toContain('/poza/k.txt')
  })

  it('w aplikacji jest już klucz: nowa para tylko z --rotate (telefony z poprzednim kluczem przestają przyjmować paczki)', () => {
    const dir = fresh('keys')
    const old = pair().raw
    write(dir, 'ios/App/App/RdWebBundles.swift', SWIFT(old))
    const outside = fresh('outside')
    const refused = node(KEYS, ['--write', '--private-out', join(outside, 'a.txt')], dir)
    expect(refused.status).toBe(1)
    expect(refused.out).toContain('--rotate')
    expect(existsSync(join(outside, 'a.txt'))).toBe(false)
    expect(publicKeyInSwift(readFileSync(join(dir, 'ios/App/App/RdWebBundles.swift'), 'utf8'))).toBe(old)
    const rotated = node(KEYS, ['--write', '--rotate', '--private-out', join(outside, 'b.txt')], dir)
    expect(rotated.status, rotated.out).toBe(0)
    expect(publicKeyInSwift(readFileSync(join(dir, 'ios/App/App/RdWebBundles.swift'), 'utf8'))).not.toBe(old)
  })

  it('bez miejsca na klucz prywatny albo z miejscem w repozytorium – odmowa, stała bez zmian', () => {
    const dir = fresh('keys')
    write(dir, 'ios/App/App/RdWebBundles.swift', SWIFT('PLACEHOLDER'))
    expect(node(KEYS, ['--write'], dir).status).toBe(1)
    const inside = node(KEYS, ['--write', '--private-out', join(dir, 'key.txt')], dir)
    expect(inside.status).toBe(1)
    expect(inside.out).toContain('leży w repozytorium')
    expect(existsSync(join(dir, 'key.txt'))).toBe(false)
    expect(publicKeyInSwift(readFileSync(join(dir, 'ios/App/App/RdWebBundles.swift'), 'utf8'))).toBe('PLACEHOLDER')
  })
})
