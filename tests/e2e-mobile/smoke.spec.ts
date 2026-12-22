// The phone's web app starts (TEL7a, TEL3): the page of `out/mobile` (built by `npm run build:mobile:e2e`) shows its first
// connecting screen, logs the line the simulator check of CI waits for (T4134), keeps its content security policy and
// logs no errors. Signing in and the data – `phone.spec.ts`.
import { createServer, type Server } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { AddressInfo } from 'node:net'
import { expect, test } from './page-errors'

const OUT = join(process.cwd(), 'out', 'mobile')
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff' }

let server: Server
let base = ''

test.beforeAll(async () => {
  server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    // The browser's own request (the app has no icon): no 404 in the console this test reads (as `server.ts`).
    if (url.pathname === '/favicon.ico') {
      res.writeHead(204).end()
      return
    }
    const rel = normalize(decodeURIComponent(url.pathname.slice(1)))
    const file = join(OUT, rel === '.' ? 'index.html' : rel)
    if (!file.startsWith(OUT)) {
      res.writeHead(403).end()
      return
    }
    readFile(file).then(
      (body) => res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body),
      () => res.writeHead(404).end()
    )
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

test.afterAll(async () => {
  await new Promise<void>((done) => server.close(() => done()))
})

test('the phone starts on its connecting screen, with the content security policy and no console errors', async ({ page }) => {
  const logs: string[] = []
  const errors: string[] = []
  // An error with the resource's address; the browser's own /favicon.ico (WebKit of Playwright ≥ 1.66, T6338) is not the app's.
  page.on('console', (m) => (m.type() === 'error' ? errors.push(`${m.text()} ${m.location().url}`) : logs.push(m.text())))
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(`${base}/index.html`)
  await expect(page.getByTestId('phone-connect')).toContainText('Konto Microsoft z OneDrive')
  await expect.poll(() => logs).toContain('RD_PHONE_BOOT_OK')
  expect(await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')).toContain("script-src 'self'")
  // The page's own version (T4524): the one of rd-web.json – the phone takes its start's signals by it.
  const version = JSON.parse(await readFile(join(OUT, 'rd-web.json'), 'utf8')).version
  expect(await page.locator('meta[name="rd-web-version"]').getAttribute('content')).toBe(version)
  expect(errors.filter((e) => !/\/favicon\.ico$/.test(e))).toEqual([])
})
