// The native side of the phone's own update (D833) as far as Windows and Linux can see it (its Swift is built and tested only on CI's Mac –
// tests/ios): the files are in the Xcode project, the plugin's methods are the web app's, the test key of the simulator is read only by a
// Debug build, the signed text is the scripts' one, and the fixtures of the Swift tests break the scripts' rules as they should.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkPackage, PLACEHOLDER_KEY, publicKeyInSwift, readZip, SWIFT_KEY_FILE } from '../../scripts/phone-web-lib.mjs'

const root = process.cwd()
const app = join(root, 'ios', 'App', 'App')
const src = (f: string) => readFileSync(join(app, f), 'utf8')
const pbx = readFileSync(join(root, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj'), 'utf8')

describe('część natywna aktualizacji telefonu', () => {
  it('każdy plik Swift aplikacji jest w projekcie Xcode (w fazie Sources)', () => {
    const swift = readdirSync(app).filter((f) => f.endsWith('.swift'))
    expect(swift).toEqual(expect.arrayContaining(['RdNative.swift', 'RdWebState.swift', 'RdWebBundles.swift']))
    const sources = pbx.slice(pbx.indexOf('/* Begin PBXSourcesBuildPhase section */'), pbx.indexOf('/* End PBXSourcesBuildPhase section */'))
    for (const f of swift) {
      expect(sources, f).toContain(`/* ${f} in Sources */`)
      expect(pbx, f).toMatch(new RegExp(`isa = PBXFileReference; lastKnownFileType = sourcecode\\.swift; path = ${f.replace('.', '\\.')};`))
    }
  })

  it('metody wtyczki RdNative w Swift = metody w native.ts (aktualizacja: webState, webCheck, webInstall, webBoot, webSetAuto)', () => {
    const swift = src('RdNative.swift')
    const declared = [...swift.matchAll(/CAPPluginMethod\(name: "(\w+)"/g)].map((m) => m[1]).sort()
    const ts = readFileSync(join(root, 'src', 'mobile', 'native.ts'), 'utf8')
    const iface = ts.slice(ts.indexOf('export interface RdNativePlugin'), ts.indexOf('\n}', ts.indexOf('export interface RdNativePlugin')))
    const used = [...iface.matchAll(/^ {2}(\w+)\(/gm)].map((m) => m[1]).sort()
    expect(declared).toEqual(used)
    for (const name of ['webState', 'webCheck', 'webInstall', 'webBoot', 'webSetAuto']) expect(swift).toContain(`@objc func ${name}(_ call: CAPPluginCall)`)
  })

  it('klucz i źródło testowe symulatora czyta tylko build Debug; build Release nie ma DEBUG', () => {
    const bundles = src('RdWebBundles.swift')
    const debug = bundles.slice(bundles.indexOf('#if DEBUG'), bundles.indexOf('#endif'))
    for (const name of ['RD_WEB_TEST_KEY', 'RD_WEB_TEST_SOURCE', 'RD_WEB_TEST_WATCHDOG']) {
      expect(debug).toContain(name)
      expect(bundles.split(name).length - 1).toBe(1)
    }
    // Every Release configuration (the project's and the app's): no DEBUG condition, no -DDEBUG flag.
    const blocks = pbx.split('isa = XCBuildConfiguration;').slice(1).map((b) => b.slice(0, b.indexOf('};\n\t\t') + 1))
    const releases = blocks.filter((b) => /name = Release;/.test(pbx.slice(pbx.indexOf(b), pbx.indexOf(b) + b.length + 200)))
    expect(releases.length).toBeGreaterThanOrEqual(2)
    for (const b of releases) {
      expect(b).not.toMatch(/SWIFT_ACTIVE_COMPILATION_CONDITIONS = DEBUG|-DDEBUG|"DEBUG=1"/)
    }
  })

  it('podpisywany tekst w Swift = tekst skryptów; klucz w aplikacji czytelny dla skryptów (dziś zaślepka – aktualizacja wyłączona)', () => {
    const bundles = src('RdWebBundles.swift')
    expect(bundles).toContain('"RD-PHONE-WEB 1\\nversion=\\(version)\\nminNative=\\(minNative)\\nurl=\\(url)\\nsize=\\(size)\\nsha256=\\(sha256)\\n"')
    const key = publicKeyInSwift(readFileSync(join(root, SWIFT_KEY_FILE), 'utf8'))
    expect(key).not.toBeNull()
    if (key !== PLACEHOLDER_KEY) expect(Buffer.from(key!, 'base64')).toHaveLength(32)
    expect(bundles).toContain('static let manifest = "https://github.com/Clatir/RegulatedDay/releases/download/altstore/phone-web.json"')
  })

  it('zipy testów Swift: dobry przechodzi regułami skryptów, każdy zły jest odrzucony', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rd-ios-fixtures-'))
    try {
      const r = spawnSync(process.execPath, [join(root, 'tests', 'ios', 'make-fixtures.mjs'), dir], { encoding: 'utf8' })
      expect(r.status, r.stderr).toBe(0)
      const read = (f: string) => readFileSync(join(dir, f))
      const key = read('public-key.txt').toString('utf8').trim()
      expect(checkPackage(JSON.parse(read('phone-web.json').toString('utf8')), read('good.zip'), key)).toHaveLength(6)
      expect(() => checkPackage(JSON.parse(read('phone-web-tampered.json').toString('utf8')), read('good.zip'), key)).toThrow(/bad signature/)
      expect(() => checkPackage(JSON.parse(read('phone-web-other-key.json').toString('utf8')), read('good.zip'), key)).toThrow(/bad signature/)
      const evil = JSON.parse(read('evil.json').toString('utf8')) as string[]
      expect(evil.length).toBeGreaterThanOrEqual(15)
      for (const f of evil) expect(() => readZip(read(f)), f).toThrow()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
