// Review R-1 / P-44-43 (T4460): the CI step "Build the .ipa" must fail when xcodebuild fails and when App.app has no executable.
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'

const ci = readFileSync(join(process.cwd(), '.github', 'workflows', 'ci.yml'), 'utf8').replace(/\r\n/g, '\n')
const iosJob = ci.slice(ci.indexOf('\n  ios:'), ci.indexOf('\n  ios-release:'))
/** The step "Build the .ipa" as YAML (up to the next step). */
const step = (() => {
  const from = iosJob.indexOf('- name: Build the .ipa')
  const next = iosJob.indexOf('\n      - ', from + 1)
  return iosJob.slice(from, next === -1 ? undefined : next)
})()
/** Its shell script, dedented; GitHub substitutes the expressions before bash sees them. */
const script = (() => {
  const lines = step.split('\n')
  const at = lines.findIndex((l) => l.trim() === 'run: |')
  const out: string[] = []
  for (const l of lines.slice(at + 1)) {
    if (l.trim() && !l.startsWith('          ')) break
    out.push(l.slice(10))
  }
  return out.join('\n').replace(/\$\{\{\s*github\.run_number\s*\}\}/g, '42')
})()
/** How GitHub Actions runs a step on macOS: no `shell:` = `bash -e {0}`, `shell: bash` = `bash --noprofile --norc -eo pipefail {0}`. */
const shellFlags = (() => {
  const m = step.match(/\n\s+shell:\s*(\S+)/)
  if (!m) return ['-e']
  if (m[1] === 'bash') return ['--noprofile', '--norc', '-eo', 'pipefail']
  throw new Error(`unexpected shell ${m[1]}`)
})()

const probe = spawnSync('bash', ['-c', 'echo "$BASH_VERSION"'], { encoding: 'utf8' })
const hasBash = probe.status === 0 && /^\d/.test(probe.stdout)
let work = ''
beforeAll(() => {
  work = mkdtempSync(join(tmpdir(), 'rd-ipa-step-'))
})
afterAll(() => rmSync(work, { recursive: true, force: true }))

// A Release build for the device that fails after the bundle folder is made (Info.plist and resources are written while
// Swift compiles; a failed compile or link leaves App.app without its executable).
const FAKE_XCODEBUILD = `#!/usr/bin/env bash
app=build/ios/Build/Products/Release-iphoneos/App.app
mkdir -p "$app/public"
echo '<plist/>' > "$app/Info.plist"
echo '<html></html>' > "$app/public/index.html"
echo "error: linker command failed with exit code 1"
echo "** BUILD FAILED **"
exit 65
`
const FAKE_ZIP = `#!/usr/bin/env bash
: > "$2"
`

/** Same fake, but "succeeding" (exit 0) – e.g. a pipe that hid the status, or a bundle with no executable (the step's own check must catch it). */
const FAKE_XCODEBUILD_NO_EXE = FAKE_XCODEBUILD.replace('exit 65', 'exit 0')
const FAKE_XCODEBUILD_WITH_EXE = `#!/usr/bin/env bash
app=build/ios/Build/Products/Release-iphoneos/App.app
mkdir -p "$app"
echo "#!/bin/sh" > "$app/App"
chmod +x "$app/App"
echo "** BUILD SUCCEEDED **"
`

function runStep(xcodebuild: string): { status: number | null; out: string } {
  const dir = mkdtempSync(join(work, 'run-'))
  const bin = join(dir, 'bin')
  mkdirSync(bin)
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: '9.9.9' }))
  writeFileSync(join(bin, 'xcodebuild'), xcodebuild)
  writeFileSync(join(bin, 'zip'), FAKE_ZIP)
  chmodSync(join(bin, 'xcodebuild'), 0o755)
  chmodSync(join(bin, 'zip'), 0o755)
  const env: Record<string, string | undefined> = { ...process.env }
  const key = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH'
  env[key] = [bin, dirname(process.execPath), env[key]].join(delimiter)
  const r = spawnSync('bash', [...shellFlags, '-c', script], { cwd: dir, env, encoding: 'utf8' })
  return { status: r.status, out: `${r.stdout}${r.stderr}${existsSync(join(dir, 'dist', 'Regulated-Day.ipa')) ? ' [ipa exists]' : ''}` }
}

it.skipIf(!hasBash)('the step builds with Release for the device', () => {
  expect(script).toContain('xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release')
})

it.skipIf(!hasBash)('a failing xcodebuild fails the step "Build the .ipa" and leaves no .ipa in dist/ (review R-1, T4460)', () => {
  const r = runStep(FAKE_XCODEBUILD)
  // The fake really ran and failed.
  expect(r.out).toContain('** BUILD FAILED **')
  expect(r.status, `the step passed despite "** BUILD FAILED **" (bash ${shellFlags.join(' ')}): ${r.out}`).not.toBe(0)
  expect(r.out).not.toContain('[ipa exists]')
})

it.skipIf(!hasBash)('a bundle without its executable fails the step even when xcodebuild reports success (review R-1, T4460)', () => {
  const r = runStep(FAKE_XCODEBUILD_NO_EXE)
  expect(r.status, `the step passed with App.app without App: ${r.out}`).not.toBe(0)
  expect(r.out).not.toContain('[ipa exists]')
})

it.skipIf(!hasBash)('a complete bundle passes and the .ipa is made', () => {
  const r = runStep(FAKE_XCODEBUILD_WITH_EXE)
  expect(r.status, r.out).toBe(0)
  expect(r.out).toContain('[ipa exists]')
})
