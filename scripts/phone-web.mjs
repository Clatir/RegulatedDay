#!/usr/bin/env node
// The phone's web app for its own update (D833, T4500–T4513) – the steps of CI:
//   node scripts/phone-web.mjs pack <folder public/> <out.zip> <version>  the `ios` job: the zip of what the .ipa has (read back by the phone's rules)
//   node scripts/phone-web.mjs sign <version> <zip> <owner/repo> <out.json>  `ios-release`: the signed manifest (key: env RD_PHONE_WEB_SIGNING_KEY)
//   node scripts/phone-web.mjs verify <phone-web.json> <zip>               the phone's checks with the key built into the app
//   node scripts/phone-web.mjs min-native <version>                         the oldest native part the version runs on (git tags)
// `sign` ends with 3 when nothing is to be signed – no key in the secret, or the app has the placeholder key (the update is off): the release
// of Windows and of the .ipa goes on, the web app is not published.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  checkPackage,
  makeManifest,
  minNative,
  packageUrl,
  packDir,
  PLACEHOLDER_KEY,
  privateKeyFrom,
  publicKeyInSwift,
  rawPublicKey,
  readZip,
  SWIFT_KEY_FILE,
  VERSION_FILE
} from './phone-web-lib.mjs'

const SKIPPED = 3

const fail = (text) => {
  console.error(text)
  process.exit(1)
}

/** The public key the app is built with (from the Swift source of this tree). */
function builtInKey() {
  const raw = publicKeyInSwift(readFileSync(join(process.cwd(), SWIFT_KEY_FILE), 'utf8'))
  if (raw == null) fail(`Brak stałej publicKey w ${SWIFT_KEY_FILE}.`)
  return raw
}

const [cmd, ...args] = process.argv.slice(2)

if (cmd === 'pack') {
  const [dir, out, version] = args
  if (!dir || !out || !version) fail('użycie: phone-web.mjs pack <folder> <plik.zip> <wersja>')
  const zip = packDir(dir)
  const files = readZip(zip)
  if (!files.some((f) => f.name === 'index.html')) fail(`${dir}: brak index.html – to nie jest folder aplikacji webowej.`)
  // The build's own version (`rd-web.json`, vite.mobile.config.mts) – the phone checks a downloaded web app by it.
  const own = files.find((f) => f.name === VERSION_FILE)
  let inside = null
  try {
    inside = own ? JSON.parse(own.data.toString('utf8')).version : null
  } catch {
    inside = null
  }
  if (inside !== version) fail(`${dir}: ${VERSION_FILE} podaje wersję ${inside}, oczekiwana ${version}.`)
  writeFileSync(out, zip)
  console.log(`${out}: ${files.length} plików, ${zip.length} B`)
} else if (cmd === 'sign') {
  const [version, zipFile, repo, out] = args
  if (!version || !zipFile || !repo || !out) fail('użycie: phone-web.mjs sign <wersja> <plik.zip> <właściciel/repozytorium> <phone-web.json>')
  const secret = process.env.RD_PHONE_WEB_SIGNING_KEY ?? ''
  if (!secret.trim()) {
    console.log('::notice::Brak sekretu RD_PHONE_WEB_SIGNING_KEY – paczka ekranów telefonu (aktualizacja bez AltStore, D833) nie jest publikowana. Wydanie Windows i .ipa – bez zmian.')
    process.exit(SKIPPED)
  }
  const builtIn = builtInKey()
  if (builtIn === PLACEHOLDER_KEY) {
    console.log(`::notice::Aplikacja ma klucz-zaślepkę (${SWIFT_KEY_FILE}) – aktualizacja telefonu jest w niej wyłączona, paczka ekranów nie jest publikowana.`)
    process.exit(SKIPPED)
  }
  let key
  try {
    key = privateKeyFrom(secret)
  } catch (e) {
    fail(`::error::Sekret RD_PHONE_WEB_SIGNING_KEY nie jest kluczem Ed25519 (${e instanceof Error ? e.message : e}) – paczka ekranów nie jest publikowana.`)
  }
  // A package the phones would refuse is never published: the secret's key must be the pair of the one built into the app.
  if (rawPublicKey(key) !== builtIn) fail(`::error::Klucz z sekretu RD_PHONE_WEB_SIGNING_KEY nie pasuje do klucza publicznego w aplikacji (${SWIFT_KEY_FILE}) – paczka ekranów nie jest publikowana.`)
  const zip = readFileSync(zipFile)
  const min = minNative(process.cwd(), version)
  const manifest = makeManifest({ version, minNative: min, url: packageUrl(repo, version), zip }, key)
  checkPackage(manifest, zip, builtIn)
  writeFileSync(out, `${JSON.stringify(manifest, null, 2)}\n`)
  console.log(`${out}: ${version}, minNative ${min}, ${zip.length} B, sha256 ${manifest.sha256}`)
} else if (cmd === 'verify') {
  const [manifestFile, zipFile] = args
  if (!manifestFile || !zipFile) fail('użycie: phone-web.mjs verify <phone-web.json> <plik.zip>')
  try {
    const files = checkPackage(JSON.parse(readFileSync(manifestFile, 'utf8')), readFileSync(zipFile), builtInKey())
    console.log(`ok: ${files.length} plików`)
  } catch (e) {
    fail(e instanceof Error ? e.message : String(e))
  }
} else if (cmd === 'min-native') {
  const [version] = args
  if (!version) fail('użycie: phone-web.mjs min-native <wersja>')
  console.log(minNative(process.cwd(), version))
} else {
  fail('użycie: phone-web.mjs pack|sign|verify|min-native …')
}
