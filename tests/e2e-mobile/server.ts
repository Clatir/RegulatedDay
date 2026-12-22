// adapted from FI tests/e2e-mobile/server.ts @ adfd8dd
// The phone's E2E (TEL3): the built app (`out/mobile`) and the fake OneDrive (`tests/mobile/fakeGraph.ts`) on one local
// server – the app's requests to Graph, the token endpoint and the files' links go to the same origin.
import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, normalize, resolve } from 'node:path'
import { FakeDrive } from '../mobile/fakeGraph'
import { defaultTemplates, firstComputerRecords } from '../../src/shared/model/defaults'
import { DEFAULT_GENERAL, rdFrom } from '../../src/shared/model/rd'
import { DEFAULT_SESSIONS, DEFAULT_SETTINGS } from '../../src/shared/model/settings'
import { paths } from '../../src/shared/data/paths'
import { logicalDayOf } from '../../src/shared/time/day'
import { addDays } from '../../src/shared/time/zone'
import { shiftDate } from '../../src/shared/shiftDate'
import { fakedRun } from '../helpers/testClock'

const OUT = resolve(__dirname, '../../out/mobile')
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json'
}

/**
 * A run under `faketime` (ZT2): the page's clock is this process's – a script of the app's own origin (its CSP allows only those), first in `<head>`, so
 * before the app's modules; a page whose clock the test set (`pinClock`, `page.clock`) keeps its own.
 */
const CLOCK_SCRIPT = '/__rd-test-clock.js'

/** The canonical names the fake reads (Node gives them in lower case). */
const CANON: Record<string, string> = { authorization: 'Authorization', 'if-match': 'If-Match', 'content-type': 'Content-Type' }

async function body(req: IncomingMessage): Promise<Uint8Array> {
  const chunks: Buffer[] = []
  for await (const c of req) chunks.push(c as Buffer)
  return new Uint8Array(Buffer.concat(chunks))
}

export interface PhoneServer {
  url: string
  drive: FakeDrive
  /** OneDrive's answers held from now (the app waits for them); the function lets them go. */
  hold(): () => void
  close(): Promise<void>
}

export async function startPhoneServer(): Promise<PhoneServer> {
  let drive: FakeDrive | null = null
  let held: Promise<void> | null = null
  let letGo = (): void => undefined
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    void (async () => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      if (url.pathname.startsWith('/v1.0/')) {
        while (held) await held
        if (!drive || drive.offline) {
          // No connection: the socket closed without an answer (the app's `fetch` fails as offline).
          req.socket.destroy()
          return
        }
        const headers: Record<string, string> = {}
        for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers[CANON[k] ?? k] = v
        const raw = req.method === 'GET' || req.method === 'HEAD' ? undefined : await body(req)
        const answer = await drive.http({ method: req.method as 'GET', url: `${drive.base.replace(/\/v1\.0$/, '')}${url.pathname}${url.search}`, headers, body: raw })
        const payload = answer.bytes ? Buffer.from(answer.bytes) : answer.json !== undefined ? Buffer.from(JSON.stringify(answer.json)) : Buffer.alloc(0)
        res.writeHead(answer.status, { ...answer.headers })
        res.end(payload)
        return
      }
      if (url.pathname === CLOCK_SCRIPT && fakedRun()) {
        res.writeHead(200, { 'content-type': TYPES['.js']!, 'cache-control': 'no-store' })
        // A clock the test set already (`page.clock` – its `Date.now` is not the browser's own; `pinClock` – `shiftDate` keeps the first shift) stays.
        res.end(`if (/\\[native code\\]/.test(Function.prototype.toString.call(Date.now))) (${shiftDate.toString()})(${Date.now()} - Date.now())`)
        return
      }
      // The browser's own request (the app has no icon – the iPhone's is the native app's): no answer of 404 in the console the specs read.
      if (url.pathname === '/favicon.ico') {
        res.writeHead(204).end()
        return
      }
      const rel = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '') || 'index.html'
      const file = join(OUT, rel)
      if (!file.startsWith(OUT)) {
        res.writeHead(403).end()
        return
      }
      try {
        const read = await readFile(file)
        const data = fakedRun() && extname(file) === '.html' ? Buffer.from(read.toString('utf8').replace('<head>', `<head><script src="${CLOCK_SCRIPT}"></script>`)) : read
        res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' })
        res.end(data)
      } catch {
        res.writeHead(404).end()
      }
    })().catch((e: unknown) => {
      res.writeHead(500).end(String(e))
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()))
  const port = (server.address() as AddressInfo).port
  const url = `http://127.0.0.1:${port}`
  drive = new FakeDrive(`${url}/v1.0`)
  return {
    url,
    drive,
    hold: () => {
      let open!: () => void
      held = new Promise<void>((r) => (open = r))
      letGo = () => {
        held = null
        open()
      }
      return letGo
    },
    close: () => {
      // A test that failed while holding: its requests answered, else the server never closes.
      letGo()
      // adapted from FI tests/e2e-mobile/server.ts @ 8ebcf98: the page's connections (keep-alive, a request still coming in while the
      // phone's schedule asks OneDrive – the page lives on into `afterEach`) would hold `close` until the test times out.
      return new Promise<void>((r) => {
        server.close(() => r())
        server.closeAllConnections()
      })
    }
  }
}

/**
 * A data folder on the fake OneDrive as a computer's wizard writes one (`tests/e2e/seedAwake.ts`): today an ordinary day with
 * the blocks given, awake the whole logical day (04:00 – 03:59), no sessions of the template; tomorrow its blocks given; the
 * computer's presence beside it. `now` – the instant of the test (`clock.ts`, T6254): today is its logical day, the records and the presence are written then.
 */
export function seedDrive(
  drive: FakeDrive,
  folder: string,
  blocks: { today: ReadonlyArray<Record<string, unknown>>; tomorrow?: ReadonlyArray<Record<string, unknown>> },
  pc: { id: string; name: string; appVersion: string; state?: string },
  now = Date.now()
): { today: string } {
  const today = logicalDayOf(now)
  const zwykly = { ...DEFAULT_SETTINGS.dayTypes.zwykly, bedtimeMin: 27 * 60 + 59 }
  const settings = { ...DEFAULT_SETTINGS, dayTypes: { ...DEFAULT_SETTINGS.dayTypes, zwykly } }
  const records = firstComputerRecords({ settings, general: DEFAULT_GENERAL, categories: rdFrom(undefined).categories, people: [], templates: defaultTemplates(), lectures: [], days: {} }, now, pc.id)
  const put = (rel: string, value: unknown) => drive.put(`${folder}/${rel}`, JSON.stringify(value, null, 2))
  for (const r of records) put(r.rel, r.value)
  put(paths.day(today), { schema: 1, date: today, dayType: 'zwykly', wakeMin: 4 * 60, sessions: Object.fromEntries(DEFAULT_SESSIONS.map((s) => [s.id, 'no'])), blocks: blocks.today })
  put(paths.day(addDays(today, 1)), { schema: 1, date: addDays(today, 1), wakeMin: 12 * 60, ...(blocks.tomorrow ? { blocks: blocks.tomorrow } : {}) })
  const at = now - 2 * 3_600_000
  put(paths.presence(pc.id), { format: 1, computer: pc.id, name: pc.name, appVersion: pc.appVersion, rulesVersion: 1, lastPresence: at, state: pc.state ?? 'closed', seenLeader: pc.id, settled: true, lastEvents: {}, writtenAt: at })
  return { today }
}
