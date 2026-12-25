// D1128: the app's link „add to Skrzynka” through the phone's real start over the fake OneDrive – a link that started the app waits for the
// folder, the same delivery twice makes one sprawa, „Dodano … · Cofnij” takes it (with its block) back, the sign-in's redirect is not a link.
// A link with an hour meets the day as a computer changed it meanwhile (after a cold start, back from the background) – no copy of the day.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { paths } from '@shared/data/paths'
import { logicalDayOf } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { QUICK_LINK } from '@shared/quickLink'
import type * as PhoneModule from '../../src/mobile/phone'
import type { PhoneHost } from '../../src/mobile/host/host'
import type { Platform } from '../../src/mobile/platform'
import type * as UiModule from '../../src/renderer/store/ui'
import type * as UndoModule from '../../src/renderer/store/undo'
import type { ServiceOptions } from '../../src/main/data/service'
import { REDIRECT_URI } from '../../src/mobile/sync/auth'
import { FakeDrive } from './fakeGraph'
import { FakeIdb } from './fakeIdb'

const A = 'Dokumenty/Regulated Day'
const CLIENT = '0a1b2c3d-1111-2222-3333-444455556666'
const PHONE = 'iphone-a1b2c3'

let drive: FakeDrive
let kv: Map<string, string>
let phone: typeof PhoneModule
let ui: typeof UiModule
let undo: typeof UndoModule
let host: PhoneHost
/** The addresses iOS opens the app with. */
let open: (url: string) => void
/** The one the app was started with – kept till the first listener, as Capacitor's App plugin keeps it. */
let launch: string | null
let listened: number
/** The app in front or not, as iOS says it. */
let front: (f: boolean) => void
/** The requests of OneDrive's changes held while set (a slow connection) – how many wait. */
let hold: Promise<void> | null
let held: number

const platform = (): Platform => ({
  native: false,
  version: '1.71.0',
  kv: { get: async (k) => kv.get(k) ?? null, set: async (k, v) => void kv.set(k, v), remove: async (k) => void kv.delete(k) },
  notifications: { show: async () => true, plan: async () => undefined, onTap: () => undefined, permissionState: async () => 'granted', permission: async () => true, clearDelivered: async () => undefined },
  openUrl: async () => undefined,
  copyText: async () => undefined,
  graphHttp: async (req) => {
    if (hold && /\/delta/.test(req.url)) {
      held++
      await hold
    }
    return drive.http(req)
  },
  tokenHttp: drive.http,
  graphBase: drive.base,
  authority: drive.base,
  signIn: async (url) => {
    const back = `${REDIRECT_URI}?code=code-1&state=${encodeURIComponent(new URL(url).searchParams.get('state') ?? '')}`
    // iOS hands the redirect to every listener of the app's addresses.
    open(back)
    return back
  },
  onLink: (cb) => {
    listened++
    open = cb
    if (launch != null) cb(launch)
    launch = null
  },
  onForeground: (cb) => void (front = cb),
  clientId: CLIENT
})

const link = (text: string) => `${QUICK_LINK}${encodeURIComponent(text)}`
const state = () => phone.usePhone.getState()
const toasts = () => ui.useUi.getState().toasts
const texts = () => toasts().map((t) => t.text)
const waiting = () => (JSON.parse(kv.get('rd.phone.links') ?? '{"waiting":[]}') as { waiting: Array<{ text: string }> }).waiting.map((l) => l.text)
const tomorrow = () => addDays(logicalDayOf(Date.now()), 1)
const dayFile = () => `${A}/${paths.day(tomorrow())}`
type Day = { blocks: Array<Record<string, unknown> & { startMin: number }> }
const day = (): Day | null => JSON.parse(drive.read(dayFile()) ?? 'null') as Day | null
const starts = () => (day()?.blocks ?? []).map((b) => b.startMin).sort((a, b) => a - b)
/** The copies of day files a conflict left on OneDrive. */
const copies = () => drive.files(A).filter((n) => n.includes('days/') && n.includes('-IPHONE-'))

/** OneDrive's changes answered only once the function returned is called. */
function holdDelta(): () => void {
  let release!: () => void
  hold = new Promise<void>((r) => (release = r))
  held = 0
  return () => {
    hold = null
    release()
  }
}

/** A day's file with a block at 12:00, made by the app itself, and one more at 14:00 – as a computer would have it. */
async function computerDay(): Promise<string> {
  open(link('Blok komputera @jutro 12:00'))
  await vi.waitFor(() => expect(texts().some((t) => t.startsWith('Dodano na oś: Blok komputera'))).toBe(true))
  await phone.syncNow()
  await settled()
  const file = day()!
  file.blocks.push({ ...file.blocks.find((b) => b.startMin === 720)!, id: 'pc-14', name: 'Drugi z komputera', startMin: 840 })
  return JSON.stringify(file)
}
const settled = () => vi.waitFor(() => expect(state().sync).toMatchObject({ state: 'idle', progress: null }), { timeout: 10_000 })

/** The sprawy on OneDrive (not taken away), after a sync. */
async function cases(): Promise<Array<Record<string, unknown>>> {
  await phone.syncNow()
  await settled()
  const out: Array<Record<string, unknown>> = []
  for (const name of drive.files(`${A}/requests`)) {
    if (!name.endsWith('.json')) continue
    const r = JSON.parse(drive.read(`${A}/requests/${name}`)!) as Record<string, unknown>
    if (!r.deleted) out.push(r)
  }
  return out
}

async function connect(): Promise<void> {
  await phone.startPhone(host, platform())
  expect(state().phase).toBe('signin')
  expect(await phone.signIn()).toBe(true)
  await vi.waitFor(() => expect(state().found?.length).toBe(1))
  expect(await phone.chooseFolder(state().found![0]!)).toBe(true)
  await settled()
}

async function freshPhone(): Promise<void> {
  vi.resetModules()
  phone = await import('../../src/mobile/phone')
  ui = await import('../../src/renderer/store/ui')
  undo = await import('../../src/renderer/store/undo')
  const { PhoneHost } = await import('../../src/mobile/host/host')
  const { DataService } = await import('../../src/main/data/service')
  const p = platform()
  host = new PhoneHost({
    version: '1.71.0',
    kv: p.kv,
    notifications: p.notifications,
    openUrl: async () => undefined,
    start: (o: ServiceOptions) => DataService.start({ ...o, timers: { set: () => 0, clear: () => undefined } }),
    log: () => undefined,
    newId: () => PHONE
  })
  // The message's „Cofnij” calls the window's bridge, as in the app.
  ;(globalThis as { window?: unknown }).window = { rd: host.api }
}

/** The button of the message pressed, and what it does done. */
async function press(text: (t: string) => boolean): Promise<void> {
  const toast = toasts().find((t) => text(t.text))!
  expect(toast.action?.label).toBe('Cofnij')
  await toast.action!.run()
  await undo.undoSettled()
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  ;(globalThis as { document?: unknown }).document = { addEventListener: () => undefined, documentElement: { dataset: { phone: '' } } }
  ;(globalThis as { location?: unknown }).location = { reload: () => undefined }
  kv = new Map()
  launch = null
  listened = 0
  hold = null
  open = () => {
    throw new Error('nikt nie słucha adresów')
  }
  drive = new FakeDrive()
  drive.put(`${A}/rd.json`, JSON.stringify({ schema: 1, settings: [], people: [{ id: 'ola', name: 'Ola', archived: false }] }))
  await freshPhone()
}, 60_000)

afterEach(async () => {
  try {
    if (state().phase !== 'starting') await phone.signOut()
  } catch {
    /* a test that left no phone to sign out */
  }
  await host.close()
  delete (globalThis as { indexedDB?: unknown }).indexedDB
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('link aplikacji → „Skrzynka” (D1128)', () => {
  it('zimny start bez folderu: link czeka (też po ponownym uruchomieniu), zapisany po połączeniu, raz; „Cofnij” z dymka zdejmuje sprawę', async () => {
    launch = link('Kupić baterie 15m')
    await phone.startPhone(host, platform())
    expect(state().phase).toBe('signin')
    await vi.waitFor(() => expect(waiting()).toEqual(['Kupić baterie 15m']))
    expect(texts()).toEqual([])
    // The app killed before signing in: iOS hands the link over no more – the phone's own list has it.
    await host.close()
    await freshPhone()
    await connect()
    await vi.waitFor(() => expect(texts()).toContain('Dodano do Skrzynki: Kupić baterie'))
    expect(waiting()).toEqual([])
    expect((await cases()).map((r) => [r.title, r.estimateMin, r.list])).toEqual([['Kupić baterie', 15, 'inbox']])
    const toast = toasts().find((t) => t.text === 'Dodano do Skrzynki: Kupić baterie')!
    expect(toast.ms).toBe(ui.UNDO_PHONE_MS)
    await press((t) => t === toast.text)
    expect(await cases()).toEqual([])
  })

  it('ten sam link dostarczony dwa razy przez system – jedna sprawa; logowanie przyjmuje swój adres i nic z niego nie powstaje', async () => {
    await connect()
    expect(listened).toBe(1)
    open(link('Oddać książkę'))
    open(link('Oddać książkę'))
    open(link('Podlać kwiaty'))
    await vi.waitFor(() => expect(texts()).toContain('Dodano do Skrzynki: Podlać kwiaty'))
    open(link('Oddać książkę'))
    open(`${REDIRECT_URI}?code=code-9&state=x`)
    open('regulatedday://usun?tekst=Podla%C4%87')
    open(link('Ostatnia'))
    await vi.waitFor(() => expect(texts()).toContain('Dodano do Skrzynki: Ostatnia'))
    // „Oddać książkę” again within a moment, but after another link – the same words said on purpose are a sprawa again.
    expect((await cases()).map((r) => r.title).sort()).toEqual(['Oddać książkę', 'Oddać książkę', 'Ostatnia', 'Podlać kwiaty'])
  })

  it('te same słowa co w polu: godzina stawia blok na osi, „Imię: treść” robi prośbę; „Cofnij” zdejmuje sprawę i blok także po sprawdzeniu folderu i synchronizacji', async () => {
    await connect()
    open(link('Przegląd @jutro 10:00'))
    await vi.waitFor(() => expect(texts().some((t) => t.startsWith('Dodano na oś: Przegląd'))).toBe(true))
    const [made] = await cases()
    expect(made).toMatchObject({ title: 'Przegląd', doDate: tomorrow() })
    expect(starts().filter((m) => m === 600)).toHaveLength(1)
    // The app's own check and run right after the save must not make „Cofnij” refuse.
    await host.check()
    await phone.syncNow()
    await settled()
    await press((t) => t.startsWith('Dodano na oś'))
    expect(await cases()).toEqual([])
    expect(starts().filter((m) => m === 600)).toHaveLength(0)

    open(link('Ola: sprawdzić umowę'))
    await vi.waitFor(() => expect(texts()).toContain('Dodano prośbę: Ola – sprawdzić umowę'))
    expect((await cases()).map((r) => [r.kind, r.person, r.note])).toEqual([['request', 'ola', 'sprawdzić umowę']])
  })

  it('pusty tekst i same słowa – nic nie powstaje i jest to powiedziane; za długi tekst – zapisany skrócony, powiedziane', async () => {
    const { LINK_CUT, LINK_EMPTY } = await import('../../src/mobile/app/quickAdded')
    await connect()
    open(QUICK_LINK)
    await vi.waitFor(() => expect(texts()).toContain(LINK_EMPTY))
    ui.useUi.setState({ toasts: [] })
    open(link('@jutro'))
    await vi.waitFor(() => expect(texts()).toContain(LINK_EMPTY))
    expect(waiting()).toEqual([])
    open(link(`Długa ${'x'.repeat(300)}`))
    await vi.waitFor(() => expect(texts()).toContain(LINK_CUT))
    expect((await cases()).map((r) => String(r.title).length)).toEqual([200])
  })

  it('zapis, który się nie udał, zostaje na liście; zapisany przed zdjęciem z listy nie powstaje drugi raz', async () => {
    await connect()
    const failing = vi.spyOn(host, 'addFromLink').mockResolvedValueOnce({ ok: false, error: 'Nie zapisano – spróbuj jeszcze raz.', id: null, title: null })
    open(link('Zapłacić rachunek'))
    await vi.waitFor(() => expect(texts().some((t) => t.startsWith('Nie zapisano jeszcze z linku: Zapłacić rachunek'))).toBe(true))
    expect(waiting()).toEqual(['Zapłacić rachunek'])
    failing.mockRestore()
    // The next link's turn takes the waiting one first.
    open(link('Drugi'))
    await vi.waitFor(() => expect(waiting()).toEqual([]))
    expect((await cases()).map((r) => r.title).sort()).toEqual(['Drugi', 'Zapłacić rachunek'])
    // The same entry handed to the save again (the app cut off before the list was written): no second sprawa.
    const id = (await cases()).find((r) => r.title === 'Drugi')!.id as string
    expect(await host.addFromLink({ id, text: 'Drugi' })).toMatchObject({ ok: true, id, title: 'Drugi' })
    expect(await cases()).toHaveLength(2)
  })

  it('dzień zmieniony na komputerze, gdy telefon był zamknięty: link z godziną, który uruchomił aplikację, dopisuje blok do niego – bez kopii; „Cofnij” działa', async () => {
    const idb = new FakeIdb()
    ;(globalThis as { indexedDB?: unknown }).indexedDB = { open: (n: string, v: number) => idb.open(n, v) }
    await host.close()
    await freshPhone()
    await connect()
    const changed = await computerDay()
    front(false)
    await vi.waitFor(() => expect(host.foreground).toBe(false))
    await settled()
    await host.close()
    drive.put(dayFile(), changed)
    launch = link('Przegląd @jutro 10:00')
    await freshPhone()
    await phone.startPhone(host, platform())
    await vi.waitFor(() => expect(texts().some((t) => t.startsWith('Dodano na oś: Przegląd'))).toBe(true))
    await cases()
    expect(copies()).toEqual([])
    expect(starts()).toEqual([600, 720, 840])
    await press((t) => t.startsWith('Dodano na oś: Przegląd'))
    expect((await cases()).map((r) => r.title)).toEqual(['Blok komputera'])
    expect(starts()).toEqual([720, 840])
  }, 30_000)

  it('dzień utworzony na komputerze, gdy aplikacja była w tle: link z godziną przed powrotem na ekran czeka na zmiany z OneDrive – bez kopii; „Cofnij” działa', async () => {
    await connect()
    const made = await computerDay()
    await press((t) => t.startsWith('Dodano na oś: Blok komputera'))
    await cases()
    expect(day()).toBeNull()
    front(false)
    await settled()
    drive.put(dayFile(), made)
    // iOS hands the address over before it says the app is in front.
    open(link('Przegląd @jutro 10:00'))
    const release = holdDelta()
    front(true)
    await vi.waitFor(() => expect(held).toBeGreaterThan(0))
    // The folder's own check meanwhile: a link that did not wait would be written by its end, into the day of before.
    await host.check()
    release()
    await vi.waitFor(() => expect(texts().some((t) => t.startsWith('Dodano na oś: Przegląd'))).toBe(true))
    await cases()
    expect(copies()).toEqual([])
    expect(starts()).toEqual([600, 720, 840])
    await press((t) => t.startsWith('Dodano na oś: Przegląd'))
    expect(await cases()).toEqual([])
    expect(starts()).toEqual([720, 840])
  }, 30_000)

  it('wolne połączenie po powrocie: link bez godziny zapisany od razu, z godziną – gdy aplikacja schodzi z ekranu albo minie granica; bez sieci – od razu', async () => {
    await connect()
    const release = holdDelta()
    front(false)
    front(true)
    await vi.waitFor(() => expect(held).toBeGreaterThan(0))
    open(link('Kupić baterie'))
    await vi.waitFor(() => expect(texts()).toContain('Dodano do Skrzynki: Kupić baterie'))
    open(link('Przegląd @jutro 10:00'))
    await vi.waitFor(() => expect(waiting()).toEqual(['Przegląd @jutro 10:00']))
    // Away before OneDrive answered: it does not wait for the next return.
    front(false)
    await vi.waitFor(() => expect(texts().some((t) => t.startsWith('Dodano na oś: Przegląd'))).toBe(true))
    expect(waiting()).toEqual([])
    await vi.waitFor(() => expect(host.foreground).toBe(false))
    // Back, OneDrive still silent: `LINK_RUN_WAIT_MS` at most (shorter here).
    const later = globalThis.setTimeout
    const timer = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) => later(fn, ms === phone.LINK_RUN_WAIT_MS ? 50 : ms)) as typeof setTimeout)
    front(true)
    open(link('Drugi @jutro 11:00'))
    await vi.waitFor(() => expect(texts().some((t) => t.startsWith('Dodano na oś: Drugi'))).toBe(true))
    expect(hold).not.toBeNull()
    timer.mockRestore()
    release()
    await settled()
    // No connection: the run ends at once, and so does the wait.
    front(false)
    await settled()
    drive.offline = true
    front(true)
    open(link('Trzeci @jutro 12:00'))
    await vi.waitFor(() => expect(texts().some((t) => t.startsWith('Dodano na oś: Trzeci'))).toBe(true))
    drive.offline = false
    expect((await cases()).map((r) => r.title).sort()).toEqual(['Drugi', 'Kupić baterie', 'Przegląd', 'Trzeci'])
  }, 30_000)

  it('link odebrany, zanim aplikacja jest na ekranie: zapisany po powrocie i liczy się jak dotknięcie – pierwsza obecność dnia (D822)', async () => {
    await connect()
    const first = () => host.folder()!.log.ownEvents(logicalDayOf(Date.now())).some((e) => e.k === 'presence.first')
    front(false)
    await settled()
    open(link('Rano jedna'))
    await vi.waitFor(() => expect(waiting()).toEqual(['Rano jedna']))
    await phone.syncNow()
    expect(first()).toBe(false)
    expect(texts()).toEqual([])
    front(true)
    await vi.waitFor(() => expect(texts()).toContain('Dodano do Skrzynki: Rano jedna'))
    await cases()
    expect(first()).toBe(true)
  })

  it('„Nie zapisano jeszcze…” znika, gdy ponowienie po powrocie zapisało sprawę', async () => {
    await connect()
    const failing = vi.spyOn(host, 'addFromLink').mockResolvedValueOnce({ ok: false, error: 'Nie zapisano – spróbuj jeszcze raz.', id: null, title: null })
    open(link('Zapłacić rachunek'))
    await vi.waitFor(() => expect(texts().some((t) => t.startsWith('Nie zapisano jeszcze z linku'))).toBe(true))
    failing.mockRestore()
    front(false)
    await settled()
    front(true)
    await vi.waitFor(() => expect(texts()).toContain('Dodano do Skrzynki: Zapłacić rachunek'))
    expect(texts().filter((t) => t.startsWith('Nie zapisano jeszcze'))).toEqual([])
  })

  it('ten sam link zaraz po „Cofnij” to nowa sprawa, nie powtórka systemu', async () => {
    await connect()
    open(link('Mleko'))
    await vi.waitFor(() => expect(texts()).toContain('Dodano do Skrzynki: Mleko'))
    await press((t) => t === 'Dodano do Skrzynki: Mleko')
    expect(await cases()).toEqual([])
    open(link('Mleko'))
    await vi.waitFor(() => expect(texts()).toContain('Dodano do Skrzynki: Mleko'))
    open(link('Mleko'))
    open(link('Znak końca'))
    await vi.waitFor(() => expect(texts()).toContain('Dodano do Skrzynki: Znak końca'))
    expect((await cases()).map((r) => r.title).sort()).toEqual(['Mleko', 'Znak końca'])
  })

  it('wylogowanie: czekający link jest w liczbie zmian, które przepadną, i nic z linków nie zostaje w telefonie', async () => {
    await connect()
    open(link('Tajny tekst'))
    await vi.waitFor(() => expect(texts()).toContain('Dodano do Skrzynki: Tajny tekst'))
    expect(kv.get('rd.phone.links')).not.toContain('Tajny')
    await cases()
    vi.spyOn(host, 'addFromLink').mockResolvedValue({ ok: false, error: 'Nie zapisano – spróbuj jeszcze raz.', id: null, title: null })
    open(link('Czekający tekst'))
    await vi.waitFor(() => expect(waiting()).toEqual(['Czekający tekst']))
    expect([phone.linksWaiting(), phone.pendingChanges()]).toEqual([1, 0])
    // The question said nothing would be lost: asked again with the number.
    expect(await phone.signOut({ lose: 0 })).toBe(1)
    expect(waiting()).toEqual(['Czekający tekst'])
    expect(await phone.signOut({ lose: 1 })).toBeNull()
    expect(kv.has('rd.phone.links')).toBe(false)
    expect([...kv.values()].join()).not.toMatch(/Tajny|Czekający/)
  })

  it('link, który czekał przez noc: „@jutro” to dzień po tym, w którym przyszedł', async () => {
    const yesterday = Date.now() - 24 * 60 * 60_000
    launch = link('Zadzwonić @jutro')
    const clock = vi.spyOn(Date, 'now').mockReturnValue(yesterday)
    await phone.startPhone(host, platform())
    await vi.waitFor(() => expect(waiting()).toEqual(['Zadzwonić @jutro']))
    clock.mockRestore()
    await host.close()
    await freshPhone()
    await connect()
    await vi.waitFor(() => expect(texts()).toContain('Dodano do Skrzynki: Zadzwonić'))
    expect((await cases()).map((r) => [r.title, r.doDate])).toEqual([['Zadzwonić', addDays(logicalDayOf(yesterday), 1)]])
  })
})
