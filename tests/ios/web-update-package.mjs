#!/usr/bin/env node
// Packages of the simulator's check of the phone's update (D833, tests/ios/web-update-e2e.sh), signed with a test key the Debug build gets in
// its launch's environment (a release build never reads it):
//   node tests/ios/web-update-package.mjs keys <folder>                                  private.txt, public.txt
//   node tests/ios/web-update-package.mjs package <public/> <version> <source folder> <private.txt> [--broken]
// `package` writes `web-<version>.zip` and the manifest `phone-web.json` (file:// – the simulator reads the Mac's files) into the source
// folder; `--broken` – a web app whose page never starts (no script).
import { generateKeyPairSync, sign } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { packDir, privateKeyFrom, rawPublicKey, sha256, signedMessage } from '../../scripts/phone-web-lib.mjs'

const [cmd, ...args] = process.argv.slice(2)
if (cmd === 'keys') {
  const [dir] = args
  const { privateKey } = generateKeyPairSync('ed25519')
  writeFileSync(join(dir, 'private.txt'), privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64'))
  writeFileSync(join(dir, 'public.txt'), rawPublicKey(privateKey))
} else if (cmd === 'package') {
  const [publicDir, version, source, privateFile] = args
  const broken = args.includes('--broken')
  const work = mkdtempSync(join(tmpdir(), 'rd-web-e2e-'))
  cpSync(publicDir, work, { recursive: true })
  writeFileSync(join(work, 'rd-web.json'), JSON.stringify({ version }))
  // The page names itself by the version in its index.html (T4524) – the copy's, as a build of that version writes it.
  const html = readFileSync(join(work, 'index.html'), 'utf8')
  const named = html.replace(/<meta name="rd-web-version" content="[^"]*"/, `<meta name="rd-web-version" content="${version}"`)
  if (named === html) throw new Error('index.html bez <meta name="rd-web-version"> – zbuduj ekrany telefonu na nowo')
  writeFileSync(join(work, 'index.html'), named)
  if (broken) writeFileSync(join(work, 'index.html'), '<!doctype html><html><body>Ta wersja nie startuje (test powrotu).</body></html>')
  const zip = packDir(work)
  rmSync(work, { recursive: true, force: true })
  const zipFile = join(source, `web-${version}.zip`)
  writeFileSync(zipFile, zip)
  const minNative = JSON.parse(readFileSync('package.json', 'utf8')).version
  const fields = { format: 1, version, minNative, url: pathToFileURL(zipFile).href, size: zip.length, sha256: sha256(zip) }
  const manifest = { ...fields, signature: sign(null, signedMessage(fields), privateKeyFrom(readFileSync(privateFile, 'utf8'))).toString('base64') }
  writeFileSync(join(source, 'phone-web.json'), JSON.stringify(manifest))
  console.log(`${version}${broken ? ' (nie startuje)' : ''}: ${zip.length} B`)
} else {
  console.error('użycie: web-update-package.mjs keys|package …')
  process.exit(1)
}
