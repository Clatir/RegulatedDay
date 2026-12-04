// The phone's web package in CI (D833, T4512): the `ios` job zips `public/` and ships it in its artifact; `ios-release` signs it with the
// secret key and publishes it with its phone-web.json in v<version>, then phone-web.json at the fixed address (the release `altstore`) –
// never without the secret (the release of Windows and of the .ipa go on), never a package the phone would refuse. The step's own script
// is run against a fake `gh` (as tests/unit/altstore-source.test.ts does for the .ipa).
import { spawnSync } from 'node:child_process'
import { generateKeyPairSync } from 'node:crypto'
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { checkPackage, packDir, rawPublicKey } from '../../scripts/phone-web-lib.mjs'

const ci = readFileSync(join(process.cwd(), '.github', 'workflows', 'ci.yml'), 'utf8').replace(/\r\n/g, '\n')
const iosJob = ci.slice(ci.indexOf('\n  ios:'), ci.indexOf('\n  ios-release:'))
const releaseJob = ci.slice(ci.indexOf('\n  ios-release:'))
/** The shell script of a step (dedented). */
function stepScript(job: string, name: string): string {
  const lines = job.slice(job.indexOf(name)).split('\n')
  const at = lines.findIndex((l) => l.trim() === 'run: |')
  const out: string[] = []
  for (const l of lines.slice(at + 1)) {
    if (l.trim() && !l.startsWith('          ')) break
    out.push(l.slice(10))
  }
  return out.join('\n')
}
const webScript = stepScript(releaseJob, 'Phone web package (D833)')

describe('CI: paczka ekranów telefonu', () => {
  it('zadanie ios pakuje dokładnie public/ z .ipa (z wersją) i dołącza zip do artefaktu; testy Swift i scenariusz w symulatorze', () => {
    expect(iosJob).toContain('node scripts/phone-web.mjs pack ios/App/App/public dist/Regulated-Day-web.zip')
    expect(iosJob.indexOf('npx cap sync ios')).toBeLessThan(iosJob.indexOf('phone-web.mjs pack'))
    expect(iosJob).toMatch(/path: \|\n\s+dist\/Regulated-Day\.ipa\n\s+dist\/client-id-ok\n\s+dist\/Regulated-Day-web\.zip/)
    expect(iosJob).toContain('bash tests/ios/run.sh')
    expect(iosJob).toContain('bash tests/ios/web-update-e2e.sh "$RD_SIM_DEVICE"')
    // The simulator's build has the version of the .ipa (the update compares it).
    expect(iosJob).toMatch(/-sdk iphonesimulator[\s\S]*MARKETING_VERSION=/)
  })

  it('klucz prywatny tylko w kroku wydania (push na gałąź domyślną) – nigdy w zadaniach pull requestów', () => {
    const uses = ci.split('\n').filter((l) => l.includes('RD_PHONE_WEB_SIGNING_KEY') && l.includes('secrets.'))
    expect(uses).toEqual(['          RD_PHONE_WEB_SIGNING_KEY: ${{ secrets.RD_PHONE_WEB_SIGNING_KEY }}'])
    expect(releaseJob).toContain('secrets.RD_PHONE_WEB_SIGNING_KEY')
    // After the .ipa is attached; the history with tags for `minNative`.
    expect(releaseJob.indexOf('Attach to v<version>')).toBeLessThan(releaseJob.indexOf('Phone web package (D833)'))
    expect(releaseJob).toMatch(/actions\/checkout@v5\n\s+with:\n\s+fetch-depth: 0/)
  })

  it('krok paczki: zip, potem phone-web.json w v<wersja>, potem stały adres; nic z PC', () => {
    expect(webScript.length).toBeGreaterThan(300)
    const uploads = webScript.split('\n').filter((l) => l.includes('gh release upload')).map((l) => l.trim())
    expect(uploads).toEqual(['gh release upload "$tag" dist/Regulated-Day-web.zip --clobber', 'gh release upload "$tag" web/phone-web.json', 'gh release upload altstore web/phone-web.json --clobber'])
    expect(webScript).not.toMatch(/SHA256SUMS|Setup\.exe|Regulated-Day\.ipa|altstore\.json/)
  })
})

describe('krok „Phone web package” przeciw atrapie gh', () => {
  const VERSION = '9.9.9'
  const SHA = 'a'.repeat(40)
  const probe = spawnSync('bash', ['-c', 'echo "$BASH_VERSION"'], { encoding: 'utf8' })
  const hasBash = probe.status === 0 && /^\d/.test(probe.stdout)
  const itBash = it.skipIf(!hasBash)
  let root = ''
  let n = 0
  const FAKE_GH = `#!/usr/bin/env bash
S="$FAKE_STATE"
echo "gh $*" >> "$S/log"
args=("$@")
has() { for a in "\${args[@]}"; do [ "$a" = "$1" ] && return 0; done; return 1; }
case "$1 $2" in
  "release view")
    tag="$3"
    [ -f "$S/$tag.assets" ] || { echo "release not found" >&2; exit 1; }
    if has assets; then cat "$S/$tag.assets"; fi ;;
  "release upload")
    tag="$3"; clobber=0; has --clobber && clobber=1
    mkdir -p "$S/$tag.files"
    for f in "\${args[@]:3}"; do
      case "$f" in --*) continue;; esac
      name=$(basename "$f")
      if grep -qx "$name" "$S/$tag.assets" && [ "$clobber" = 0 ]; then echo "asset under the same name already exists: $name" >&2; exit 1; fi
      grep -qx "$name" "$S/$tag.assets" || echo "$name" >> "$S/$tag.assets"
      cp "$f" "$S/$tag.files/$name"
      echo "$tag $name" >> "$S/uploads"
    done ;;
  "release download")
    tag="$3"; name=""; dir="."
    for ((i = 0; i < \${#args[@]}; i++)); do
      [ "\${args[i]}" = -p ] && name="\${args[i+1]}"
      [ "\${args[i]}" = -D ] && dir="\${args[i+1]}"
    done
    mkdir -p "$dir"; cp "$S/$tag.files/$name" "$dir/$name" ;;
  api\\ *)
    echo "$FAKE_TAG_SHA" ;;
  *)
    echo "unexpected gh call: $*" >&2; exit 1 ;;
esac
`
  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'rd-phone-web-release-'))
  })
  afterAll(() => rmSync(root, { recursive: true, force: true }))

  const keys = () => {
    const { privateKey } = generateKeyPairSync('ed25519')
    return { raw: rawPublicKey(privateKey), secret: privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64') }
  }

  interface Setup {
    /** The key built into the app (the Swift constant). */
    appKey: string
    secret?: string
    /** Assets of v9.9.9 (undefined – no release). */
    release?: string[]
    /** phone-web.json at the fixed address lists this version (undefined – no release altstore, null – no file). */
    fixed?: string | null
    tagSha?: string
  }

  function run(setup: Setup) {
    const work = join(root, `w${n++}`)
    const state = join(work, '.state')
    const bin = join(work, '.bin')
    for (const d of ['dist', 'scripts', 'ios/App/App', '.state', '.bin']) mkdirSync(join(work, d), { recursive: true })
    writeFileSync(join(work, 'package.json'), JSON.stringify({ version: VERSION, dependencies: { '@capacitor/core': '8.5.2' } }))
    writeFileSync(join(work, 'ios/App/App/RdWebBundles.swift'), `enum RdWebKey {\n    static let publicKey = "${setup.appKey}"\n}\n`)
    for (const f of ['phone-web.mjs', 'phone-web-lib.mjs']) copyFileSync(join(process.cwd(), 'scripts', f), join(work, 'scripts', f))
    const git = (...args: string[]) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd: work, encoding: 'utf8' })
    writeFileSync(join(work, '.gitignore'), '.state/\n.bin/\ndist/\nweb/\nweb-current/\n')
    git('init', '-q')
    git('add', '-A')
    git('commit', '-q', '-m', 'c')
    git('tag', `v${VERSION}`)
    const app = join(work, '.public')
    mkdirSync(join(app, 'assets'), { recursive: true })
    writeFileSync(join(app, 'index.html'), '<!doctype html><div id="root"></div>')
    writeFileSync(join(app, 'assets', 'index.js'), 'console.log(1)\n'.repeat(100))
    writeFileSync(join(app, 'rd-web.json'), JSON.stringify({ version: VERSION }))
    writeFileSync(join(work, 'dist', 'Regulated-Day-web.zip'), packDir(app))
    writeFileSync(join(bin, 'gh'), FAKE_GH)
    chmodSync(join(bin, 'gh'), 0o755)
    if (setup.release) {
      writeFileSync(join(state, `v${VERSION}.assets`), setup.release.map((a) => `${a}\n`).join(''))
      mkdirSync(join(state, `v${VERSION}.files`))
      for (const a of setup.release) writeFileSync(join(state, `v${VERSION}.files`, a), a === 'phone-web.json' ? JSON.stringify({ version: VERSION }) : `${a}\n`)
    }
    if (setup.fixed !== undefined) {
      mkdirSync(join(state, 'altstore.files'))
      writeFileSync(join(state, 'altstore.assets'), `altstore.json\n${setup.fixed === null ? '' : 'phone-web.json\n'}`)
      if (setup.fixed !== null) writeFileSync(join(state, 'altstore.files', 'phone-web.json'), JSON.stringify({ version: setup.fixed }))
    }
    const env: Record<string, string | undefined> = {
      ...process.env,
      GH_TOKEN: 'x',
      GITHUB_REPOSITORY: 'Clatir/RegulatedDay',
      GITHUB_SHA: SHA,
      FAKE_STATE: state,
      FAKE_TAG_SHA: setup.tagSha ?? SHA,
      RD_PHONE_WEB_SIGNING_KEY: setup.secret ?? ''
    }
    const key = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH'
    env[key] = [bin, dirname(process.execPath), env[key]].join(delimiter)
    const r = spawnSync('bash', ['-eo', 'pipefail', '-c', webScript], { cwd: work, env, encoding: 'utf8' })
    const read = (f: string) => (existsSync(join(state, f)) ? readFileSync(join(state, f), 'utf8') : '')
    return {
      status: r.status,
      out: `${r.stdout}${r.stderr}`,
      uploads: read('uploads').split('\n').filter(Boolean),
      file: (tag: string, name: string) => readFileSync(join(state, `${tag}.files`, name))
    }
  }
  const PC = ['Regulated-Day-Setup.exe', 'Regulated-Day-manifest.json', 'SHA256SUMS.txt', 'SHA256SUMS-ipa.txt', 'Regulated-Day.ipa']

  itBash('bez sekretu: zielono, komunikat, nic nie publikuje', () => {
    const r = run({ appKey: keys().raw, release: PC, fixed: null })
    expect(r.status, r.out).toBe(0)
    expect(r.out).toContain('Brak sekretu RD_PHONE_WEB_SIGNING_KEY')
    expect(r.uploads).toEqual([])
  })

  itBash('z sekretem: zip, phone-web.json w v<wersja>, phone-web.json pod stałym adresem – podpisany kluczem aplikacji, reguły telefonu', () => {
    const k = keys()
    const r = run({ appKey: k.raw, secret: k.secret, release: PC, fixed: null })
    expect(r.status, r.out).toBe(0)
    expect(r.uploads).toEqual([`v${VERSION} Regulated-Day-web.zip`, `v${VERSION} phone-web.json`, 'altstore phone-web.json'])
    const m = JSON.parse(r.file(`v${VERSION}`, 'phone-web.json').toString('utf8'))
    expect(m).toMatchObject({ version: VERSION, minNative: VERSION, url: `https://github.com/Clatir/RegulatedDay/releases/download/v${VERSION}/Regulated-Day-web.zip` })
    expect(checkPackage(m, r.file(`v${VERSION}`, 'Regulated-Day-web.zip'), k.raw).length).toBe(3)
    expect(JSON.parse(r.file('altstore', 'phone-web.json').toString('utf8'))).toEqual(m)
  })

  itBash('klucz-zaślepka w aplikacji – zielono, nic; klucz sekretu nie do pary – czerwono, nic', () => {
    const k = keys()
    const off = run({ appKey: 'PLACEHOLDER', secret: k.secret, release: PC, fixed: null })
    expect(off.status, off.out).toBe(0)
    expect(off.out).toContain('klucz-zaślepkę')
    expect(off.uploads).toEqual([])
    const wrong = run({ appKey: keys().raw, secret: k.secret, release: PC, fixed: null })
    expect(wrong.status).not.toBe(0)
    expect(wrong.out).toContain('nie pasuje do klucza publicznego w aplikacji')
    expect(wrong.uploads).toEqual([])
  })

  itBash('brak wydania albo tag innego commitu – nic', () => {
    const k = keys()
    expect(run({ appKey: k.raw, secret: k.secret }).uploads).toEqual([])
    const other = run({ appKey: k.raw, secret: k.secret, release: PC, fixed: null, tagSha: 'b'.repeat(40) })
    expect(other.status, other.out).toBe(0)
    expect(other.uploads).toEqual([])
  })

  itBash('ponowienie: paczka już w v<wersja> – bez nowego podpisu, uzupełnia stały adres; nowszy pod stałym adresem zostaje', () => {
    const k = keys()
    const again = run({ appKey: k.raw, secret: k.secret, release: [...PC, 'Regulated-Day-web.zip', 'phone-web.json'], fixed: '9.9.8' })
    expect(again.status, again.out).toBe(0)
    expect(again.uploads).toEqual(['altstore phone-web.json'])
    const newer = run({ appKey: k.raw, secret: k.secret, release: [...PC, 'Regulated-Day-web.zip', 'phone-web.json'], fixed: '10.0.0' })
    expect(newer.status, newer.out).toBe(0)
    expect(newer.uploads).toEqual([])
  })
})
