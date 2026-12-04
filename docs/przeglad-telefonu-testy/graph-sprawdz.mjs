// Sprawdzenie prawdziwego OneDrive Personal dla przeglądu telefonu (docs/przeglad-telefonu-wyniki.md, „Do sprawdzenia”, kroki 1–8).
// Logowanie kodem urządzenia na kliencie telefonu (RD_CLIENT_ID, tenant consumers, te same zakresy). Token tylko w pamięci.
// Folder danych: wyłącznie GET. Zapisy: tylko w folderach testowych tworzonych przez skrypt (strażnik `guard`).
// Uruchomienie (PowerShell; wynik 3.12 – w raporcie, rozdział „Wyniki sprawdzenia na prawdziwym koncie”):
//   $env:RD_CLIENT_ID = (gh variable get RD_CLIENT_ID -R Clatir/RegulatedDay).Trim()
//   $env:DATA_REL = "<folder danych względem korzenia OneDrive>"   # gdy wyszukiwanie OneDrive zawiedzie (P-45)
//   $env:OUT_DIR = "<katalog poza repozytorium>"; node docs/przeglad-telefonu-testy/graph-sprawdz.mjs
// Wypisuje kod do https://www.microsoft.com/link; surowe.json (pełne odpowiedzi, z identyfikatorami) – nigdy do repozytorium.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const CLIENT = process.env.RD_CLIENT_ID
const OUT = process.env.OUT_DIR
const AUTH = 'https://login.microsoftonline.com/consumers/oauth2/v2.0'
const SCOPES = 'Files.ReadWrite offline_access User.Read'
const G = 'https://graph.microsoft.com/v1.0'
const TEST = 'rd-test-przeglad'
const OUTSIDE = 'rd-test-przeglad-poza'
if (!CLIENT || !OUT) throw new Error('brak RD_CLIENT_ID albo OUT_DIR')
if (/[\/]RegulatedDay[^\/]*([\/]|$)|[\/]worktrees[\/]/i.test(OUT) || OUT.startsWith(process.cwd())) throw new Error('OUT_DIR musi być poza repozytorium (surowe.json ma identyfikatory i linki pobrania)')
mkdirSync(OUT, { recursive: true })

const raw = { calls: [] } // pełne odpowiedzi – tylko lokalnie (scratchpad)
const sum = {} // wnioski bez identyfikatorów
const say = (...a) => console.log(...a)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let token = null
// Błąd sieci (DNS, zerwane połączenie) – ponowienie zamiast przerwania całego sprawdzenia.
async function netFetch(url, init) {
  for (let i = 0; ; i++) {
    try {
      return await fetch(url, init)
    } catch (e) {
      if (i >= 8) throw new Error(`sieć: ${e?.cause?.code ?? e?.message}`)
      console.log(`SIEC: ${e?.cause?.code ?? e?.message} – ponawiam (${i + 1})`)
      await sleep(3000 * (i + 1))
    }
  }
}

// ---- postacie (bez ujawniania wartości) ----
const idOf = (id) => id.toLowerCase()
function shape(id) {
  if (typeof id !== 'string') return 'brak'
  const m = /^([0-9A-Za-z]+)!(.+)$/.exec(id)
  if (m) {
    const d = m[1]
    const kase = /[A-F]/.test(d) && !/[a-f]/.test(d) ? 'WIELKIE' : /[a-f]/.test(d) && !/[A-F]/.test(d) ? 'małe' : /[A-Fa-f]/.test(d) ? 'mieszane' : 'same cyfry'
    const tail = /^\d+$/.test(m[2]) ? 'liczba' : /^s[0-9a-f]+$/i.test(m[2]) ? `s+hex(${m[2].length})` : `inne(${m[2].length})`
    return `dysk ${d.length} zn.${d.startsWith('0') ? ', 0 na początku' : ''}, ${kase} ! ${tail}`
  }
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return 'GUID'
  if (/^[0-9A-Fa-f]+$/.test(id)) return `hex ${id.length} zn.${id.startsWith('0') ? ', 0 na początku' : ''}, ${/[A-F]/.test(id) ? 'WIELKIE' : 'małe/cyfry'}`
  return `inne (${id.length} zn.)`
}
function tagKey(tag) {
  if (/^"?(c:)?\{[0-9a-f-]+\},\d+"?$/i.test(tag)) return tag.toLowerCase()
  const m = /^"?a([A-Za-z0-9+/_-]+=*)"?$/.exec(tag)
  if (!m) return tag
  try {
    const text = atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))
    const v = /^([a-z]:)?(.+)\.(\d+)$/i.exec(text)
    return v && v[2].includes('!') ? `a:${(v[1] ?? '').toLowerCase()}${idOf(v[2])}.${v[3]}` : tag
  } catch {
    return tag
  }
}
function tagShape(tag) {
  if (typeof tag !== 'string') return 'brak'
  if (/^"?\{[0-9a-f-]+\},\d+"?$/i.test(tag)) return 'GUID,n'
  if (/^"?c:\{[0-9a-f-]+\},\d+"?$/i.test(tag)) return 'c:GUID,n'
  const m = /^"?a([A-Za-z0-9+/_-]+=*)"?$/.exec(tag)
  if (m) {
    try {
      const text = atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))
      const v = /^([a-z]:)?(.+)\.(\d+)$/i.exec(text)
      if (v) return `a+base64(${v[1] ?? ''}${shape(v[2])}.n)`
    } catch {}
    return 'a+base64(?)'
  }
  return `inne(${tag.length})`
}
const cmp = (a, b) => (a == null || b == null ? 'brak' : a === b ? 'równe' : a.toLowerCase() === b.toLowerCase() ? 'tylko wielkość liter' : 'różne')
const cmpTag = (a, b) => (a == null || b == null ? 'brak' : a === b ? 'równe' : tagKey(a) === tagKey(b) ? 'równe po tagKey' : 'różne')
const count = (arr) => arr.reduce((m, k) => ((m[k] = (m[k] ?? 0) + 1), m), {})

// ---- logowanie ----
async function login() {
  const r = await netFetch(`${AUTH}/devicecode`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: CLIENT, scope: SCOPES }) })
  const j = await r.json()
  if (!r.ok) throw new Error(`devicecode: ${j.error} ${(j.error_description ?? '').split('\r\n')[0]}`)
  say(`KOD: ${j.user_code}`)
  say(`ADRES: ${j.verification_uri}`)
  say(`WAZNY_MIN: ${Math.round(j.expires_in / 60)}`)
  let interval = (j.interval ?? 5) * 1000
  const end = Date.now() + j.expires_in * 1000
  while (Date.now() < end) {
    await sleep(interval)
    const t = await netFetch(`${AUTH}/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:device_code', client_id: CLIENT, device_code: j.device_code }) })
    const tj = await t.json()
    if (t.ok) {
      token = tj.access_token
      say('ZALOGOWANO')
      return
    }
    if (tj.error === 'authorization_pending') continue
    if (tj.error === 'slow_down') {
      interval += 5000
      continue
    }
    throw new Error(`token: ${tj.error} ${(tj.error_description ?? '').split('\r\n')[0]}`)
  }
  throw new Error('kod wygasł')
}

// ---- strażnik zapisów ----
const testIds = new Set() // małymi literami
function guard(method, path, body) {
  if (method === 'GET') return
  if (path === '/me/drive/root/children') {
    if (method === 'POST' && body && (body.name === TEST || body.name === OUTSIDE)) return
    throw new Error(`STRAŻNIK: ${method} ${path} (${body?.name})`)
  }
  const m = /^\/me\/drive\/items\/([^/:?]+)/.exec(path)
  const id = m ? decodeURIComponent(m[1]).toLowerCase() : null
  if (!id || !testIds.has(id)) throw new Error(`STRAŻNIK: zapis poza folderem testowym zablokowany: ${method} ${path}`)
  const target = body?.parentReference?.id
  if (target && !testIds.has(target.toLowerCase())) throw new Error(`STRAŻNIK: przeniesienie poza foldery testowe: ${path}`)
}

async function g(method, path, { body, headers = {}, ctype } = {}) {
  guard(method, path.startsWith('http') ? '(link)' : path, body)
  if (path.startsWith('http') && method !== 'GET') throw new Error('STRAŻNIK: zapis pod pełnym adresem')
  const url = path.startsWith('http') ? path : G + path
  for (let attempt = 0; ; attempt++) {
    const h = { authorization: `Bearer ${token}`, ...headers }
    let payload
    if (body !== undefined) {
      h['content-type'] = ctype ?? 'application/json'
      payload = typeof body === 'string' ? body : JSON.stringify(body)
    }
    const r = await netFetch(url, { method, headers: h, body: payload, redirect: 'manual' })
    const text = await r.text()
    let json = null
    try {
      json = text ? JSON.parse(text) : null
    } catch {}
    const stripped = json ? JSON.parse(JSON.stringify(json, (k, v) => (k === '@microsoft.graph.downloadUrl' ? '(usunięty)' : v))) : json
    raw.calls.push({ method, path: path.startsWith('http') ? '(link)' : path, status: r.status, json: stripped })
    if ((r.status === 429 || r.status === 503) && attempt < 3) {
      await sleep(Number(r.headers.get('retry-after') ?? 5) * 1000)
      continue
    }
    return { status: r.status, json }
  }
}
const add = (it) => (it?.id ? testIds.add(it.id.toLowerCase()) : null)

async function deltaAll(start, maxPages = 200) {
  const items = []
  let next = start
  let link = null
  for (let p = 0; next && p < maxPages; p++) {
    const r = await g('GET', next)
    if (r.status !== 200) return { items, link: null, status: r.status }
    items.push(...(r.json.value ?? []))
    next = r.json['@odata.nextLink']
    link = r.json['@odata.deltaLink'] ?? link
  }
  return { items, link, status: 200, complete: !next }
}
// Zmiany po linku – kilka prób (OneDrive pokazuje zmianę z opóźnieniem), wszystkie elementy razem.
async function deltaAfter(link, tries = 4, wait = 4000) {
  const all = []
  let cur = link
  for (let i = 0; i < tries; i++) {
    await sleep(wait)
    const d = await deltaAll(cur)
    all.push(...d.items)
    if (d.link) cur = d.link
  }
  return { items: all, link: cur }
}
// Po nazwie albo po id – usunięte przychodzą bez nazwy. `wszystkie` – liczba wszystkich pozycji (bez filtra).
const view = (items, keys) => ({
  wszystkie: items.length,
  usunieteBezNazwy: items.filter((i) => i.deleted && !i.name).length,
  pasujace: items.filter((i) => keys.includes(i.name) || keys.includes(i.id?.toLowerCase())).map((i) => ({ nazwa: i.name ?? '(bez nazwy)', usunięty: !!i.deleted, rodzic: i.parentReference?.id ? 'jest' : 'brak' })),
})

async function main() {
  await login()

  // 1. Dysk i konto
  const drive = (await g('GET', '/me/drive?$select=id,driveType,owner')).json
  const mes = []
  for (let i = 0; i < 4; i++) mes.push((await g('GET', '/me?$select=id')).json?.id)
  sum['1_dysk'] = { driveType: drive?.driveType, idDysku: shape(drive?.id), wlasciciel: shape(drive?.owner?.user?.id) }
  sum['7_me'] = { postac: shape(mes[0]), wszystkieRowne: mes.every((x) => x === mes[0]), meWobecWlasciciela: cmp(mes[0], drive?.owner?.user?.id) }

  // 2. Folder danych (jak findDataFolders: rd.json z wyszukiwania, folder z .presence)
  const hits = []
  const searchStatus = []
  for (let attempt = 0; attempt < 3 && !hits.length; attempt++) {
    if (attempt) await sleep(10000)
    let next = `/me/drive/root/search(q='rd.json')?$top=200`
    while (next) {
      const r = await g('GET', next)
      searchStatus.push(r.status)
      if (r.status !== 200) break
      hits.push(...(r.json.value ?? []))
      next = r.json['@odata.nextLink']
    }
  }
  sum['2_wyszukiwanie'] = { statusy: searchStatus, trafien: hits.length }
  const rdHits = hits.filter((it) => it.file && !it.deleted && it.name?.toLowerCase() === 'rd.json' && it.parentReference?.id)
  const parents = [...new Map(rdHits.map((h) => [h.parentReference.id, h])).entries()]
  let chosen = null
  const folderInfo = []
  for (const [pid, hit] of parents) {
    const f = await g('GET', `/me/drive/items/${encodeURIComponent(pid)}`)
    if (f.status !== 200 || !f.json?.folder) {
      folderInfo.push({ status: f.status })
      continue
    }
    const pres = await g('GET', `/me/drive/items/${idOf(f.json.id)}:/.presence`)
    const info = { pid, hit, folder: f.json, presAt: pres.status === 200 ? pres.json.lastModifiedDateTime : null }
    folderInfo.push({ status: 200, maPresence: !!info.presAt })
    if (info.presAt && (!chosen || info.presAt > chosen.presAt)) chosen = info
  }
  sum['2_folder'] = {
    trafieniaRdJson: rdHits.length,
    folderow: parents.length,
    foldery: folderInfo,
    wybrany: !!chosen,
    idRodzicaZWyszukiwania: chosen ? shape(chosen.pid) : null,
    idFolderuZGet: chosen ? shape(chosen.folder.id) : null,
    wyszukiwanieWobecGet: chosen ? cmp(chosen.pid, chosen.folder.id) : null,
  }
  if (!chosen && process.env.DATA_REL) {
    // Wyszukiwanie zawiodło – folder po ścieżce z konfiguracji PC (tylko GET).
    const f = await g('GET', `/me/drive/root:/${process.env.DATA_REL.split('/').map(encodeURIComponent).join('/')}`)
    if (f.status === 200 && f.json?.folder) {
      const pres = await g('GET', `/me/drive/items/${idOf(f.json.id)}:/.presence`)
      const rdj = await g('GET', `/me/drive/items/${idOf(f.json.id)}:/rd.json`)
      if (pres.status === 200 && rdj.status === 200) chosen = { pid: rdj.json.parentReference?.id ?? f.json.id, hit: rdj.json, folder: f.json, presAt: pres.json.lastModifiedDateTime }
      sum['2_folder'].poSciezce = { status: f.status, presence: pres.status, rdJson: rdj.status, idRodzicaRdJson: shape(rdj.json?.parentReference?.id), wobecIdFolderu: cmp(rdj.json?.parentReference?.id, f.json.id) }
    } else sum['2_folder'].poSciezce = { status: f.status, folder: !!f.json?.folder }
  }
  if (!chosen) throw new Error('nie znaleziono folderu danych z .presence')
  const F = chosen.folder.id

  // 3. Postacie id w żądaniach (tylko GET)
  const variants = { jakPrzyszlo: F, male: F.toLowerCase(), wielkieDysk: F.replace(/^[^!]+/, (s) => s.toUpperCase()) }
  const m0 = /^([0-9A-Fa-f]+)(!.*)$/.exec(F)
  if (m0 && m0[1].length === 16 && m0[1].startsWith('0')) variants.bezZera = m0[1].slice(1) + m0[2]
  if (m0 && m0[1].length === 15) variants.zZerem = '0' + m0[1] + m0[2]
  if (m0 && m0[1].length === 16 && m0[1].startsWith('0')) variants.bezZeraMale = (m0[1].slice(1) + m0[2]).toLowerCase()
  sum['3_postacie'] = {}
  for (const [k, v] of Object.entries(variants)) {
    const it = await g('GET', `/me/drive/items/${v}?$select=id`)
    const de = await g('GET', `/me/drive/items/${v}/delta?$select=id&$top=1`)
    sum['3_postacie'][k] = { item: it.status, delta: de.status, idWOdpowiedzi: it.json?.id ? shape(it.json.id) : null, rownyF: it.json?.id ? cmp(it.json.id, F) : null }
  }

  // 4. Delta folderu danych (jak telefon: id małymi) – postacie id, rodziców, tagów; rd.json i requests/ wobec GET
  const d = await deltaAll(`/me/drive/items/${idOf(F)}/delta`)
  const items = d.items.filter((i) => !i.deleted)
  const byId = new Map(items.map((i) => [i.id, i]))
  const byLower = new Map(items.map((i) => [i.id.toLowerCase(), i]))
  const parentCmp = items.filter((i) => i.parentReference?.id && byLower.has(i.parentReference.id.toLowerCase())).map((i) => cmp(i.parentReference.id, byLower.get(i.parentReference.id.toLowerCase()).id))
  const files = items.filter((i) => i.file)
  sum['4_delta'] = {
    status: d.status,
    pelna: d.complete,
    elementow: d.items.length,
    usunietych: d.items.length - items.length,
    postacId: count(items.map((i) => shape(i.id))),
    postacRodzica: count(items.filter((i) => i.parentReference?.id).map((i) => shape(i.parentReference.id))),
    rodzicWobecIdRodzica: count(parentCmp),
    rodzicNieznany: items.filter((i) => i.parentReference?.id && !byLower.has(i.parentReference.id.toLowerCase()) && i.id.toLowerCase() !== idOf(F)).length,
    postacETag: count(items.map((i) => tagShape(i.eTag))),
    postacCTag: count(files.map((i) => tagShape(i.cTag))),
    plikiZDownloadUrl: `${files.filter((i) => i['@microsoft.graph.downloadUrl']).length}/${files.length}`,
    powtorzeniaTegoSamegoId: items.length - byId.size,
    idRozneTylkoWielkosciaLiter: byId.size - byLower.size,
  }
  const rdItem = items.find((i) => i.name === 'rd.json' && i.parentReference?.id?.toLowerCase() === idOf(F))
  const reqFolder = items.find((i) => i.folder && i.name === 'requests' && i.parentReference?.id?.toLowerCase() === idOf(F))
  const sample = [rdItem, ...(reqFolder ? files.filter((i) => i.parentReference?.id?.toLowerCase() === reqFolder.id.toLowerCase()).slice(0, 5) : [])].filter(Boolean)
  sum['4_porownanie'] = []
  for (const it of sample) {
    const byIdAs = await g('GET', `/me/drive/items/${encodeURIComponent(it.id)}`)
    const byIdLow = await g('GET', `/me/drive/items/${idOf(it.id)}`)
    const row = {
      plik: it.name === 'rd.json' ? 'rd.json' : 'requests/*',
      getPoIdJakPrzyszlo: byIdAs.status,
      getPoIdMale: byIdLow.status,
      id_deltaWobecGet: cmp(it.id, byIdAs.json?.id),
      eTag_deltaWobecGet: cmpTag(it.eTag, byIdAs.json?.eTag),
      cTag_deltaWobecGet: cmpTag(it.cTag, byIdAs.json?.cTag),
      eTag_GetWobecGetMale: cmpTag(byIdAs.json?.eTag, byIdLow.json?.eTag),
    }
    if (it.name === 'rd.json') {
      const byPath = await g('GET', `/me/drive/items/${idOf(F)}:/rd.json`)
      row.getPoSciezce = byPath.status
      row.id_deltaWobecSciezki = cmp(it.id, byPath.json?.id)
      row.eTag_deltaWobecSciezki = cmpTag(it.eTag, byPath.json?.eTag)
      row.cTag_deltaWobecSciezki = cmpTag(it.cTag, byPath.json?.cTag)
    }
    sum['4_porownanie'].push(row)
  }

  // 5–8. Zapisy – tylko w folderach testowych
  let r = await g('POST', '/me/drive/root/children', { body: { name: TEST, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' } })
  if (r.status !== 201) throw new Error(`folder testowy: ${r.status} (jeśli 409 – „${TEST}” już jest; usuń go)`)
  const T = r.json
  add(T)
  const tl = idOf(T.id)
  let createdOutside = null
  // If-Match podany, ale bez znacznika – przerwanie (inaczej PUT poszedłby bez warunku i 200 udawałoby przyjęcie znacznika).
  const put = async (parentLower, name, text, behavior, ...tag) => {
    const ifMatch = tag[0]
    if (tag.length && !ifMatch) throw new Error(`If-Match bez znacznika (${name})`)
    const res = await g('PUT', `/me/drive/items/${parentLower}:/${name}:/content?@microsoft.graph.conflictBehavior=${behavior}`, { body: text, ctype: 'application/octet-stream', headers: ifMatch ? { 'If-Match': ifMatch } : {} })
    add(res.json)
    return res
  }
  try {
    // 5. PUT i If-Match
    const p1 = await put(tl, 'a.txt', '1', 'fail')
    const A = p1.json
    const d1 = await deltaAll(`/me/drive/items/${tl}/delta`)
    let aD = d1.items.find((i) => i.name === 'a.txt')
    let link = d1.link
    if (!aD) {
      const more = await deltaAfter(link, 2)
      aD = more.items.find((i) => i.name === 'a.txt')
      link = more.link
    }
    const p2 = await put(tl, 'a.txt', '2', 'replace', aD?.eTag)
    const p3 = await put(tl, 'a.txt', '3', 'replace', p2.json?.eTag)
    const p4 = await put(tl, 'a.txt', '4', 'replace', A?.eTag)
    const gA = await g('GET', `/me/drive/items/${idOf(A.id)}`)
    const d2 = await deltaAfter(link, 2)
    link = d2.link
    const aD2 = [...d2.items].reverse().find((i) => i.name === 'a.txt')
    const p5 = await put(tl, 'a.txt', '5', 'replace', gA.json?.eTag)
    const p6 = await put(tl, 'a.txt', '6', 'replace', p5.json?.cTag)
    sum['5_put'] = {
      testowyFolder_id: shape(T.id),
      put1_nowy_fail: p1.status,
      id_putWobecDelty: cmp(A?.id, aD?.id),
      eTag_putWobecDelty: cmpTag(A?.eTag, aD?.eTag),
      cTag_putWobecDelty: cmpTag(A?.cTag, aD?.cTag),
      postacETag: { put: tagShape(A?.eTag), delta: tagShape(aD?.eTag) },
      put2_IfMatch_eTagZDelty: p2.status,
      put3_IfMatch_eTagZOdpowiedziPut: p3.status,
      put4_IfMatch_staryETag_oczekiwane412: p4.status,
      eTag_getWobecDelty_poZmianie: cmpTag(gA.json?.eTag, aD2?.eTag),
      put5_IfMatch_eTagZGet: p5.status,
      put6_IfMatch_cTag: p6.status,
    }

    // 6. DELETE z If-Match i zmiana nazwy
    await put(tl, 'b.txt', 'b', 'fail')
    const d3 = await deltaAfter(link, 2)
    link = d3.link
    const bD = [...d3.items].reverse().find((i) => i.name === 'b.txt' && !i.deleted)
    const del1 = bD ? await g('DELETE', `/me/drive/items/${idOf(bD.id)}`, { headers: { 'If-Match': bD.eTag } }) : { status: 'brak b.txt w delcie' }
    const s6 = { del_IfMatch_eTagZDelty: del1.status }
    if (del1.status === 412) {
      const c = await put(tl, 'c.txt', 'c', 'fail')
      const gC = await g('GET', `/me/drive/items/${idOf(c.json.id)}`)
      const del2 = await g('DELETE', `/me/drive/items/${idOf(c.json.id)}`, { headers: { 'If-Match': gC.json.eTag } })
      s6.del_IfMatch_eTagZGet = del2.status
      if (del2.status === 412) s6.del_IfMatch_cTag = (await g('DELETE', `/me/drive/items/${idOf(c.json.id)}`, { headers: { 'If-Match': gC.json.cTag } })).status
    }
    const rr = await put(tl, 'r.txt', 'r', 'fail')
    const r1 = (await g('GET', `/me/drive/items/${idOf(rr.json.id)}`)).json
    await g('PATCH', `/me/drive/items/${idOf(rr.json.id)}`, { body: { name: 'r2.txt' } })
    const r2 = (await g('GET', `/me/drive/items/${idOf(rr.json.id)}`)).json
    await g('PATCH', `/me/drive/items/${idOf(rr.json.id)}`, { body: { name: 'r.txt' } })
    const r3 = (await g('GET', `/me/drive/items/${idOf(rr.json.id)}`)).json
    s6.zmianaNazwy = { eTag: cmpTag(r1?.eTag, r2?.eTag), cTag: cmpTag(r1?.cTag, r2?.cTag), poPowrocie_cTag: cmpTag(r1?.cTag, r3?.cTag), poPowrocie_eTag: cmpTag(r1?.eTag, r3?.eTag) }
    const delOld = await g('DELETE', `/me/drive/items/${idOf(rr.json.id)}`, { headers: { 'If-Match': r1.eTag } })
    s6.del_IfMatch_eTagSprzedZmianyNazwy = delOld.status
    sum['6_delete'] = s6

    // 8. Usunięcie i przywrócenie folderu, przeniesienia w delcie
    const sub = await g('POST', `/me/drive/items/${tl}/children`, { body: { name: 'sub', folder: {}, '@microsoft.graph.conflictBehavior': 'fail' } })
    add(sub.json)
    await put(idOf(sub.json.id), 's.txt', 's', 'fail')
    const base = await deltaAfter(link, 2)
    link = base.link
    const s8 = {}
    s8.usunSub = (await g('DELETE', `/me/drive/items/${idOf(sub.json.id)}`)).status
    const dA = await deltaAfter(link)
    link = dA.link
    const sId = (await g('GET', `/me/drive/items/${idOf(sub.json.id)}/children`)).json?.value?.[0]?.id
    s8.deltaPoUsunieciu = view(dA.items, ['sub', 's.txt', idOf(sub.json.id), sId ? idOf(sId) : '-'])
    const rest = await g('POST', `/me/drive/items/${idOf(sub.json.id)}/restore`, { body: {} })
    s8.przywrocenie = rest.status
    const dB = await deltaAfter(link)
    link = dB.link
    s8.deltaPoPrzywroceniu = view(dB.items, ['sub', 's.txt', idOf(sub.json.id)])
    const O = await g('POST', '/me/drive/root/children', { body: { name: OUTSIDE, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' } })
    if (O.status !== 201) throw new Error(`folder „${OUTSIDE}”: ${O.status} (jeśli 409 – już jest; usuń go)`)
    add(O.json)
    createdOutside = O.json.id
    const sFile = (await g('GET', `/me/drive/items/${tl}:/sub/s.txt`)).json
    if (sFile?.id) {
      add(sFile)
      s8.przeniesienieNaZewnatrz = (await g('PATCH', `/me/drive/items/${idOf(sFile.id)}`, { body: { parentReference: { id: O.json.id } } })).status
      const dC = await deltaAfter(link)
      link = dC.link
      s8.deltaPoWyniesieniu = {
        wszystkie: dC.items.length,
        oS: dC.items
          .filter((i) => i.id?.toLowerCase() === idOf(sFile.id))
          .map((i) => ({ usunięty: !!i.deleted, rodzic: !i.parentReference?.id ? 'brak' : i.parentReference.id.toLowerCase() === idOf(O.json.id) ? 'folder poza' : 'inny' })),
      }
    } else s8.przeniesienieNaZewnatrz = 'brak s.txt po przywróceniu'
    const ext = await g('POST', `/me/drive/items/${idOf(O.json.id)}/children`, { body: { name: 'ext', folder: {}, '@microsoft.graph.conflictBehavior': 'fail' } })
    add(ext.json)
    await put(idOf(ext.json.id), 'e.txt', 'e', 'fail')
    s8.przeniesienieDoSrodka = (await g('PATCH', `/me/drive/items/${idOf(ext.json.id)}`, { body: { parentReference: { id: T.id } } })).status
    const dD = await deltaAfter(link)
    s8.deltaPoWniesieniu = view(dD.items, ['ext', 'e.txt', idOf(ext.json.id)])
    sum['8_przeniesienia'] = s8
  } finally {
    // sprzątanie: oba foldery testowe do Kosza
    const c1 = await g('DELETE', `/me/drive/items/${tl}`)
    // tylko folder utworzony przez ten przebieg (nigdy znaleziony po ścieżce)
    const c2 = createdOutside ? (await g('DELETE', `/me/drive/items/${idOf(createdOutside)}`)).status : 'nie utworzony'
    sum.sprzatanie = { test: c1.status, poza: c2 }
  }
}

try {
  await main()
} catch (e) {
  sum.blad = String(e?.message ?? e)
} finally {
  token = null
  writeFileSync(join(OUT, 'surowe.json'), JSON.stringify(raw, null, 1))
  writeFileSync(join(OUT, 'wnioski.json'), JSON.stringify(sum, null, 1))
  say('WNIOSKI:')
  say(JSON.stringify(sum, null, 1))
}
