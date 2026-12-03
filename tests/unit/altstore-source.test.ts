// The AltStore source of the phone's release (T4340): `scripts/altstore-source.mjs` and the CI job that attaches it.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const SCRIPT = join(process.cwd(), 'scripts', 'altstore-source.mjs')
let dir = ''
let ipa = ''

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'rd-altstore-'))
  ipa = join(dir, 'Regulated-Day.ipa')
  writeFileSync(ipa, Buffer.alloc(12345))
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

function run(...args: string[]) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' })
}

describe('altstore-source.mjs', () => {
  it('builds the source of Regulated Day from the version, the .ipa and the repository', () => {
    const r = run('1.48.0', ipa, 'Clatir/RegulatedDay')
    expect(r.status).toBe(0)
    const source = JSON.parse(r.stdout)
    expect(source.name).toBe('Regulated Day')
    expect(source.website).toBe('https://github.com/Clatir/RegulatedDay')
    expect(source.apps).toHaveLength(1)
    const app = source.apps[0]
    expect(app.name).toBe('Regulated Day')
    expect(app.bundleIdentifier).toBe('app.regulatedday.ios')
    expect(app.iconURL).toBe('https://raw.githubusercontent.com/Clatir/RegulatedDay/main/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png')
    expect(app.versions).toHaveLength(1)
    const v = app.versions[0]
    expect(v.version).toBe('1.48.0')
    expect(v.downloadURL).toBe('https://github.com/Clatir/RegulatedDay/releases/download/v1.48.0/Regulated-Day.ipa')
    expect(v.size).toBe(12345)
    // The sum of the .ipa in the source itself (T4344): AltStore checks the download against it.
    expect(v.sha256).toBe(createHash('sha256').update(Buffer.alloc(12345)).digest('hex'))
    expect(v.minOSVersion).toBe('16.0')
    expect(v.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    // Without notes: the version only.
    expect(v.localizedDescription).toBe('Regulated Day 1.48.0')
  })

  it('shows the notes of the version as plain text: Markdown marks gone, wrapped lines joined, list items kept', () => {
    const notes = join(dir, 'notes.md')
    writeFileSync(
      notes,
      ['Telefon: ten sam dzień na iPhonie,', 'z tym samym folderem.', '', '**Dziś**', '- Oś z `timerem` i [arkuszem](https://x.y/z) bloku,', '  przytrzymanie otwiera menu.', '- Szybki wpis.', ''].join('\r\n')
    )
    const r = run('1.48.0', ipa, 'Clatir/RegulatedDay', notes)
    expect(r.status).toBe(0)
    const text = JSON.parse(r.stdout).apps[0].versions[0].localizedDescription as string
    expect(text).toBe('Telefon: ten sam dzień na iPhonie, z tym samym folderem.\n\nDziś\n- Oś z timerem i arkuszem bloku, przytrzymanie otwiera menu.\n- Szybki wpis.')
  })

  it('falls back to the version line when the notes file is empty', () => {
    const notes = join(dir, 'empty.md')
    writeFileSync(notes, '\n  \n')
    const r = run('1.48.0', ipa, 'Clatir/RegulatedDay', notes)
    expect(r.status).toBe(0)
    expect(JSON.parse(r.stdout).apps[0].versions[0].localizedDescription).toBe('Regulated Day 1.48.0')
  })

  it('refuses missing arguments and a missing .ipa', () => {
    const none = run('1.48.0')
    expect(none.status).toBe(1)
    expect(none.stderr).toContain('użycie')
    const gone = run('1.48.0', join(dir, 'nie-ma.ipa'), 'Clatir/RegulatedDay')
    expect(gone.status).not.toBe(0)
  })
})


const ci = readFileSync(join(process.cwd(), '.github', 'workflows', 'ci.yml'), 'utf8').replace(/\r\n/g, '\n')
const iosJob = ci.slice(ci.indexOf('\n  ios:'), ci.indexOf('\n  ios-release:'))
const job = ci.slice(ci.indexOf('\n  ios-release:'))
/** The job without YAML comments (they may name what the job must not do). */
const code = job
  .split('\n')
  .filter((l) => !/^\s*#/.test(l))
  .join('\n')
/** The shell script of the step that attaches the .ipa (dedented). */
const attachScript = (() => {
  const lines = code.slice(code.indexOf('Attach to v<version>')).split('\n')
  const at = lines.findIndex((l) => l.trim() === 'run: |')
  const out: string[] = []
  for (const l of lines.slice(at + 1)) {
    if (l.trim() && !l.startsWith('          ')) break
    out.push(l.slice(10))
  }
  return out.join('\n')
})()

describe('the CI job ios-release', () => {
  it('runs on the default branch after the Windows release and the .ipa build', () => {
    expect(job).toMatch(/needs: \[windows, ios\]/)
    expect(job).toContain("github.event_name == 'push' && github.ref_name == github.event.repository.default_branch")
    expect(job).toContain('name: Regulated-Day-ipa-${{ github.sha }}')
  })

  it('never touches what the PC updates from: SHA256SUMS.txt and the installer assets stay as the Windows job left them (T4344)', () => {
    expect(attachScript.length).toBeGreaterThan(200)
    const uploads = attachScript.split('\n').filter((l) => l.includes('gh release upload'))
    expect(uploads.map((l) => l.trim())).toEqual([
      'gh release upload "$tag" dist/SHA256SUMS-ipa.txt --clobber',
      'gh release upload "$tag" dist/Regulated-Day.ipa',
      'gh release upload altstore dist/altstore.json --clobber'
    ])
    // The sums of the .ipa are a file of their own; nothing in the job reads, rewrites or names the PC's sums.
    expect(code).not.toContain('SHA256SUMS.txt')
    expect(code).not.toContain('Setup.exe')
    expect(code).not.toContain('manifest')
    // The .ipa is the last file of the release (the retry guard counts it complete only with its sums), the source follows it.
    const at = (s: string) => attachScript.indexOf(s)
    expect(at('dist/SHA256SUMS-ipa.txt --clobber')).toBeLessThan(at('gh release upload "$tag" dist/Regulated-Day.ipa'))
    expect(at('gh release upload "$tag" dist/Regulated-Day.ipa')).toBeLessThan(at('gh release upload altstore dist/altstore.json'))
    // The retry guard asks for the whole set, not the .ipa alone.
    expect(attachScript).toContain("grep -qx 'Regulated-Day.ipa'")
    expect(attachScript).toContain("grep -qx 'SHA256SUMS-ipa.txt'")
  })

  it('keeps the source at a fixed address in a release that is a prerelease, never the latest (T4345)', () => {
    expect(attachScript).toContain('gh release create altstore --prerelease --latest=false')
    expect(attachScript).toContain('node scripts/altstore-source.mjs "$version" dist/Regulated-Day.ipa "$GITHUB_REPOSITORY" notes.md > dist/altstore.json')
    // Only a newer (or first) version replaces it.
    expect(attachScript).toContain('sort -V')
  })

  it("takes the notes from the release's own text (T4348)", () => {
    expect(attachScript).toContain('gh release view "$tag" --json body -q .body > notes.md')
    expect(code).not.toContain('release-notes.mjs')
  })

  it('tells "release not found" from other errors of gh (T4347)', () => {
    expect(attachScript).toContain('release not found')
    expect(attachScript).toMatch(/exit 1/)
  })

  it('attaches only to the release whose tag is this commit (T4346)', () => {
    expect(attachScript).toContain('gh api "repos/$GITHUB_REPOSITORY/commits/$tag" -q .sha')
    expect(attachScript).toContain('"$GITHUB_SHA"')
  })

  it('a push to the default branch never cancels the run under way (its release, its .ipa); a pull request does (review TEL3, round 3)', () => {
    const top = ci.slice(ci.indexOf('\nconcurrency:'), ci.indexOf('\njobs:'))
    expect(top).toContain('group: ci-${{ github.ref }}')
    expect(top).toContain("cancel-in-progress: ${{ github.event_name == 'pull_request' }}")
    expect(top).not.toMatch(/cancel-in-progress: true/)
  })

  it('judges the Azure client id by the marker of the build, not by the variable of the moment (T4345)', () => {
    expect(code).not.toContain('vars.RD_CLIENT_ID')
    expect(code).not.toMatch(/$CLIENT_ID|CLIENT_ID:/)
    expect(attachScript).toContain('dist/client-id-ok')
    expect(attachScript).toContain('ustaw zmienną RD_CLIENT_ID i uruchom ponownie WSZYSTKIE zadania (Re-run all jobs)')
    // The `ios` job writes the marker where the build reads the variable, and ships it in the artifact.
    expect(iosJob).toContain('VITE_RD_CLIENT_ID: ${{ vars.RD_CLIENT_ID }}')
    expect(iosJob).toContain('echo ok > dist/client-id-ok')
    expect(iosJob).toContain('dist/client-id-ok')
    expect(iosJob).toContain('overwrite: true')
  })

  it("does not change what the PC's update reads: the Windows job publishes the installer, the manifest and the sums only", () => {
    const publish = ci.slice(ci.indexOf('Publish v<version>'), ci.indexOf("# The iPhone's app (D800, D801)"))
    expect(publish).toContain('dist/Regulated-Day-Setup.exe dist/Regulated-Day-manifest.json dist/SHA256SUMS.txt')
    expect(publish).not.toContain('.ipa')
  })
})

describe('the script of ios-release run against a fake gh', () => {
  const VERSION = '9.9.9'
  const SHA = 'a'.repeat(40)
  const probe = spawnSync('bash', ['-c', 'echo "$BASH_VERSION"'], { encoding: 'utf8' })
  const hasBash = probe.status === 0 && /^\d/.test(probe.stdout)
  let root = ''
  let n = 0
  const IPA = Buffer.alloc(777, 7)
  const FAKE_GH = `#!/usr/bin/env bash
S="$FAKE_STATE"
echo "gh $*" >> "$S/log"
args=("$@")
has() { for a in "\${args[@]}"; do [ "$a" = "$1" ] && return 0; done; return 1; }
case "$1 $2" in
  "release view")
    tag="$3"
    if [ -n "$FAKE_VIEW_ERROR" ]; then echo "HTTP 502: Bad Gateway" >&2; exit 1; fi
    [ -f "$S/$tag.assets" ] || { echo "release not found" >&2; exit 1; }
    if has assets; then cat "$S/$tag.assets"; fi
    if has body; then cat "$S/$tag.body" 2>/dev/null || true; fi ;;
  "release create")
    tag="$3"; : > "$S/$tag.assets"; mkdir -p "$S/$tag.files" ;;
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
    root = mkdtempSync(join(tmpdir(), 'rd-ios-release-'))
  })
  afterAll(() => rmSync(root, { recursive: true, force: true }))

  interface Setup {
    /** Assets of v9.9.9 already published by the Windows job (undefined = no release). */
    release?: string[]
    marker?: string
    tagSha?: string
    viewError?: boolean
    /** An existing source release: its altstore.json lists this version (undefined = no release, null = no file). */
    source?: string | null
    /** The .ipa already attached to v9.9.9 (a retry). */
    attached?: boolean
  }

  function attach(setup: Setup) {
    const work = join(root, `w${n++}`)
    const state = join(work, 'state')
    const bin = join(work, 'bin')
    mkdirSync(join(work, 'dist'), { recursive: true })
    mkdirSync(join(work, 'scripts'))
    mkdirSync(state)
    mkdirSync(bin)
    writeFileSync(join(work, 'package.json'), JSON.stringify({ version: VERSION }))
    copyFileSync(SCRIPT, join(work, 'scripts', 'altstore-source.mjs'))
    writeFileSync(join(work, 'dist', 'Regulated-Day.ipa'), IPA)
    writeFileSync(join(work, 'dist', 'client-id-ok'), `${setup.marker ?? 'ok'}\n`)
    writeFileSync(join(bin, 'gh'), FAKE_GH)
    chmodSync(join(bin, 'gh'), 0o755)
    const files = join(state, `v${VERSION}.files`)
    if (setup.release) {
      const assets = [...setup.release, ...(setup.attached ? ['SHA256SUMS-ipa.txt', 'Regulated-Day.ipa'] : [])]
      writeFileSync(join(state, `v${VERSION}.assets`), assets.map((a) => `${a}\n`).join(''))
      writeFileSync(join(state, `v${VERSION}.body`), 'Telefon: opis z wydania.\n')
      mkdirSync(files)
      for (const a of assets) writeFileSync(join(files, a), a === 'Regulated-Day.ipa' ? IPA : `${a}\n`)
    }
    if (setup.source !== undefined) {
      mkdirSync(join(state, 'altstore.files'))
      writeFileSync(join(state, 'altstore.assets'), setup.source === null ? '' : 'altstore.json\n')
      if (setup.source !== null) writeFileSync(join(state, 'altstore.files', 'altstore.json'), JSON.stringify({ apps: [{ versions: [{ version: setup.source }] }] }))
    }
    const env: Record<string, string | undefined> = {
      ...process.env,
      GH_TOKEN: 'x',
      GITHUB_REPOSITORY: 'Clatir/RegulatedDay',
      GITHUB_SHA: SHA,
      FAKE_STATE: state,
      FAKE_TAG_SHA: setup.tagSha ?? SHA,
      FAKE_VIEW_ERROR: setup.viewError ? '1' : ''
    }
    const key = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH'
    env[key] = [bin, dirname(process.execPath), env[key]].join(delimiter)
    const r = spawnSync('bash', ['-eo', 'pipefail', '-c', attachScript], { cwd: work, env, encoding: 'utf8' })
    const read = (f: string) => (existsSync(join(state, f)) ? readFileSync(join(state, f), 'utf8') : '')
    return {
      status: r.status,
      out: `${r.stdout}${r.stderr}`,
      uploads: read('uploads').split('\n').filter(Boolean),
      log: read('log'),
      assets: (tag: string) => read(`${tag}.assets`).split('\n').filter(Boolean),
      source: () => (existsSync(join(state, 'altstore.files', 'altstore.json')) ? JSON.parse(read('altstore.files/altstore.json')) : null)
    }
  }
  const PC = ['Regulated-Day-Setup.exe', 'Regulated-Day-manifest.json', 'SHA256SUMS.txt']
  const itBash = it.skipIf(!hasBash)

  itBash('attaches the sums of the .ipa, then the .ipa, then publishes the source; the PC assets are not touched', () => {
    const r = attach({ release: PC })
    expect(r.status, r.out).toBe(0)
    expect(r.uploads).toEqual([`v${VERSION} SHA256SUMS-ipa.txt`, `v${VERSION} Regulated-Day.ipa`, 'altstore altstore.json'])
    expect(r.assets(`v${VERSION}`)).toEqual([...PC, 'SHA256SUMS-ipa.txt', 'Regulated-Day.ipa'])
    expect(r.log).toContain('gh release create altstore --prerelease --latest=false')
    expect(r.log).not.toMatch(/release (create|upload) .*(Setup|manifest|SHA256SUMS\.txt)/)
    const v = r.source().apps[0].versions[0]
    expect(v.version).toBe(VERSION)
    expect(v.downloadURL).toBe(`https://github.com/Clatir/RegulatedDay/releases/download/v${VERSION}/Regulated-Day.ipa`)
    expect(v.sha256).toBe(createHash('sha256').update(IPA).digest('hex'))
    expect(v.localizedDescription).toBe('Telefon: opis z wydania.')
  })

  itBash('does nothing when there is no release of the version, and fails on any other error of gh', () => {
    const none = attach({})
    expect(none.status, none.out).toBe(0)
    expect(none.uploads).toEqual([])
    const broken = attach({ release: PC, viewError: true })
    expect(broken.status).not.toBe(0)
    expect(broken.uploads).toEqual([])
  })

  itBash('skips a release whose tag is another commit than the one built', () => {
    const r = attach({ release: PC, tagSha: 'b'.repeat(40), attached: true })
    expect(r.status, r.out).toBe(0)
    expect(r.uploads).toEqual([])
    expect(r.log).not.toContain('release create')
    // The release has its .ipa (the run of its own commit attached it): nothing to warn of.
    expect(r.out).not.toContain('::warning::')
  })

  itBash("warns when the tag's commit left its release without an .ipa: re-run that commit's run (review TEL3, round 3)", () => {
    const other = 'b'.repeat(40)
    const r = attach({ release: PC, tagSha: other })
    expect(r.status, r.out).toBe(0)
    expect(r.uploads).toEqual([])
    expect(r.out).toMatch(/::warning::.*nie ma pliku Regulated-Day\.ipa/)
    expect(r.out).toContain(`uruchom ponownie przebieg CI commita ${other}`)
  })

  itBash('refuses an .ipa built without the Azure client id (by the marker) and publishes nothing', () => {
    const r = attach({ release: PC, marker: 'no' })
    expect(r.status).toBe(1)
    expect(r.out).toContain('Re-run all jobs')
    expect(r.uploads).toEqual([])
  })

  itBash('a retry after a complete attach changes nothing; the source is rebuilt from the attached .ipa when it is missing', () => {
    const done = attach({ release: PC, attached: true, source: VERSION })
    expect(done.status, done.out).toBe(0)
    expect(done.uploads).toEqual([])
    const missed = attach({ release: PC, attached: true, source: null })
    expect(missed.status, missed.out).toBe(0)
    expect(missed.uploads).toEqual(['altstore altstore.json'])
    expect(missed.source().apps[0].versions[0].version).toBe(VERSION)
  })

  itBash('replaces an older source and leaves a newer one alone', () => {
    const older = attach({ release: PC, source: '9.9.8' })
    expect(older.status, older.out).toBe(0)
    expect(older.uploads.at(-1)).toBe('altstore altstore.json')
    expect(older.log).not.toContain('release create altstore')
    expect(older.source().apps[0].versions[0].version).toBe(VERSION)
    const newer = attach({ release: PC, source: '10.0.0' })
    expect(newer.status, newer.out).toBe(0)
    expect(newer.uploads.filter((u) => u.startsWith('altstore'))).toEqual([])
  })
})
