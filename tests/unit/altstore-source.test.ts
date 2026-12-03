// The AltStore source of the phone's release (T4340): `scripts/altstore-source.mjs` and the CI job that attaches it.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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

  it('refuses missing arguments and a missing .ipa', () => {
    const none = run('1.48.0')
    expect(none.status).toBe(1)
    expect(none.stderr).toContain('użycie')
    const gone = run('1.48.0', join(dir, 'nie-ma.ipa'), 'Clatir/RegulatedDay')
    expect(gone.status).not.toBe(0)
  })
})

describe('the CI job ios-release', () => {
  const ci = readFileSync(join(process.cwd(), '.github', 'workflows', 'ci.yml'), 'utf8').replace(/\r\n/g, '\n')
  const job = ci.slice(ci.indexOf('\n  ios-release:'))

  it('runs on the default branch after the Windows release and the .ipa build', () => {
    expect(job).toMatch(/needs: \[windows, ios\]/)
    expect(job).toContain("github.event_name == 'push' && github.ref_name == github.event.repository.default_branch")
    expect(job).toContain('name: Regulated-Day-ipa-${{ github.sha }}')
  })

  it('attaches the .ipa, the source and the sums to the release of the Windows job, once', () => {
    expect(job).toContain('gh release upload "v$version" dist/Regulated-Day.ipa dist/altstore.json dist/SHA256SUMS.txt --clobber')
    expect(job).toContain("grep -qx 'Regulated-Day.ipa'")
    expect(job).toContain('node scripts/altstore-source.mjs "$version" dist/Regulated-Day.ipa "$GITHUB_REPOSITORY" notes.md > dist/altstore.json')
    // The sums are those of the Windows job with the .ipa added (it is never in the PC's manifest).
    expect(job).toContain('gh release download "v$version" -p SHA256SUMS.txt')
    expect(job).toContain('sha256sum Regulated-Day.ipa >> SHA256SUMS.txt')
  })

  it('refuses an .ipa built without the Azure client id', () => {
    expect(job).toContain('CLIENT_ID: ${{ vars.RD_CLIENT_ID }}')
    expect(job).toMatch(/exit 1/)
  })

  it("does not change what the PC's update reads: the Windows job publishes the installer, the manifest and the sums only", () => {
    const publish = ci.slice(ci.indexOf('Publish v<version>'), ci.indexOf("# The iPhone's app (D800, D801)"))
    expect(publish).toContain('dist/Regulated-Day-Setup.exe dist/Regulated-Day-manifest.json dist/SHA256SUMS.txt')
    expect(publish).not.toContain('.ipa')
  })
})
