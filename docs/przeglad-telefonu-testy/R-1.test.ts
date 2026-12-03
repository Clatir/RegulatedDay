// Docelowy katalog: tests/unit/ (np. tests/unit/ios-ipa-step.test.ts albo nowy przypadek w tests/unit/altstore-source.test.ts).
// Uruchomienie (PowerShell; bash z Git for Windows musi być w PATH, inaczej test jest pomijany):
//   $env:Path = "C:\Program Files\nodejs;C:\Program Files\Git\bin;C:\Program Files\Git\cmd;C:\WINDOWS\system32;C:\WINDOWS"
//   npx.cmd vitest run tests/unit/<plik>.test.ts --reporter=dot
// Wynik na fa5417cc (krok bez `shell:` = GitHub `bash -e {0}`, bez pipefail; `xcodebuild ... | tail -n 40`; `test -d App.app`):
//   AssertionError: the step passed despite "** BUILD FAILED **" (bash -e):
//   error: linker command failed with exit code 1
//   ** BUILD FAILED **
//   total 0
//   -rw-r--r-- 1 ... Regulated-Day.ipa
//   : expected +0 not to be +0 // Object.is equality
// Po poprawce (`shell: bash` w kroku albo `set -o pipefail`, oraz `test -x .../App.app/App`) test przechodzi.
// Review R-1: the step "Build the .ipa" of the `ios` CI job must fail when xcodebuild fails.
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

it.skipIf(!hasBash)('a failing xcodebuild fails the step "Build the .ipa" and leaves no .ipa in dist/ (review R-1)', () => {
  expect(script).toContain('xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release')
  const bin = join(work, 'bin')
  mkdirSync(bin)
  writeFileSync(join(work, 'package.json'), JSON.stringify({ version: '9.9.9' }))
  writeFileSync(join(bin, 'xcodebuild'), FAKE_XCODEBUILD)
  writeFileSync(join(bin, 'zip'), FAKE_ZIP)
  chmodSync(join(bin, 'xcodebuild'), 0o755)
  chmodSync(join(bin, 'zip'), 0o755)
  const env: Record<string, string | undefined> = { ...process.env }
  const key = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH'
  env[key] = [bin, dirname(process.execPath), env[key]].join(delimiter)
  const r = spawnSync('bash', [...shellFlags, '-c', script], { cwd: work, env, encoding: 'utf8' })
  const out = `${r.stdout}${r.stderr}`
  // The fake really ran and failed.
  expect(out).toContain('** BUILD FAILED **')
  expect(r.status, `the step passed despite "** BUILD FAILED **" (bash ${shellFlags.join(' ')}):\n${out}`).not.toBe(0)
  expect(existsSync(join(work, 'dist', 'Regulated-Day.ipa'))).toBe(false)
})
