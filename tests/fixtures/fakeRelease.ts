import { createHash } from 'node:crypto'
import { CHECKSUMS_ASSET, MANIFEST_ASSET, SETUP_ASSET } from '@shared/update'

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex')

/**
 * A release 0.1.1 served by a fake fetch (the updater's tests): the list of releases, SHA256SUMS.txt, the manifest and the
 * installer in `chunks` pieces (each one a call of the download's progress). `offline()` makes every asset fail.
 */
export function fakeRelease(setupSize = 64 * 1024, chunks = 16) {
  const setup = new Uint8Array(setupSize).map((_, i) => i % 251)
  const manifest = new TextEncoder().encode('{}')
  const sums = `${sha(setup)}  ${SETUP_ASSET}\n${sha(manifest)}  ${MANIFEST_ASSET}\n`
  const base = 'https://example.test/dl/'
  const list = [
    {
      tag_name: 'v0.1.1',
      html_url: 'https://example.test/r',
      assets: [
        { name: SETUP_ASSET, size: setup.length, browser_download_url: base + SETUP_ASSET },
        { name: MANIFEST_ASSET, size: manifest.length, browser_download_url: base + MANIFEST_ASSET },
        { name: CHECKSUMS_ASSET, size: sums.length, browser_download_url: base + CHECKSUMS_ASSET }
      ]
    }
  ]
  let off = false
  const fetch = async (url: string): Promise<Response> => {
    if (url.includes('/releases?')) return new Response(JSON.stringify(list), { status: 200, headers: { 'content-type': 'application/json' } })
    if (off) throw new TypeError('fetch failed')
    if (url.endsWith(CHECKSUMS_ASSET)) return new Response(sums)
    if (url.endsWith(MANIFEST_ASSET)) return new Response(manifest)
    const size = Math.ceil(setup.length / chunks)
    let i = 0
    const body = new ReadableStream<Uint8Array>({
      pull(ctrl) {
        if (i * size >= setup.length) return ctrl.close()
        ctrl.enqueue(setup.slice(i * size, (i + 1) * size))
        i++
      }
    })
    return new Response(body, { headers: { 'content-length': String(setup.length) } })
  }
  return { fetch, offline: () => void (off = true) }
}
