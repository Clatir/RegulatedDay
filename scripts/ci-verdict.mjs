#!/usr/bin/env node
// The verdict of the CI job „Windows (instalator, pomocnik, E2E, aktualizacje)” (T4835): it runs after every job of the run,
// also after a failed one (a skipped check would pass as green), and passes only when each of them succeeded. A test job may
// be skipped only when `same-tree` found this tree tested in a pull request (its output `tested`, T4836); the jobs named on
// the command line (the builds) never.
// NEEDS='${{ toJSON(needs) }}' node scripts/ci-verdict.mjs <job that is never skipped> ...
const builds = new Set(process.argv.slice(2))
let needs = {}
try {
  needs = JSON.parse(process.env.NEEDS ?? '{}') ?? {}
} catch {
  needs = {}
}
const tested = needs['same-tree']?.outputs?.tested === 'true'
const results = Object.entries(needs).map(([job, need]) => [job, need?.result ?? 'unknown'])
const passed = ([job, result]) => result === 'success' || (result === 'skipped' && tested && !builds.has(job))
const bad = results.filter((r) => !passed(r))
for (const [job, result] of results) console.log(`${passed([job, result]) ? 'ok' : 'źle'} ${job}: ${result}`)
if (!results.length) console.log('::error::Brak wyników zadań (NEEDS).')
for (const [job, result] of bad) console.log(`::error::Zadanie ${job}: ${result}.`)
if (tested && !bad.length) console.log('Ten stan przeszedł wszystkie testy w PR – testy pominięte, budowanie i wydanie biegną.')
process.exit(bad.length || !results.length ? 1 : 0)
