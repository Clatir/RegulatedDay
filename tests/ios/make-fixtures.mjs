#!/usr/bin/env node
// The fixtures of the Swift tests of the phone's update (D833, tests/ios/RdWebTests): a package and its manifest made and signed by the
// scripts of CI (`scripts/phone-web-lib.mjs`) – so the phone's own code is checked against what CI publishes – and zips that break each
// rule of the phone. node tests/ios/make-fixtures.mjs <folder>
import { generateKeyPairSync } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { makeManifest, packageUrl, rawPublicKey, readZip, sha256, zipFiles } from '../../scripts/phone-web-lib.mjs'

const out = process.argv[2]
if (!out) {
  console.error('użycie: make-fixtures.mjs <folder>')
  process.exit(1)
}
mkdirSync(out, { recursive: true })
const put = (name, data) => writeFileSync(join(out, name), data)

const { privateKey } = generateKeyPairSync('ed25519')
const other = generateKeyPairSync('ed25519').privateKey
put('public-key.txt', rawPublicKey(privateKey))
put('other-key.txt', rawPublicKey(other))

const version = '1.51.0'
const files = [
  { name: 'index.html', data: '<!doctype html><html><body><div id="root"></div><script type="module" src="./assets/index.js"></script></body></html>' },
  { name: 'assets/index.js', data: "console.log('RD_PHONE_BOOT_OK');\n".repeat(400) },
  { name: 'assets/empty.txt', data: '' },
  { name: 'assets/font.bin', data: Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * 7919 + 13) % 256)) },
  { name: 'assets/a b~1.txt', data: 'zażółć gęślą jaźń' },
  { name: 'rd-web.json', data: JSON.stringify({ version }) }
]
const zip = zipFiles(files)
put('good.zip', zip)
// What the phone must read out of it: the names and the sums of the contents.
put('good-files.json', JSON.stringify(readZip(zip).map((f) => ({ name: f.name, sha256: sha256(f.data) }))))
const manifest = makeManifest({ version, minNative: '1.50.0', url: packageUrl('Clatir/RegulatedDay', version), zip }, privateKey)
put('phone-web.json', JSON.stringify(manifest))
put('phone-web-tampered.json', JSON.stringify({ ...manifest, version: '1.52.0' }))
put('phone-web-other-key.json', JSON.stringify(makeManifest({ version, minNative: '1.50.0', url: packageUrl('Clatir/RegulatedDay', version), zip }, other)))

// Each breaks one rule (`readZip`); the phone must refuse every one.
const evil = []
const bad = (name, data) => {
  put(name, data)
  evil.push(name)
}
// The last ones (T4517): a combining mark after „/” (one Swift character with the slash – a split by characters missed the „..”), letters
// outside ASCII, a decomposed „é”; a BOM before the name (T4527: a decoder drops it – the name is checked on its own bytes).
const names = ['../evil.js', 'assets/../../evil.js', './index.html', '/etc/passwd', 'C:/evil.js', 'assets\\..\\evil.js', 'assets//x.js', 'assets/', 'a\u0000b.js', '../\u0301x.js', 'assets/\u0301/../../evil.js', 'assets/żółć.txt', 'e\u0301.txt', '\uFEFFevil.js', '\uFEFFindex.html']
names.forEach((raw, i) => bad(`evil-name-${i}.zip`, zipFiles([{ name: 'index.html', data: 'ok' }, { name: 'x', rawName: raw, data: 'zło' }])))
bad('evil-repeated.zip', zipFiles([{ name: 'a.js', data: '1' }, { name: 'A.js', data: '2' }]))
bad('evil-nfc-nfd.zip', zipFiles([{ name: 'x', rawName: '\u00e9.txt', data: '1' }, { name: 'y', rawName: 'e\u0301.txt', data: '2' }]))
bad('evil-file-folder.zip', zipFiles([{ name: 'assets', data: '1' }, { name: 'assets/x.js', data: '2' }]))
const one = zipFiles([{ name: 'index.html', data: 'x'.repeat(500) }])
const cd = one.length - 22 - (46 + 'index.html'.length)
const patched = (at, value) => {
  const b = Buffer.from(one)
  b.writeUInt16LE(value, at)
  return b
}
bad('evil-encrypted.zip', patched(cd + 8, 0x0801))
bad('evil-descriptor.zip', patched(cd + 8, 0x0808))
bad('evil-method.zip', patched(cd + 10, 12))
bad('evil-comment.zip', Buffer.concat([patched(one.length - 2, 3), Buffer.from('abc')]))
bad('evil-trailing.zip', Buffer.concat([one, Buffer.from([0])]))
const corrupt = Buffer.from(one)
corrupt[40] = corrupt[40] ^ 0xff
bad('evil-corrupt.zip', corrupt)
put('evil.json', JSON.stringify(evil))
console.log(`${out}: ${evil.length + 1} zipów, manifest ${version}`)
