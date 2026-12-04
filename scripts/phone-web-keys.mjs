#!/usr/bin/env node
// A new pair of keys for the phone's web app (D833, T4513): the public key goes into the app (the Swift constant, `--write`), the private
// one into the repository's secret RD_PHONE_WEB_SIGNING_KEY – and nowhere in the repository. The private key is never printed unless asked:
//   node scripts/phone-web-keys.mjs --write --gh-secret --private-out <file>   the key in a file outside the repository, the secret set
//                                                                           from it by `gh secret set` (T4547: never without the file)
//   node scripts/phone-web-keys.mjs --write --private-out <file>    the key in a file outside the repository (a password manager's copy)
//   node scripts/phone-web-keys.mjs --write --print-private         printed (only when asked; it stays in the terminal's history)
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
  fail('Gdzie ma trafić klucz prywatny? --gh-secret --private-out <plik poza repozytorium> (zalecane: sekret GitHub z tego pliku), samo --private-out <plik> albo --print-private.')
// T4520, T4547: a private key whose public half is not in the app signs packages no phone takes – every new pair goes into the app.
if (!has('--write')) fail('Bez --write: nowa para musi trafić do aplikacji (klucz publiczny do RdWebBundles.swift) – dodaj --write.')
// T4547: with the secret the private key goes into a file as well – a run stopped anywhere never loses the pair, so nothing is put back.
if (has('--gh-secret') && !privateOut)
  fail('--gh-secret wymaga --private-out <plik poza repozytorium>: z tego pliku idzie sekret, a przerwany przebieg nigdy nie gubi pary. Nic nie zostało zmienione.')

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

// The order (T4547): the private key in its file (read back), the app's constant written and read back, the secret last from that file.
// Nothing is ever put back: the pair is in the file, so whatever stops the run – a failed `gh`, Ctrl+C, a closed terminal – leaves a state
// that is finished by hand (the secret from the file) or undone by hand (the constant), never a lost key.
if (privateOut) {
  writeFileSync(privateOut, `${privateText}\n`, { mode: 0o600 })
  if (readFileSync(privateOut, 'utf8').trim() !== privateText) fail(`--private-out: ${privateOut} nie zawiera zapisanego klucza – stała i sekret bez zmian.`)
  console.log(`Klucz prywatny zapisany w ${privateOut} – przechowuj go poza repozytorium.`)
}
writeFileSync(swiftFile, withPublicKey(swiftBefore, publicRaw))
if (publicKeyInSwift(readFileSync(swiftFile, 'utf8')) !== publicRaw)
  fail(`Klucz publiczny nie dał się wpisać do ${SWIFT_KEY_FILE} – sprawdź plik (git diff ${SWIFT_KEY_FILE}); sekret nie był ustawiany.`)
console.log(`Klucz publiczny wpisany do ${SWIFT_KEY_FILE}.`)
if (has('--gh-secret')) {
  const r = spawnSync('gh', ['secret', 'set', SECRET_NAME], { input: readFileSync(privateOut, 'utf8').trim(), encoding: 'utf8', stdio: ['pipe', 'inherit', 'inherit'] })
  if (r.status !== 0) {
    const how = r.error ? r.error.message : r.signal ? `sygnał ${r.signal}` : `kod ${r.status}`
    fail(
      [
        `gh secret set ${SECRET_NAME} się nie powiódł (${how}).`,
        `Stała w ${SWIFT_KEY_FILE} ma już nowy klucz publiczny, klucz prywatny leży w ${privateOut}.`,
        `Dokończ: gh secret set ${SECRET_NAME} < ${privateOut}`,
        `albo cofnij stałą ręcznie (git diff ${SWIFT_KEY_FILE}).`
      ].join('\n')
    )
  }
  console.log(`Sekret ${SECRET_NAME} ustawiony.`)
}
if (has('--print-private')) console.log(`Klucz prywatny (do sekretu ${SECRET_NAME}): ${privateText}`)
console.log(`Klucz publiczny: ${publicRaw}`)
