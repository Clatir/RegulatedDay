#!/usr/bin/env node
// A new pair of keys for the phone's web app (D833, T4513): the public key goes into the app (the Swift constant, `--write`), the private
// one into the repository's secret RD_PHONE_WEB_SIGNING_KEY – and nowhere in the repository. The private key is never printed unless asked:
//   node scripts/phone-web-keys.mjs --write --gh-secret             the secret set by `gh secret set` (the key on its input only)
//   node scripts/phone-web-keys.mjs --write --private-out <file>    the key in a file outside the repository (a password manager's copy)
//   node scripts/phone-web-keys.mjs --write --print-private         printed (only when asked; it stays in the terminal's history)
//   --rotate – a new pair while the app has a key already (phones refuse the new packages until AltStore brings the new app)
// A new pair makes every phone refuse the packages signed with the old one: the app with the new public key goes through AltStore once.
import { generateKeyPairSync } from 'node:crypto'
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { PLACEHOLDER_KEY, publicKeyInSwift, rawPublicKey, restoringOnExit, secretOutcome, SIGNAL_EXIT, SWIFT_KEY_FILE, unknownSecretText, withPublicKey } from './phone-web-lib.mjs'

const SECRET_NAME = 'RD_PHONE_WEB_SIGNING_KEY'

const args = process.argv.slice(2)
const has = (flag) => args.includes(flag)
const valueOf = (flag) => {
  const i = args.indexOf(flag)
  return i >= 0 ? args[i + 1] : undefined
}
const fail = (text) => {
  console.error(text)
  process.exit(1)
}

const known = new Set(['--write', '--gh-secret', '--private-out', '--print-private', '--rotate'])
for (let i = 0; i < args.length; i++) {
  if (!known.has(args[i])) fail(`nieznana opcja: ${args[i]}`)
  if (args[i] === '--private-out') i++
}
const privateOut = valueOf('--private-out')
if (has('--private-out') && !privateOut) fail('--private-out: podaj plik')
if (!has('--gh-secret') && !privateOut && !has('--print-private'))
  fail('Gdzie ma trafić klucz prywatny? --gh-secret (zalecane: sekret GitHub bez pokazywania klucza), --private-out <plik poza repozytorium> albo --print-private.')
// T4520, T4530: a private key whose public half is not in the app signs packages no phone takes – every new pair goes into the app.
if (!has('--write')) fail('Bez --write: nowa para musi trafić do aplikacji (klucz publiczny do RdWebBundles.swift) – dodaj --write.')

const root = process.cwd()
const swiftFile = join(root, SWIFT_KEY_FILE)
if (!existsSync(swiftFile)) fail(`Brak ${SWIFT_KEY_FILE} – uruchom w katalogu repozytorium. Nic nie zostało zmienione.`)
const swiftBefore = readFileSync(swiftFile, 'utf8')
// A key in the app already: a new pair is a rotation – phones with the app of the old key refuse the new packages until AltStore brings
// the app with the new one. Never by accident.
const current = publicKeyInSwift(swiftBefore)
if (current === null) fail(`W ${SWIFT_KEY_FILE} nie ma stałej RdWebKey.publicKey – nic nie zostało zmienione.`)
if (current !== PLACEHOLDER_KEY && !has('--rotate'))
  fail(`W ${SWIFT_KEY_FILE} jest już klucz publiczny – nowa para to zmiana klucza (telefony z obecną aplikacją odrzucą nowe paczki, dopóki AltStore nie zainstaluje nowej). Świadomie: dodaj --rotate.`)
if (privateOut) {
  const rel = relative(root, resolve(privateOut))
  if (!rel.startsWith('..') && !isAbsolute(rel)) fail(`--private-out: ${privateOut} leży w repozytorium – klucz prywatny nigdy nie trafia do repozytorium.`)
  if (existsSync(privateOut)) fail(`--private-out: ${privateOut} już istnieje – nie nadpisuję.`)
}

const { privateKey } = generateKeyPairSync('ed25519')
const privateText = privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64')
const publicRaw = rawPublicKey(privateKey)

// The order (T4530): the copy of the private key first (never a public half without it), the app's constant written and read back, the
// secret last – a secret never names a key the app does not have; the secret not set – the constant goes back as it was, also when the
// script is stopped in the middle (Ctrl+C, a closed terminal, T4537).
if (privateOut) {
  writeFileSync(privateOut, `${privateText}\n`, { mode: 0o600 })
  console.log(`Klucz prywatny zapisany w ${privateOut} – przechowuj go poza repozytorium.`)
}
/** `gh` with the key on its input only – awaited, so a signal meanwhile is noted, never acted on in its middle (T4543). */
function gh(args, input) {
  return new Promise((done) => {
    let settled = false
    const end = (r) => {
      if (settled) return
      settled = true
      done(r)
    }
    const child = spawn('gh', args, { stdio: ['pipe', 'inherit', 'inherit'] })
    child.on('error', (error) => end({ status: null, signal: null, error }))
    child.on('close', (status, signal) => end({ status, signal, error: null }))
    child.stdin.on('error', () => undefined)
    child.stdin.end(input)
  })
}

let why = ''
let unknown = false
const done = await restoringOnExit(swiftFile, swiftBefore, async (interrupted) => {
  writeFileSync(swiftFile, withPublicKey(swiftBefore, publicRaw))
  if (publicKeyInSwift(readFileSync(swiftFile, 'utf8')) !== publicRaw) {
    why = `Klucz publiczny nie dał się wpisać do ${SWIFT_KEY_FILE} – stała przywrócona, sekret nie był ustawiany.`
    return false
  }
  console.log(`Klucz publiczny wpisany do ${SWIFT_KEY_FILE}.`)
  if (!has('--gh-secret')) return true
  // A signal that came meanwhile is taken now: stopped before the secret – nothing set, the constant goes back.
  await new Promise((tick) => setImmediate(tick))
  if (interrupted()) {
    why = `Przerwane (${interrupted()}) przed ustawieniem sekretu – stała przywrócona, sekret ${SECRET_NAME} bez zmian.`
    return false
  }
  const r = await gh(['secret', 'set', SECRET_NAME], privateText)
  const outcome = secretOutcome(r, interrupted() !== null)
  if (outcome === 'set') {
    console.log(`Sekret ${SECRET_NAME} ustawiony.`)
    return true
  }
  if (outcome === 'unknown') {
    // T4545: maybe set before it ended – never put back in silence; the new constant stays (a run with --rotate settles either case).
    unknown = true
    why = unknownSecretText({ secret: SECRET_NAME, file: SWIFT_KEY_FILE, signal: r.signal ?? interrupted(), privateOut })
    return true
  }
  why = `gh secret set ${SECRET_NAME} nie powiódł się – klucz publiczny w ${SWIFT_KEY_FILE} przywrócony${privateOut ? `; para z ${privateOut} nie jest używana` : ''}.`
  return false
})
if (!done.kept || unknown) fail(why)
if (has('--print-private')) console.log(`Klucz prywatny (do sekretu ${SECRET_NAME}): ${privateText}`)
console.log(`Klucz publiczny: ${publicRaw}`)
// Stopped while the secret was being set, after it was set: done – and ended as the signal asked.
if (done.signal) process.exit(SIGNAL_EXIT[done.signal])
