// The shape of CI (T4833–T4840) pinned in ci.yml: what the review rounds fixed must not come back.
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const read = (...path: string[]) => readFileSync(join(process.cwd(), ...path), 'utf8').replace(/\r\n/g, '\n')
const ci = read('.github', 'workflows', 'ci.yml')

/** A job's YAML without its comments: from its key to the first line indented by two spaces or less (the next job or its comment). */
function job(id: string): string {
  const lines = ci.split('\n')
  const at = lines.indexOf(`  ${id}:`)
  expect(at, `job ${id}`).toBeGreaterThan(-1)
  const out = [lines[at]]
  for (const line of lines.slice(at + 1)) {
    if (line.trim() && !line.startsWith('   ')) break
    if (!/^\s*#/.test(line)) out.push(line)
  }
  return `${out.join('\n')}\n`
}

/** A step's YAML: from `- name: <name>` to the next step of its job. */
function step(block: string, name: string): string {
  const from = block.indexOf(`- name: ${name}`)
  expect(from, `step ${name}`).toBeGreaterThan(-1)
  const next = block.indexOf('\n      - ', from)
  return block.slice(from, next === -1 ? undefined : next)
}

/** The shell script of a step (`run: |`), dedented. */
function script(stepYaml: string): string {
  const lines = stepYaml.split('\n')
  const at = lines.findIndex((l) => l.trim() === 'run: |')
  expect(at, 'run: |').toBeGreaterThan(-1)
  const out: string[] = []
  for (const l of lines.slice(at + 1)) {
    if (l.trim() && !l.startsWith('          ')) break
    out.push(l.slice(10))
  }
  return out.join('\n')
}

/** The ids in the job's `needs:` line. */
const needsOf = (block: string): string[] =>
  (/\n {4}needs: \[?([^\]\n]*)\]?\n/.exec(block)?.[1] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

const TESTS = ['test', 'helper', 'e2e', 'node-gate', 'windows-tests', 'windows-e2e', 'windows-install', 'windows-scenarios']
const PC = ['Regulated-Day-Setup.exe', 'Regulated-Day-manifest.json', 'SHA256SUMS.txt']

describe('ci.yml', () => {
  it('the final job keeps its name, runs after a failure and a cancel, on Linux with a limit, and publishes only after a passing verdict', () => {
    const w = job('windows')
    expect(w).toContain('name: Windows (instalator, pomocnik, E2E, aktualizacje)')
    expect(w).toMatch(/\n {4}if: \$\{\{ always\(\) && /)
    expect(w).toContain('\n    runs-on: ubuntu-latest\n')
    expect(w).toMatch(/\n {4}timeout-minutes: \d+\n/)
    expect(needsOf(w)).toEqual(expect.arrayContaining(['same-tree', 'windows-build', ...TESTS]))
    // Only what the verdict needs runs in a cancelled run: the checkout and the verdict.
    expect(w.match(/if: always\(\)/g)).toHaveLength(2)
    expect(w).toMatch(/- uses: actions\/checkout@v5\n {8}if: always\(\)\n/)
    const verdict = step(w, 'Every job passed')
    expect(verdict).toContain('if: always()')
    expect(verdict).toContain('run: node scripts/ci-verdict.mjs same-tree windows-build')
    const publish = step(w, 'Publish v<version> (once per version)')
    expect(publish).toContain("if: ${{ success() && !cancelled() && github.event_name == 'push' }}")
    expect(publish).toContain('--json isDraft,targetCommitish,assets')
    expect(w.indexOf('ci-verdict.mjs')).toBeLessThan(w.indexOf('Publish v<version>'))
  })

  it('every upload of an artifact may be repeated by a re-run (overwrite)', () => {
    const lines = ci.split('\n')
    const uploads = lines.flatMap((l, i) => (/^ {6}- uses: actions\/upload-artifact@/.test(l) ? [i] : []))
    expect(uploads.length).toBeGreaterThan(10)
    for (const at of uploads) {
      const body: string[] = []
      for (const l of lines.slice(at + 1)) {
        if (l.trim() && !l.startsWith('        ')) break
        body.push(l)
      }
      const name = body.find((l) => l.trim().startsWith('name:'))?.trim()
      expect(body.join('\n'), name).toContain('overwrite: true')
    }
  })

  it('a red Linux job of a pull request cancels the run; a push never does', () => {
    for (const id of ['test', 'helper', 'e2e', 'node-gate']) {
      const block = job(id)
      expect(block, id).toContain('actions: write')
      const cancel = step(block, 'Cancel the run (pull request)')
      expect(cancel, id).toContain("if: failure() && github.event_name == 'pull_request'")
      expect(cancel, id).toContain('gh run cancel ${{ github.run_id }}')
    }
  })

  it('windows-install builds the helper before install.spec (the unpackaged app runs it from build/helper)', () => {
    const block = job('windows-install')
    const helper = block.indexOf('run: npm run build:helper')
    expect(helper).toBeGreaterThan(-1)
    expect(helper).toBeLessThan(block.indexOf('tests/update/install.spec.ts'))
  })

  it('windows-e2e runs the packaged E2E before the helper self-test (its run clears test-results), each with a limit', () => {
    const block = job('windows-e2e')
    expect(step(block, 'E2E spakowanej aplikacji z prawdziwym pomocnikiem')).toMatch(/timeout-minutes: \d+/)
    expect(step(block, 'Samotest pomocnika')).toMatch(/timeout-minutes: \d+/)
    expect(block.indexOf('- name: E2E spakowanej aplikacji')).toBeLessThan(block.indexOf('- name: Samotest pomocnika'))
  })

  it('the scenarios run on four machines, each test a group of its own, each step of the update tests in its own folder', () => {
    const block = job('windows-scenarios')
    expect(block).toContain('shard: [1, 2, 3, 4]')
    expect(block).toContain('fail-fast: false')
    expect(block).toContain('tests/update/scenarios.spec.ts --shard=${{ matrix.shard }}/4')
    expect(block).toContain('RD_REPORT: scenarios-${{ matrix.shard }}')
    // `default` keeps the whole file in one group: --shard would give all of it to the first machine.
    expect(read('tests', 'update', 'scenarios.spec.ts')).toContain("test.describe.configure({ mode: 'parallel' })")
    expect(read('playwright.update.config.ts')).toContain("outputDir: `test-results/update-${process.env.RD_REPORT ?? 'all'}`")
  })

  it('the tested tree is left only after every test passed, in a pull request', () => {
    const block = job('tested-tree')
    expect(block).toContain("if: ${{ success() && github.event_name == 'pull_request' }}")
    expect(needsOf(block)).toEqual(expect.arrayContaining([...TESTS, 'windows-build', 'ios']))
  })

  it("the phone's built web app, libraries too, is checked right after its build – also for a tree tested in its pull request (check-code --mobile)", () => {
    const block = job('ios')
    const check = step(block, "Phone's built web app reads on iOS 16.0")
    expect(check).toContain('run: node scripts/check-code.mjs --mobile')
    expect(check).not.toContain('if:')
    const build = block.indexOf('npm run build:mobile\n')
    expect(build).toBeGreaterThan(-1)
    expect(build).toBeLessThan(block.indexOf(check))
    expect(block.indexOf(check)).toBeLessThan(block.indexOf('npx cap sync ios'))
  })
})

// adapted from FI tests/unit/ci-shape.test.ts @ 8ebcf98 (C-1, T700)
describe('Playwright in CI: no `.only`, no part without tests (FI C-1, T700)', () => {
  const CONFIGS = ['playwright.config.ts', 'playwright.mobile.config.ts', 'playwright.update.config.ts']
  const NONEMPTY = "['./tests/playwright-nonempty.ts']"
  const count = (text: string, part: string) => text.split(part).length - 1

  it('every configuration is one of these (a new one gets the same rules)', () => {
    const found = readdirSync(process.cwd()).filter((n) => /^playwright\..*config\.ts$/.test(n))
    expect(found.sort()).toEqual([...CONFIGS].sort())
  })

  it('every configuration forbids `test.only` in CI', () => {
    for (const f of CONFIGS) expect(read(f), f).toMatch(/\n {2}forbidOnly: !!process\.env\.CI,\n/)
  })

  it('every configuration fails a run – a shard too – without a single test, in every reporter list of CI', () => {
    expect(existsSync(join(process.cwd(), 'tests', 'playwright-nonempty.ts'))).toBe(true)
    // playwright.config.ts: the Windows jobs and the Linux one; the others: one list for CI.
    expect(count(read('playwright.config.ts'), NONEMPTY)).toBe(2)
    expect(count(read('playwright.mobile.config.ts'), NONEMPTY)).toBe(1)
    expect(count(read('playwright.update.config.ts'), NONEMPTY)).toBe(1)
    expect(ci).not.toContain('--pass-with-no-tests')
  })
})

describe('the step „Publish v<version>” run against a fake gh (T4840)', () => {
  const VERSION = '9.9.9'
  const TAG = `v${VERSION}`
  const SHA = 'a'.repeat(40)
  const probe = spawnSync('bash', ['-c', 'echo "$BASH_VERSION"; command -v sha256sum'], { encoding: 'utf8' })
  const hasBash = probe.status === 0 && /^\d/.test(probe.stdout) && probe.stdout.includes('sha256sum')
  const publish = script(step(job('windows'), 'Publish v<version> (once per version)'))
  // The state of a release: <tag>.draft (true|false), <tag>.commit, <tag>.assets (one name per line); every call in `log`.
  const FAKE_GH = `#!/usr/bin/env bash
S="$FAKE_STATE"
echo "gh $*" >> "$S/log"
args=("$@")
case "$1 $2" in
  "release view")
    if [ "\${3#-}" != "$3" ]; then echo v1.0.0; exit 0; fi
    [ -f "$S/$3.draft" ] || { echo "release not found" >&2; exit 1; }
    cat "$S/$3.draft" "$S/$3.commit" "$S/$3.assets" ;;
  "release delete")
    rm -f "$S/$3.draft" "$S/$3.commit" "$S/$3.assets" ;;
  "release upload")
    for f in "\${args[@]:3}"; do
      case "$f" in --*) continue;; esac
      n=$(basename "$f"); grep -qxF "$n" "$S/$3.assets" || echo "$n" >> "$S/$3.assets"
    done ;;
  "release create")
    tag="$3"; echo false > "$S/$tag.draft"; : > "$S/$tag.assets"
    for ((i = 3; i < \${#args[@]}; i++)); do
      case "\${args[i]}" in
        --target) echo "\${args[i+1]}" > "$S/$tag.commit"; i=$((i + 1)) ;;
        --title|--notes-file) i=$((i + 1)) ;;
        *) basename "\${args[i]}" >> "$S/$tag.assets" ;;
      esac
    done ;;
  *)
    echo "unexpected gh call: $*" >&2; exit 1 ;;
esac
`
  let root = ''
  let n = 0
  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'rd-publish-'))
  })
  afterAll(() => rmSync(root, { recursive: true, force: true }))

  /** v9.9.9 as it is before the step (undefined = no release). */
  function run(release?: { draft: boolean; commit: string; assets: string[] }) {
    const work = join(root, `w${n++}`)
    const state = join(work, 'state')
    const bin = join(work, 'bin')
    for (const d of [state, bin, join(work, 'scripts'), join(work, 'release')]) mkdirSync(d, { recursive: true })
    writeFileSync(join(work, 'package.json'), JSON.stringify({ version: VERSION }))
    writeFileSync(join(work, 'scripts', 'release-notes.mjs'), "console.log('notes')\n")
    writeFileSync(join(work, 'release', 'Regulated-Day-Setup.exe'), 'setup')
    writeFileSync(join(work, 'release', 'Regulated-Day-manifest.json'), '{}')
    writeFileSync(join(bin, 'gh'), FAKE_GH)
    chmodSync(join(bin, 'gh'), 0o755)
    if (release) {
      writeFileSync(join(state, `${TAG}.draft`), `${release.draft}\n`)
      writeFileSync(join(state, `${TAG}.commit`), `${release.commit}\n`)
      writeFileSync(join(state, `${TAG}.assets`), release.assets.map((a) => `${a}\n`).join(''))
    }
    const env: Record<string, string | undefined> = { ...process.env, GH_TOKEN: 'x', GITHUB_SHA: SHA, FAKE_STATE: state }
    const key = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH'
    env[key] = [bin, dirname(process.execPath), env[key]].join(delimiter)
    const r = spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', publish], { cwd: work, env, encoding: 'utf8' })
    const file = (f: string) => (existsSync(join(state, f)) ? readFileSync(join(state, f), 'utf8') : '')
    return {
      status: r.status,
      out: `${r.stdout}${r.stderr}`,
      log: file('log'),
      draft: file(`${TAG}.draft`).trim(),
      assets: file(`${TAG}.assets`).split('\n').filter(Boolean),
      sums: existsSync(join(work, 'dist', 'SHA256SUMS.txt')) ? readFileSync(join(work, 'dist', 'SHA256SUMS.txt'), 'utf8') : ''
    }
  }
  const itBash = it.skipIf(!hasBash)

  itBash('no release yet: made with the three files, at this commit', () => {
    const r = run()
    expect(r.status, r.out).toBe(0)
    expect(r.log).toContain(`gh release create ${TAG} --target ${SHA}`)
    expect(r.log).not.toContain('release delete')
    expect(r.assets).toEqual(PC)
    expect(r.draft).toBe('false')
    // „<hex>  <name>” on Linux (the job's runner), „<hex> *<name>” in Git Bash on Windows – parseChecksums reads both.
    expect(r.sums).toMatch(/^[0-9a-f]{64} [ *]Regulated-Day-Setup\.exe\n[0-9a-f]{64} [ *]Regulated-Day-manifest\.json\n$/)
  })

  itBash('published with the three files (and those of the phone): left as it is', () => {
    const r = run({ draft: false, commit: SHA, assets: [...PC, 'SHA256SUMS-ipa.txt', 'Regulated-Day.ipa'] })
    expect(r.status, r.out).toBe(0)
    expect(r.out).toContain('already published')
    expect(r.log).not.toMatch(/release (create|delete|upload)/)
  })

  itBash('a draft left by a cut run: deleted and made again', () => {
    const r = run({ draft: true, commit: '', assets: ['Regulated-Day-Setup.exe'] })
    expect(r.status, r.out).toBe(0)
    const del = r.log.indexOf(`gh release delete ${TAG} --yes`)
    expect(del).toBeGreaterThan(-1)
    expect(del).toBeLessThan(r.log.indexOf(`gh release create ${TAG}`))
    expect(r.assets).toEqual(PC)
    expect(r.draft).toBe('false')
  })

  itBash('published short of a file by this commit: its three files uploaded again, nothing deleted', () => {
    const r = run({ draft: false, commit: SHA, assets: ['Regulated-Day-Setup.exe', 'Regulated-Day-manifest.json'] })
    expect(r.status, r.out).toBe(0)
    expect(r.log).toContain(`gh release upload ${TAG} dist/Regulated-Day-Setup.exe dist/Regulated-Day-manifest.json dist/SHA256SUMS.txt --clobber`)
    expect(r.log).not.toMatch(/release (create|delete)/)
    expect([...r.assets].sort()).toEqual([...PC].sort())
  })

  itBash('published short of a file by another commit: nothing changed, a warning', () => {
    const r = run({ draft: false, commit: 'b'.repeat(40), assets: ['Regulated-Day-Setup.exe'] })
    expect(r.status, r.out).toBe(0)
    expect(r.out).toContain('::warning::')
    expect(r.log).not.toMatch(/release (create|delete|upload)/)
  })
})
