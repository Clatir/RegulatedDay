// adapted from FI tests/mobile/fakeGraph.ts @ adfd8dd
// A fake OneDrive behind Microsoft Graph for the phone's tests (T4000): a drive in memory with the endpoints the sync
// uses – items by path and id, children, delta with pages and links, downloads through links, uploads with If-Match and
// conflict behaviour, upload sessions of large files (a simple upload over 4 MiB refused – 413; a part sent again – 416, the
// session's state and its cancelling), removals, folders, the search (RD: the folders with `rd.json`, D811); throttling,
// failures (before a request or after it was done – the answer lost) and expired links on demand. The tests write the computer's side straight into the drive (`put`, `remove`, `rename`).
import type { Http, HttpRequest, HttpResponse } from '../../src/mobile/sync/http'

interface FakeItem {
  id: string
  name: string
  parentId: string | null
  folder: boolean
  data: Uint8Array | null
  version: number
  content: number
  deleted: boolean
  changed: number
}

interface UploadSession {
  baseId: string
  rel: string
  match: string | undefined
  behavior: string
  chunks: Uint8Array[]
  next: number
  /** The file's size (known from the first part). */
  total: number | null
}

const enc = new TextEncoder()
const dec = new TextDecoder()

/** The largest simple upload the fake takes (Graph's documented limit of a PUT `/content` for older accounts). */
export const FAKE_SIMPLE_UPLOAD_MAX = 4 * 1024 * 1024

export class FakeDrive {
  readonly base: string
  readonly items = new Map<string, FakeItem>()
  readonly rootId = 'DRIVE-ROOT'
  private seq = 0
  private nextId = 1
  /** Items per delta page. */
  pageSize = 1000
  /** Make the parent folders of a path upload (OneDrive does); false – 404 like a stricter server. */
  autoFolders = true
  /** Delta links issued before this change number are refused (410 resyncRequired). */
  expireBefore = 0
  /** The incremental delta's order reversed (a child before its new parent – the sync must not care). */
  reverseDelta = false
  /**
   * OneDrive Personal as it answers since 2025 (T4373, T4374): the delta gives the ids (its items', their parents') in
   * lower case – the item, its children and the search in upper case; the delta and a `$select` give no download link.
   * Ids in requests are taken in either case.
   */
  personal = false
  /** Items the delta leaves out (an answer whose items the sync could not place – the first copy without `rd.json`). */
  readonly hiddenFromDelta = new Set<string>()
  /** The requests seen (method and path), for assertions. */
  readonly log: string[] = []
  private throttle: { count: number; status: number; retryAfter: number } | null = null
  private fail: Array<{ match: RegExp; status: number; times: number }> = []
  private failDone: Array<{ match: RegExp; status: number; times: number }> = []
  /** No connection at all. */
  offline = false
  /** The access token the API accepts (401 for others). */
  token = 'token-1'
  /** The signed-in account's id (`/me`). */
  userId = 'user-1'
  /** The refresh tokens the token endpoint accepts → the access token it gives. */
  readonly refresh = new Map<string, string>([['refresh-1', 'token-1']])
  /** Downloads through a link of an older version are refused (an expired link). */
  strictLinks = true
  /** Items the search does not find yet (OneDrive indexes a new file with a delay). */
  readonly hiddenFromSearch = new Set<string>()
  /** Upload sessions open (large files). */
  readonly sessions = new Map<string, UploadSession>()
  private nextSession = 1

  constructor(base = 'https://graph.fake/v1.0') {
    this.base = base
    this.items.set(this.rootId, { id: this.rootId, name: 'root', parentId: null, folder: true, data: null, version: 1, content: 1, deleted: false, changed: 0 })
  }

  // ------------------------------------------------------------------ the computer's side

  private id(): string {
    return `ITEM-${String(this.nextId++).padStart(5, '0')}`
  }

  private touch(it: FakeItem, content: boolean): void {
    it.version++
    if (content) it.content++
    it.changed = ++this.seq
  }

  private childOf(parentId: string, name: string): FakeItem | undefined {
    for (const it of this.items.values()) if (!it.deleted && it.parentId === parentId && it.name.toLowerCase() === name.toLowerCase()) return it
    return undefined
  }

  /** An item by its path from the drive's root ('' = the root). */
  find(path: string): FakeItem | undefined {
    let cur = this.items.get(this.rootId)!
    for (const part of path.split('/').filter(Boolean)) {
      const next = this.childOf(cur.id, part)
      if (!next) return undefined
      cur = next
    }
    return cur
  }

  mkdirp(path: string): FakeItem {
    let cur = this.items.get(this.rootId)!
    for (const part of path.split('/').filter(Boolean)) {
      let next = this.childOf(cur.id, part)
      if (!next) {
        next = { id: this.id(), name: part, parentId: cur.id, folder: true, data: null, version: 1, content: 1, deleted: false, changed: ++this.seq }
        this.items.set(next.id, next)
      }
      cur = next
    }
    return cur
  }

  /** A file written (made or changed) – by a computer. */
  put(path: string, data: string | Uint8Array): FakeItem {
    const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
    const name = path.slice(path.lastIndexOf('/') + 1)
    const parent = this.mkdirp(dir)
    const bytes = typeof data === 'string' ? enc.encode(data) : new Uint8Array(data)
    let it = this.childOf(parent.id, name)
    if (it) {
      it.data = bytes
      this.touch(it, true)
    } else {
      it = { id: this.id(), name, parentId: parent.id, folder: false, data: bytes, version: 1, content: 1, deleted: false, changed: ++this.seq }
      this.items.set(it.id, it)
    }
    return it
  }

  read(path: string): string | null {
    const it = this.find(path)
    return it && !it.folder && it.data ? dec.decode(it.data) : null
  }

  /** A file or folder removed (a folder with everything under it – delta reports only the folder). */
  remove(path: string): void {
    const it = this.find(path)
    if (!it) throw new Error(`no ${path}`)
    this.removeItem(it)
  }

  private removeItem(it: FakeItem): void {
    const stack = [it]
    while (stack.length) {
      const cur = stack.pop()!
      cur.deleted = true
      for (const child of this.items.values()) if (!child.deleted && child.parentId === cur.id) stack.push(child)
    }
    it.changed = ++this.seq
  }

  /** A file brought back from the recycle bin (its id kept), at its old place or at `path`. */
  restore(id: string, path?: string): void {
    const it = this.items.get(id)
    if (!it || !it.deleted) throw new Error(`no removed ${id}`)
    if (path) {
      const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
      it.parentId = this.mkdirp(dir).id
      it.name = path.slice(path.lastIndexOf('/') + 1)
    }
    it.deleted = false
    this.touch(it, false)
  }

  /** Renamed or moved (children keep their ids – delta reports only the item itself). */
  rename(path: string, newPath: string): void {
    const it = this.find(path)
    if (!it) throw new Error(`no ${path}`)
    const dir = newPath.includes('/') ? newPath.slice(0, newPath.lastIndexOf('/')) : ''
    it.parentId = this.mkdirp(dir).id
    it.name = newPath.slice(newPath.lastIndexOf('/') + 1)
    this.touch(it, false)
  }

  /** Every file's path under a folder (relative to it). */
  files(folder: string): string[] {
    const base = this.find(folder)
    if (!base) return []
    const out: string[] = []
    const walk = (id: string, prefix: string) => {
      for (const it of this.items.values()) {
        if (it.deleted || it.parentId !== id) continue
        const p = prefix ? `${prefix}/${it.name}` : it.name
        if (it.folder) walk(it.id, p)
        else out.push(p)
      }
    }
    walk(base.id, '')
    return out.sort()
  }

  throttleNext(count: number, retryAfter = 1, status = 429): void {
    this.throttle = { count, status, retryAfter }
  }

  failWhen(match: RegExp, status: number, times = 1): void {
    this.fail.push({ match, status, times })
  }

  /** The request is done, but its answer is lost: a server's error comes instead (`times` requests matching). */
  failAfter(match: RegExp, status: number, times = 1): void {
    this.failDone.push({ match, status, times })
  }

  // ------------------------------------------------------------------ Graph

  /** The path of an item's folder as Graph gives it (`/drive/root:` or `/drive/root:/A/B`). */
  private parentPath(it: FakeItem): string {
    const names: string[] = []
    for (let p = it.parentId; p && p !== this.rootId; p = this.items.get(p)?.parentId ?? null) names.unshift(this.items.get(p)!.name)
    return `/drive/root:${names.length ? `/${names.map(encodeURIComponent).join('/')}` : ''}`
  }

  private json(it: FakeItem): Record<string, unknown> {
    const out: Record<string, unknown> = { id: it.id, name: it.name, eTag: `"{${it.id}},${it.version}"`, cTag: `"c:{${it.id}},${it.content}"`, parentReference: it.parentId ? { id: it.parentId, driveId: 'drive', path: this.parentPath(it) } : undefined }
    if (it.folder) out.folder = { childCount: [...this.items.values()].filter((c) => !c.deleted && c.parentId === it.id).length }
    else {
      out.file = { mimeType: 'application/json' }
      out.size = it.data?.length ?? 0
      out['@microsoft.graph.downloadUrl'] = `${this.base}/__download/${it.id}?c=${it.content}`
    }
    return out
  }

  private under(it: FakeItem, folderId: string): boolean {
    for (let p: string | null = it.id; p; p = this.items.get(p)?.parentId ?? null) if (p === folderId) return true
    return false
  }

  private depth(it: FakeItem): number {
    let n = 0
    for (let p = it.parentId; p; p = this.items.get(p)?.parentId ?? null) n++
    return n
  }

  private resolve(baseId: string, rel: string): FakeItem | undefined {
    let cur = this.items.get(baseId)
    if (!cur || cur.deleted) return undefined
    for (const part of rel.split('/').filter(Boolean)) {
      const next = this.childOf(cur.id, decodeURIComponent(part))
      if (!next) return undefined
      cur = next
    }
    return cur
  }

  private ok(status: number, body?: unknown, headers: Record<string, string> = {}): HttpResponse {
    return { status, headers: { 'content-type': 'application/json', ...headers }, json: body }
  }

  private error(status: number, code: string, headers: Record<string, string> = {}): HttpResponse {
    return this.ok(status, { error: { code, message: code } }, headers)
  }

  readonly http: Http = async (req: HttpRequest) => {
    const res = await this.handle(req)
    const what = `${req.method} ${decodeURIComponent(new URL(req.url).pathname.replace(/^\/v1\.0/, ''))}`
    for (const f of this.failDone)
      if (f.times > 0 && f.match.test(what)) {
        f.times--
        return this.error(f.status, `lost${f.status}`)
      }
    return res
  }

  private async handle(req: HttpRequest): Promise<HttpResponse> {
    if (this.offline) throw new (await import('../../src/mobile/sync/http')).NetworkError()
    const url = new URL(req.url)
    const path = decodeURIComponent(url.pathname.replace(/^\/v1\.0/, '')).replace(/^(\/me\/drive\/items\/|\/__download\/)([^/:?]+)/, (_, pre: string, id: string) => `${pre}${this.canon(id)}`)
    this.log.push(`${req.method} ${path}`)
    if (path === '/__token' || path === '/token') return this.tokenEndpoint(req)
    for (const f of this.fail)
      if (f.times > 0 && f.match.test(`${req.method} ${path}`)) {
        f.times--
        return this.error(f.status, `fail${f.status}`)
      }
    if (this.throttle && this.throttle.count > 0 && !path.startsWith('/__download')) {
      this.throttle.count--
      return this.error(this.throttle.status, 'activityLimitReached', { 'retry-after': String(this.throttle.retryAfter) })
    }
    if (path.startsWith('/__upload/')) return this.session(path.slice('/__upload/'.length), req)
    if (path.startsWith('/__download/')) {
      const it = this.items.get(path.slice('/__download/'.length))
      if (!it || it.deleted || !it.data) return this.error(404, 'itemNotFound')
      if (this.strictLinks && Number(url.searchParams.get('c')) !== it.content) return this.error(410, 'gone')
      return { status: 200, headers: { 'content-type': 'application/octet-stream' }, bytes: new Uint8Array(it.data) }
    }
    if (req.headers?.Authorization !== `Bearer ${this.token}`) return this.error(401, 'InvalidAuthenticationToken')
    let m: RegExpExecArray | null
    if (path === '/me') return this.ok(200, { id: this.userId, displayName: 'Konto Testowe', userPrincipalName: this.userId === 'user-1' ? 'konto@example.com' : 'ktos@example.com' })
    if (path === '/me/drive/root') return this.ok(200, this.json(this.items.get(this.rootId)!))
    if ((m = /^\/me\/drive\/root\/search\(q='(.*)'\)$/.exec(path))) {
      // Names only (OneDrive also matches contents – the caller filters by name).
      const q = m[1]!.replace(/''/g, "'").toLowerCase()
      const found = [...this.items.values()].filter((it) => !it.deleted && it.id !== this.rootId && it.name.toLowerCase().includes(q) && !this.hiddenFromSearch.has(it.id))
      return this.ok(200, { value: found.map((it) => this.json(it)) })
    }
    if ((m = /^\/me\/drive\/root:\/(.+?):?$/.exec(path))) {
      const it = this.resolve(this.rootId, m[1]!)
      return it ? this.ok(200, this.json(it)) : this.error(404, 'itemNotFound')
    }
    if ((m = /^\/me\/drive\/items\/([^/:]+):\/(.+?):\/content$/.exec(path)) && req.method === 'PUT') return this.upload(m[1]!, m[2]!, url, req)
    if ((m = /^\/me\/drive\/items\/([^/:]+):\/(.+?):\/createUploadSession$/.exec(path)) && req.method === 'POST') return this.createSession(m[1]!, m[2]!, req)
    if ((m = /^\/me\/drive\/items\/([^/:]+):\/(.+?):?$/.exec(path))) {
      const it = this.resolve(m[1]!, m[2]!)
      return it ? this.ok(200, this.json(it)) : this.error(404, 'itemNotFound')
    }
    if ((m = /^\/me\/drive\/items\/([^/:]+)\/children$/.exec(path))) {
      const parent = this.items.get(m[1]!)
      if (!parent || parent.deleted) return this.error(404, 'itemNotFound')
      if (req.method === 'POST') {
        const body = JSON.parse(typeof req.body === 'string' ? req.body : dec.decode(req.body!)) as { name: string }
        if (this.childOf(parent.id, body.name)) return this.error(409, 'nameAlreadyExists')
        const it: FakeItem = { id: this.id(), name: body.name, parentId: parent.id, folder: true, data: null, version: 1, content: 1, deleted: false, changed: ++this.seq }
        this.items.set(it.id, it)
        return this.ok(201, this.json(it))
      }
      return this.ok(200, { value: [...this.items.values()].filter((c) => !c.deleted && c.parentId === parent.id).map((c) => this.json(c)) })
    }
    if ((m = /^\/me\/drive\/items\/([^/:]+)\/delta$/.exec(path))) return this.delta(m[1]!, url)
    if ((m = /^\/me\/drive\/items\/([^/:]+)\/content$/.exec(path)) && req.method === 'GET') {
      const it = this.items.get(m[1]!)
      if (!it || it.deleted || !it.data) return this.error(404, 'itemNotFound')
      return { status: 200, headers: { 'content-type': 'application/octet-stream' }, bytes: new Uint8Array(it.data) }
    }
    if ((m = /^\/me\/drive\/items\/([^/:]+)$/.exec(path))) {
      const it = this.items.get(m[1]!)
      if (!it || it.deleted) return this.error(404, 'itemNotFound')
      if (req.method === 'DELETE') {
        const match = req.headers?.['If-Match']
        if (match && match !== this.json(it).eTag) return this.error(412, 'preconditionFailed')
        this.removeItem(it)
        return { status: 204, headers: {} }
      }
      const out = this.json(it)
      if (this.personal && url.searchParams.has('$select')) delete out['@microsoft.graph.downloadUrl']
      return this.ok(200, out)
    }
    return this.error(400, `unknown ${req.method} ${path}`)
  }

  private upload(baseId: string, rel: string, url: URL, req: HttpRequest): HttpResponse {
    const bytes = typeof req.body === 'string' ? enc.encode(req.body) : new Uint8Array(req.body ?? new Uint8Array())
    if (bytes.length > FAKE_SIMPLE_UPLOAD_MAX) return this.error(413, 'requestEntityTooLarge')
    return this.commit(baseId, rel, bytes, req.headers?.['If-Match'], url.searchParams.get('@microsoft.graph.conflictBehavior') ?? 'replace')
  }

  /** A large file's upload session: the version it replaces and the conflict behaviour checked now and at the last part. */
  private createSession(baseId: string, rel: string, req: HttpRequest): HttpResponse {
    const base = this.items.get(baseId)
    if (!base || base.deleted) return this.error(404, 'itemNotFound')
    const body = JSON.parse(typeof req.body === 'string' ? req.body : dec.decode(req.body ?? new Uint8Array())) as { item?: Record<string, string> }
    const behavior = body.item?.['@microsoft.graph.conflictBehavior'] ?? 'replace'
    const match = req.headers?.['If-Match']
    const existing = this.resolve(baseId, rel)
    if (match && (!existing || match !== this.json(existing).eTag)) return this.error(412, 'preconditionFailed')
    if (!match && existing && behavior === 'fail') return this.error(409, 'nameAlreadyExists')
    const sid = `S${this.nextSession++}`
    this.sessions.set(sid, { baseId, rel, match, behavior, chunks: [], next: 0, total: null })
    return this.ok(200, { uploadUrl: `${this.base}/__upload/${sid}`, expirationDateTime: '2099-01-01T00:00:00Z', nextExpectedRanges: ['0-'] })
  }

  /** A session's address (no token – it is pre-authenticated): a part (PUT), its state (GET), its cancelling (DELETE). */
  private session(sid: string, req: HttpRequest): HttpResponse {
    const session = this.sessions.get(sid)
    if (!session) return this.error(404, 'itemNotFound')
    if (req.headers?.Authorization) return this.error(401, 'unauthenticated')
    if (req.method === 'DELETE') {
      this.sessions.delete(sid)
      return { status: 204, headers: {} }
    }
    if (req.method === 'GET') return this.ok(200, { expirationDateTime: '2099-01-01T00:00:00Z', nextExpectedRanges: [session.total == null ? `${session.next}-` : `${session.next}-${session.total - 1}`] })
    if (req.method !== 'PUT') return this.error(405, 'methodNotAllowed')
    return this.uploadChunk(sid, session, req)
  }

  /** One part of a session (`Content-Range: bytes a-b/total`): a range other than the next expected one – 416. */
  private uploadChunk(sid: string, session: UploadSession, req: HttpRequest): HttpResponse {
    const range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(req.headers?.['Content-Range'] ?? '')
    const bytes = typeof req.body === 'string' ? enc.encode(req.body) : new Uint8Array(req.body ?? new Uint8Array())
    if (!range || Number(range[1]) !== session.next || Number(range[2]) - Number(range[1]) + 1 !== bytes.length) return this.error(416, 'invalidRange')
    if (bytes.length % (320 * 1024) !== 0 && Number(range[2]) + 1 !== Number(range[3])) return this.error(400, 'invalidChunkSize')
    session.chunks.push(bytes)
    session.next += bytes.length
    const total = Number(range[3])
    session.total = total
    if (session.next < total) return this.ok(202, { expirationDateTime: '2099-01-01T00:00:00Z', nextExpectedRanges: [`${session.next}-`] })
    this.sessions.delete(sid)
    const all = new Uint8Array(total)
    let at = 0
    for (const c of session.chunks) {
      all.set(c, at)
      at += c.length
    }
    return this.commit(session.baseId, session.rel, all, session.match, session.behavior)
  }

  private commit(baseId: string, rel: string, bytes: Uint8Array, match: string | undefined, behavior: string): HttpResponse {
    const base = this.items.get(baseId)
    if (!base || base.deleted) return this.error(404, 'itemNotFound')
    const parts = rel.split('/').map((p) => decodeURIComponent(p))
    const name = parts.pop()!
    let parent = base
    for (const part of parts) {
      let next = this.childOf(parent.id, part)
      if (!next) {
        // A precondition that fails changes nothing (RFC 9110 – no folders made for a file that is not there).
        if (match) return this.error(412, 'preconditionFailed')
        if (!this.autoFolders) return this.error(404, 'itemNotFound')
        next = { id: this.id(), name: part, parentId: parent.id, folder: true, data: null, version: 1, content: 1, deleted: false, changed: ++this.seq }
        this.items.set(next.id, next)
      }
      parent = next
    }
    const existing = this.childOf(parent.id, name)
    if (!existing) {
      if (match) return this.error(412, 'preconditionFailed')
      const it: FakeItem = { id: this.id(), name, parentId: parent.id, folder: false, data: bytes, version: 1, content: 1, deleted: false, changed: ++this.seq }
      this.items.set(it.id, it)
      return this.ok(201, this.json(it))
    }
    if (match && match !== this.json(existing).eTag) return this.error(412, 'preconditionFailed')
    if (!match && behavior === 'fail') return this.error(409, 'nameAlreadyExists')
    existing.data = bytes
    this.touch(existing, true)
    return this.ok(200, this.json(existing))
  }

  private delta(folderId: string, url: URL): HttpResponse {
    const folder = this.items.get(folderId)
    if (!folder || folder.deleted) return this.error(404, 'itemNotFound')
    const token = url.searchParams.get('token')
    const skip = Number(url.searchParams.get('skip') ?? 0)
    let list: FakeItem[]
    if (token == null || token === 'latest-full') {
      list = [...this.items.values()].filter((it) => !it.deleted && this.under(it, folderId)).sort((a, b) => this.depth(a) - this.depth(b) || (a.id < b.id ? -1 : 1))
    } else {
      const since = Number(token)
      if (since < this.expireBefore) return this.error(410, 'resyncRequired')
      list = [...this.items.values()]
        .filter((it) => it.changed > since && (this.under(it, folderId) || (it.deleted && this.wasUnder(it, folderId))))
        // A removed folder's children are not reported (as OneDrive does).
        .filter((it) => !(it.deleted && it.parentId && this.items.get(it.parentId)?.deleted && this.items.get(it.parentId)!.changed === it.changed))
        .sort((a, b) => a.changed - b.changed)
      if (this.reverseDelta) list.reverse()
    }
    list = list.filter((it) => !this.hiddenFromDelta.has(it.id))
    const page = list.slice(skip, skip + this.pageSize)
    const value = page.map((it) => (it.deleted ? { id: it.id, deleted: { state: 'deleted' }, parentReference: { id: it.parentId } } : this.json(it))).map((v) => (this.personal ? this.personalDelta(v) : v))
    const more = skip + this.pageSize < list.length
    const own = `${this.base}/me/drive/items/${folderId}/delta`
    return this.ok(200, more ? { value, '@odata.nextLink': `${own}?token=${token ?? 'latest-full'}&skip=${skip + this.pageSize}` } : { value, '@odata.deltaLink': `${own}?token=${this.seq}` })
  }

  /** An item of the delta as OneDrive Personal gives it: ids in lower case, no download link. */
  private personalDelta(v: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = { ...v, id: String(v.id).toLowerCase() }
    const p = v.parentReference as { id?: string } | undefined
    if (p?.id) out.parentReference = { ...p, id: p.id.toLowerCase() }
    delete out['@microsoft.graph.downloadUrl']
    return out
  }

  /** An item's id as the fake keeps it – a request may give it in either case (OneDrive takes both). */
  private canon(id: string): string {
    if (this.items.has(id)) return id
    const low = id.toLowerCase()
    for (const k of this.items.keys()) if (k.toLowerCase() === low) return k
    return id
  }

  private wasUnder(it: FakeItem, folderId: string): boolean {
    for (let p: string | null = it.parentId; p; p = this.items.get(p)?.parentId ?? null) if (p === folderId) return true
    return false
  }

  private tokenEndpoint(req: HttpRequest): HttpResponse {
    const form = new URLSearchParams(typeof req.body === 'string' ? req.body : dec.decode(req.body ?? new Uint8Array()))
    if (form.get('grant_type') === 'refresh_token') {
      const access = this.refresh.get(form.get('refresh_token') ?? '')
      if (!access) return this.ok(400, { error: 'invalid_grant', error_description: 'AADSTS70000: refresh token revoked' })
      return this.ok(200, { access_token: access, refresh_token: form.get('refresh_token'), expires_in: 3600, token_type: 'Bearer' })
    }
    if (form.get('grant_type') === 'authorization_code' && form.get('code') === 'code-1' && form.get('code_verifier')) {
      return this.ok(200, { access_token: this.token, refresh_token: 'refresh-1', expires_in: 3600, token_type: 'Bearer' })
    }
    return this.ok(400, { error: 'invalid_request' })
  }
}
