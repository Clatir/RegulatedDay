// adapted from FI src/mobile/sync/http.ts @ adfd8dd
/**
 * The phone's HTTP (T4000): on the device the native one of Capacitor (no CORS, no Origin header – the token endpoint of
 * Microsoft refuses a web page's request for an app's code); in the browser of the tests `fetch` to the fake OneDrive.
 */

export interface HttpRequest {
  method: 'GET' | 'PUT' | 'POST' | 'DELETE' | 'PATCH'
  url: string
  headers?: Record<string, string>
  body?: Uint8Array | string
  /** What the body of the answer is wanted as (JSON is parsed when it is JSON). */
  responseType?: 'json' | 'bytes'
}

export interface HttpResponse {
  status: number
  headers: Record<string, string>
  /** The parsed JSON of a JSON answer (also of an error). */
  json?: unknown
  bytes?: Uint8Array
}

export type Http = (req: HttpRequest) => Promise<HttpResponse>

/** No connection (airplane mode, no signal): the sync waits and tries again. */
export class NetworkError extends Error {
  constructor(message = 'Brak połączenia z internetem.') {
    super(message)
    this.name = 'NetworkError'
  }
}

/**
 * A request given up for no answer in time (`fetchHttp`, P-14): no connection as any other – but never a refusal of the item
 * asked for (`GraphClient.content`), and a large file's upload that did not make it is that file's failure (the engine's push).
 */
export class TimeoutError extends NetworkError {
  constructor(message = TIMEOUT_TEXT) {
    super(message)
    this.name = 'TimeoutError'
  }
}

function lowerHeaders(h: Headers | Record<string, string> | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  if (!h) return out
  if (typeof (h as Headers).forEach === 'function' && !(h as Record<string, string>).constructor?.name?.startsWith('Object')) {
    ;(h as Headers).forEach((v, k) => (out[k.toLowerCase()] = v))
    return out
  }
  for (const [k, v] of Object.entries(h as Record<string, string>)) out[k.toLowerCase()] = String(v)
  return out
}

const TIMEOUT_TEXT = 'Brak odpowiedzi OneDrive (połączenie zerwane albo bardzo wolne).'

const isJson = (headers: Record<string, string>) => /json/i.test(headers['content-type'] ?? '')

/** The longest wait for an answer to begin (P-14), and for the next bytes of its body. */
export const REPLY_MS = 60_000
/**
 * The slowest upload still waited for: one more second for every this many bytes of a request's body (P-14) – a mobile uplink
 * of a weak signal sends a few KiB a second; a part of 3.2 MiB (`UPLOAD_PART`) waits up to ~14 min.
 */
export const UPLOAD_BYTES_PER_S = 4 * 1024

/** The wait for an answer to a request with `sent` bytes of body (P-14): `REPLY_MS`, a second more per `UPLOAD_BYTES_PER_S`. */
const replyLimitMs = (sent: number) => REPLY_MS + Math.ceil(sent / UPLOAD_BYTES_PER_S) * 1000

/** An answer's body, read while its bytes keep coming: `arm` before each read (no bytes in time – the request is aborted). */
async function bodyOf(res: Response, arm: () => void): Promise<Uint8Array> {
  if (!res.body) return new Uint8Array(await res.arrayBuffer())
  const reader = res.body.getReader()
  const parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    arm()
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    size += value.length
  }
  const out = new Uint8Array(size)
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

/**
 * `fetch` (WKWebView on the phone, the tests' browser and Node). A connection dead without an error never holds the sync
 * (P-14 – WebKit's own limit on iOS is endless): no answer within `REPLY_MS` (and a second more per `UPLOAD_BYTES_PER_S` of the
 * body sent), or no bytes of its body for `REPLY_MS` – the request is aborted, a `TimeoutError` (a `NetworkError`, as a body
 * that breaks off).
 */
export const fetchHttp: Http = async (req) => {
  const ctrl = new AbortController()
  let timer: ReturnType<typeof setTimeout> | null = null
  const arm = (ms: number) => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => ctrl.abort(), ms)
  }
  const sent = req.body == null ? 0 : typeof req.body === 'string' ? req.body.length : req.body.length
  try {
    let res: Response
    try {
      arm(replyLimitMs(sent))
      res = await fetch(req.url, { method: req.method, headers: req.headers, body: req.body as BodyInit | undefined, redirect: 'follow', signal: ctrl.signal })
    } catch (e) {
      if (ctrl.signal.aborted) throw new TimeoutError()
      throw new NetworkError(e instanceof Error ? `Brak połączenia (${e.message}).` : undefined)
    }
    const headers = lowerHeaders(res.headers)
    let buf: Uint8Array
    try {
      buf = await bodyOf(res, () => arm(REPLY_MS))
    } catch (e) {
      if (ctrl.signal.aborted) throw new TimeoutError()
      throw new NetworkError(e instanceof Error ? `Połączenie przerwane (${e.message}).` : undefined)
    }
    return answerOf(req, res.status, headers, buf)
  } finally {
    if (timer) clearTimeout(timer)
  }
}

function answerOf(req: HttpRequest, status: number, headers: Record<string, string>, buf: Uint8Array): HttpResponse {
  const out: HttpResponse = { status, headers }
  if (req.responseType === 'bytes' && status >= 200 && status < 300) out.bytes = buf
  else if (buf.length && isJson(headers)) {
    try {
      out.json = JSON.parse(new TextDecoder().decode(buf))
    } catch {
      /* a broken answer: no JSON */
    }
  }
  return out
}

function toBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

function fromBase64(b64: string): Uint8Array {
  const s = atob(b64)
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}

/**
 * The native HTTP of Capacitor (`CapacitorHttp`): bodies go as base64 (`dataType: 'file'` is not used – bytes stay
 * bytes), answers wanted as bytes come as base64 too.
 *
 * TE-1 (adapted from FI src/mobile/sync/http.ts @ 8ebcf98, T685): a limit of time as `fetchHttp`'s – the token's requests (a run's
 * renewal, signing in) never wait Capacitor's 600 s. The native side is told it (`connectTimeout`, `readTimeout`: no bytes for
 * `REPLY_MS`; none given – 600 s), and the request is given up here too after `REPLY_MS` (a second more per `UPLOAD_BYTES_PER_S` of
 * the body), whatever the plugin does – a `TimeoutError` (the native request cannot be aborted from here; its late answer is ignored).
 */
export function capacitorHttp(request: (opts: Record<string, unknown>) => Promise<{ status: number; headers: Record<string, string>; data: unknown }>): Http {
  return async (req) => {
    const headers = { ...(req.headers ?? {}) }
    const sent = req.body == null ? 0 : req.body.length
    const limit = replyLimitMs(sent)
    const opts: Record<string, unknown> = {
      url: req.url,
      method: req.method,
      headers,
      responseType: req.responseType === 'bytes' ? 'arraybuffer' : 'text',
      connectTimeout: REPLY_MS,
      readTimeout: REPLY_MS
    }
    if (req.body != null) {
      if (typeof req.body === 'string') opts.data = req.body
      else {
        // A file's bytes: sent as they are (base64 over the bridge, decoded by the native side).
        opts.data = toBase64(req.body)
        opts.dataType = 'file'
      }
    }
    let res: { status: number; headers: Record<string, string>; data: unknown }
    let timer: ReturnType<typeof setTimeout> | null = null
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new TimeoutError()), limit)
    })
    try {
      res = await Promise.race([request(opts), late])
    } catch (e) {
      if (e instanceof TimeoutError) throw e
      throw new NetworkError(e instanceof Error ? `Brak połączenia (${e.message}).` : undefined)
    } finally {
      if (timer) clearTimeout(timer)
    }
    const h = lowerHeaders(res.headers)
    const out: HttpResponse = { status: res.status, headers: h }
    if (req.responseType === 'bytes' && res.status >= 200 && res.status < 300) out.bytes = typeof res.data === 'string' ? fromBase64(res.data) : new Uint8Array(res.data as ArrayBuffer)
    else if (typeof res.data === 'string' && res.data && isJson(h)) {
      try {
        out.json = JSON.parse(res.data)
      } catch {
        /* no JSON */
      }
    } else if (res.data && typeof res.data === 'object') out.json = res.data
    return out
  }
}
