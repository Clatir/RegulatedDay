// adapted from FI scripts/mobile-aliases.mjs @ adfd8dd
// The phone's stand-ins for Node's modules (T4000, T4060): the data folder of the computers (`src/main/data/`) runs in the
// app's web view over the mirror of the OneDrive folder. One list for the phone's build and for the Vitest project `mobile`.
import { resolve } from 'node:path'

/** @param {string} root the repository */
export function mobileNodeAliases(root) {
  const shim = (name) => resolve(root, 'src/mobile/node', name)
  return [
    { find: /^node:fs$/, replacement: shim('fs.ts') },
    { find: /^node:fs\/promises$/, replacement: shim('fsPromises.ts') },
    { find: /^node:path$/, replacement: shim('path.ts') },
    { find: /^node:crypto$/, replacement: shim('crypto.ts') },
    { find: /^node:(zlib|stream|stream\/promises|child_process)$/, replacement: shim('unsupported.ts') }
  ]
}
