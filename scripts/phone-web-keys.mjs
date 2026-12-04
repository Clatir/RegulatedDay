#!/usr/bin/env node
// A new pair of keys for the phone's web app (D833, T4513): the public key goes into the app (the Swift constant, `--write`), the private
// one into the repository's secret RD_PHONE_WEB_SIGNING_KEY – and nowhere in the repository. The private key is never printed unless asked:
//   node scripts/phone-web-keys.mjs --write --gh-secret             the secret set by `gh secret set` (the key on its input only)
//   node scripts/phone-web-keys.mjs --write --private-out <file>    the key in a file outside the repository (a password manager's copy)
//   node scripts/phone-web-keys.mjs --print-private                 printed (only when asked; it stays in the terminal's history)
//   --rotate – a new pair while the app has a key already (phones refuse the new packages until AltStore brings the new app)
// A new pair makes every phone refuse the packages signed with the old one: the app with the new public key goes through AltStore once.
import { generateKeyPairSync } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { PLACEHOLDER_KEY, publicKeyInSwift, rawPublicKey, SWIFT_KEY_FILE, withPublicKey } from './phone-web-lib.mjs'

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
// T4520: a secret whose public half is not in the app signs packages no phone takes – the secret only with the constant.
if (has('--gh-secret') && !has('--write')) fail('--gh-secret bez --write: sekret musi mieć swoją parę w aplikacji – dodaj --write (klucz publiczny do RdWebBundles.swift).')

const root = process.cwd()
// A key in the app already: a new pair is a rotation – phones with the app of the old key refuse the new packages until AltStore brings
// the app with the new one. Never by accident.
if (has('--write') && !has('--rotate')) {
  const current = publicKeyInSwift(readFileSync(join(root, SWIFT_KEY_FILE), 'utf8'))
  if (current !== null && current !== PLACEHOLDER_KEY)
    fail(`W ${SWIFT_KEY_FILE} jest już klucz publiczny – nowa para to zmiana klucza (telefony z obecną aplikacją odrzucą nowe paczki, dopóki AltStore nie zainstaluje nowej). Świadomie: dodaj --rotate.`)
}
if (privateOut) {
  const rel = relative(root, resolve(privateOut))
  if (!rel.startsWith('..') && !isAbsolute(rel)) fail(`--private-out: ${privateOut} leży w repozytorium – klucz prywatny nigdy nie trafia do repozytorium.`)
  if (existsSync(privateOut)) fail(`--private-out: ${privateOut} już istnieje – nie nadpisuję.`)
}

const { privateKey } = generateKeyPairSync('ed25519')
const privateText = privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64')
const publicRaw = rawPublicKey(privateKey)

if (has('--gh-secret')) {
  const r = spawnSync('gh', ['secret', 'set', SECRET_NAME], { input: privateText, encoding: 'utf8', stdio: ['pipe', 'inherit', 'inherit'] })
  if (r.status !== 0) fail(`gh secret set ${SECRET_NAME} nie powiódł się – klucz publiczny nie został zapisany.`)
  console.log(`Sekret ${SECRET_NAME} ustawiony.`)
}
if (privateOut) {
  writeFileSync(privateOut, `${privateText}\n`, { mode: 0o600 })
  console.log(`Klucz prywatny zapisany w ${privateOut} – wklej go do sekretu ${SECRET_NAME} i przechowuj poza repozytorium.`)
}
if (has('--print-private')) console.log(`Klucz prywatny (do sekretu ${SECRET_NAME}): ${privateText}`)
if (has('--write')) {
  const file = join(root, SWIFT_KEY_FILE)
  writeFileSync(file, withPublicKey(readFileSync(file, 'utf8'), publicRaw))
  console.log(`Klucz publiczny wpisany do ${SWIFT_KEY_FILE}.`)
}
console.log(`Klucz publiczny: ${publicRaw}`)
