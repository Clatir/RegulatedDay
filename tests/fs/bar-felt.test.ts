/**
 * Ocena z biegu z paska (D911, T5061–T5063): the answer of „Jak poszło: <nazwa>?” is `block.felt` `src: 'bar'` written by the folder in the bar's
 * turn (`barFelt`); „<nazwa>: lżej · Zmień” for `CLICK_UNDO_MS` – „Zmień” asks again without a write; „×” writes nothing, „Bez oceny – zapytam w
 * rytuale. · Oceń jednak”, the question put away for the bar's day in memory only (a new engine – the app started again – asks again); refused
 * when the day closed or the block runs again – the bar says why and the question stays.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { ownFelts } from '@shared/engine/felt'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { RULES_VERSION } from '@shared/model/events'
import { CLICK_UNDO_MS, FELT_DAY_CLOSED_TEXT, FELT_DAY_FROZEN_TEXT, FELT_NO_ENERGY_TEXT, FELT_SKIPPED_TEXT, feltAskText, feltSaidText, type WidgetView } from '@shared/widget'
import { DataHub } from '../../src/main/data/hub'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs, type DataFs } from '../../src/main/data/fsio'
import { WidgetEngine } from '../../src/main/widget'

const DAY = '2026-10-21'
let root: string
let dataDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-bar-felt-'))
  dataDir = join(root, 'data')
  mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
  writeFileSync(
    join(dataDir, paths.day(DAY)),
    JSON.stringify({
      schema: 1,
      date: DAY,
      blocks: [
        { id: 'a', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, fixed: false, origin: 'user' },
        { id: 'b', categoryId: 'inne', startMin: 11 * 60, durationMin: 60, fixed: false, origin: 'user' }
      ]
    })
  )
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

async function make(start = placeLogical(DAY, 10 * 60), fs: DataFs = nodeFs) {
  const clock = { wall: start, mono: 0 }
  const folder = await DataFolder.open({ fs, dataDir, stateDir: join(root, 'state'), computer: 'pca', computerName: 'PC A', appVersion: '0.4.0', clock: { wall: () => clock.wall, mono: () => clock.mono }, holidays: marketDay, oneDriveRunning: () => true })
  const build = () =>
    new WidgetEngine({
      folder: () => folder,
      timer: async (c) => {
        const r = await folder.timerClick(c as never)
        return { ok: r.ok, why: r.ok ? null : r.why, confirm: r.confirm, ...(r.wrote ? { wrote: r.wrote } : {}) }
      },
      edit: async () => [],
      answer: async () => ({ ok: true, why: null, confirm: null }),
      seen: (ids, how) => folder.markSeen(ids, how),
      clickedApp: () => undefined,
      modePrefs: () => ({ sessionMode: true, classMode: true }),
      notices: () => ({ start5: false, hardEnd: false, reserve: false, reminders: false }),
      notify: () => false,
      showMain: () => undefined,
      emit: () => undefined,
      log: () => undefined,
      now: () => clock.wall,
      mono: () => clock.mono
    })
  /** Time goes on (the monotonic clock with it). */
  const later = (ms: number) => {
    clock.wall += ms
    clock.mono += ms
  }
  const felts = async () => (await folder.monthEvents('2026-10', ['block.felt'])).filter((e) => e.day === DAY)
  return { folder, w: build(), build, later, felts }
}

const line = (v: WidgetView, prefix: string) => v.lines.find((l) => l.id.startsWith(prefix)) ?? null

const NEXT = '2026-10-22'
/**
 * `DAY`'s block `a` (its plan 10:00) begun 23:30 and ended at the next day's `endMin` (04:40 by default) – both written in `DAY`'s log (a block through
 * 04:00).
 */
function writeYesterday(endMin = 4 * 60 + 40): void {
  mkdirSync(join(dataDir, paths.logDir(DAY)), { recursive: true })
  const ev = (n: number, e: object, at: number) => JSON.stringify({ id: `pca-${n}`, c: 'pca', n, t: at, l: at, v: RULES_VERSION, day: DAY, dom: 'timer', ...e })
  const from = placeLogical(DAY, 23 * 60 + 30)
  const to = placeLogical(NEXT, endMin)
  const planned = { name: null, task: null, routine: null, requests: [], categoryId: 'inne', variantId: null, durationMin: 60, fixed: false, costs: null, routineCosts: null, bgCostPct: null }
  writeFileSync(join(dataDir, paths.log(DAY, 'pca')), `${ev(0, { k: 'block.start', block: 'a', at: from, bg: false, planned, confirmUntil: null, how: 'click' }, from)}
${ev(1, { k: 'block.end', block: 'a', at: to, done: true, rule: null }, to)}
`)
}

/** „Start” of `a`, 20 min of it, „Skończyłem” of the bar – then 15 s (the click's own line still stands). */
async function ended(t: Awaited<ReturnType<typeof make>>) {
  await t.w.refresh()
  await t.w.act('start', undefined, 'bar')
  t.later(20 * 60_000)
  await t.w.refresh()
  await t.w.act('finished', undefined, 'bar')
  t.later(15_000)
  await t.w.refresh()
}

describe('ocena z biegu z paska (D911)', () => {
  it('odpowiedź pisze block.felt z paska, linia pytania znika, „<nazwa>: ciężej · Zmień” przez 10 s', async () => {
    const t = await make()
    await ended(t)
    const ask = line(t.w.current(), 'felt:')
    expect(ask).toMatchObject({ id: `felt:${DAY}:a`, text: feltAskText('Inne obowiązki'), dot: false })
    await t.w.act('line', `felt:${DAY}:a|heavier`, 'bar')
    const written = await t.felts()
    expect(written).toHaveLength(1)
    expect(written[0]).toMatchObject({ k: 'block.felt', dom: 'energy', ids: ['a'], feel: 'heavier', src: 'bar' })
    expect(ownFelts(written).get('a')).toMatchObject({ feel: 'heavier', src: 'bar' })
    const v = t.w.current()
    expect(line(v, 'felt:')).toBeNull()
    expect(line(v, 'feltSaid:')).toMatchObject({ id: `feltSaid:${DAY}:a`, text: feltSaidText('Inne obowiązki', 'heavier'), actions: [{ id: 'change', label: 'Zmień' }], dot: false })
    t.later(CLICK_UNDO_MS + 1)
    await t.w.refresh()
    expect(line(t.w.current(), 'feltSaid:')).toBeNull()
    expect(line(t.w.current(), 'felt:')).toBeNull()
  })

  it('„Zmień” wraca do pytania bez zapisu; druga odpowiedź to nowe block.felt – liczy się ostatnie', async () => {
    const t = await make()
    await ended(t)
    await t.w.act('line', `felt:${DAY}:a|heavier`, 'bar')
    t.later(1_000)
    await t.w.act('line', `feltSaid:${DAY}:a|change`, 'bar')
    expect(await t.felts()).toHaveLength(1)
    expect(line(t.w.current(), 'feltSaid:')).toBeNull()
    expect(line(t.w.current(), 'felt:')?.id).toBe(`felt:${DAY}:a`)
    t.later(1_000)
    await t.w.act('line', `felt:${DAY}:a|lighter`, 'bar')
    const written = await t.felts()
    expect(written).toHaveLength(2)
    expect(ownFelts(written).get('a')?.feel).toBe('lighter')
    expect(line(t.w.current(), 'feltSaid:')?.text).toBe(feltSaidText('Inne obowiązki', 'lighter'))
  })

  it('„×” pytania, o które zapytało „Zmień”: zamyka je bez zapisu i bez „Bez oceny…” – ocena zostaje', async () => {
    const t = await make()
    await ended(t)
    await t.w.act('line', `felt:${DAY}:a|usual`, 'bar')
    t.later(1_000)
    await t.w.act('line', `feltSaid:${DAY}:a|change`, 'bar')
    t.later(1_000)
    await t.w.act('line', `felt:${DAY}:a|skip`, 'bar')
    expect(await t.felts()).toHaveLength(1)
    expect(t.w.current().lines.filter((l) => /^felt(Said|Skip)?:/.test(l.id))).toEqual([])
  })

  it('„×” nic nie pisze: „Bez oceny – zapytam w rytuale. · Oceń jednak”, pytanie nie wraca na tym pasku; „Oceń jednak” – wraca; po ponownym starcie aplikacji pytanie może wrócić', async () => {
    const t = await make()
    await ended(t)
    await t.w.act('line', `felt:${DAY}:a|skip`, 'bar')
    expect(await t.felts()).toHaveLength(0)
    expect(line(t.w.current(), 'felt:')).toBeNull()
    expect(line(t.w.current(), 'feltSkip:')).toMatchObject({ id: `feltSkip:${DAY}:a`, text: FELT_SKIPPED_TEXT, actions: [{ id: 'rate', label: 'Oceń jednak' }] })
    t.later(CLICK_UNDO_MS + 1)
    await t.w.refresh()
    expect(line(t.w.current(), 'feltSkip:')).toBeNull()
    expect(line(t.w.current(), 'felt:')).toBeNull()
    // The app started again: the memory of „×” is gone (T5061).
    const again = t.build()
    await again.refresh()
    expect(line(again.current(), 'felt:')?.id).toBe(`felt:${DAY}:a`)
    // „Oceń jednak” within its 10 s: the question back.
    await t.w.act('line', `felt:${DAY}:a|skip`, 'bar')
    t.later(1_000)
    await t.w.act('line', `feltSkip:${DAY}:a|rate`, 'bar')
    expect(line(t.w.current(), 'feltSkip:')).toBeNull()
    expect(line(t.w.current(), 'felt:')?.id).toBe(`felt:${DAY}:a`)
  })

  it('koniec następnego bloku zastępuje pytanie (także po „×” poprzedniego)', async () => {
    const t = await make()
    await ended(t)
    await t.w.act('line', `felt:${DAY}:a|skip`, 'bar')
    t.later(60_000)
    await t.w.act('start', undefined, 'bar')
    t.later(10 * 60_000)
    await t.w.refresh()
    expect(line(t.w.current(), 'felt:')).toBeNull()
    await t.w.act('finished', undefined, 'bar')
    t.later(15_000)
    await t.w.refresh()
    expect(t.w.current().lines.filter((l) => l.id.startsWith('felt:')).map((l) => l.id)).toEqual([`felt:${DAY}:b`])
  })

  it('koniec następnego bloku w 10 s po odpowiedzi: jego pytanie zastępuje linię „<nazwa>: … · Zmień” – nigdy dwie', async () => {
    const t = await make()
    await ended(t)
    await t.w.act('start', undefined, 'bar')
    t.later(8 * 60_000)
    await t.w.refresh()
    // The question of `a` still stands while `b` runs (its 10 min, D930); answered just before `b` ends.
    expect(line(t.w.current(), 'felt:')?.id).toBe(`felt:${DAY}:a`)
    await t.w.act('line', `felt:${DAY}:a|lighter`, 'bar')
    expect(line(t.w.current(), 'feltSaid:')?.id).toBe(`feltSaid:${DAY}:a`)
    t.later(3_000)
    await t.w.act('finished', undefined, 'bar')
    t.later(1_000)
    await t.w.refresh()
    const felt = t.w.current().lines.filter((l) => /^felt(Said|Skip)?:/.test(l.id)).map((l) => l.id)
    expect(felt).toEqual([`felt:${DAY}:b`])
  })

  it('dzień zamknięty w międzyczasie: odmowa słowami paska, nic nie zapisane, pytanie zostaje do przeliczenia', async () => {
    const t = await make()
    await ended(t)
    expect(line(t.w.current(), 'felt:')).not.toBeNull()
    // The ritual closed the day on another window meanwhile – the bar's view still has the question.
    t.folder.append({ day: DAY, dom: 'timer', k: 'ritual.close', at: placeLogical(DAY, 10 * 60 + 21), how: 'ritual' })
    await t.w.act('line', `felt:${DAY}:a|usual`, 'bar')
    expect(await t.felts()).toHaveLength(0)
    expect(t.w.current().note?.text).toBe(`Nie zapisano: ${FELT_DAY_CLOSED_TEXT}`)
    expect(line(t.w.current(), 'feltSaid:')).toBeNull()
  })
})

describe('poprawki po przeglądzie xhigh r1 (T5066, T5067, T5069, T5070)', () => {
  it('pytanie zastąpione nie wraca: koniec następnego bloku cofnięty („Cofnij” kliknięcia) – pasek nie pyta znowu o poprzedni', async () => {
    const t = await make()
    await ended(t)
    t.later(60_000)
    await t.w.act('start', undefined, 'bar')
    t.later(10 * 60_000)
    await t.w.refresh()
    await t.w.act('finished', undefined, 'bar')
    t.later(1_000)
    await t.w.refresh()
    expect(line(t.w.current(), 'felt:')?.id).toBe(`felt:${DAY}:b`)
    // „Skończono: … · Cofnij” of the bar: b runs again.
    const undo = line(t.w.current(), 'clickUndo:finished:')!
    await t.w.act('line', `${undo.id}|undo`, 'bar')
    t.later(1_000)
    await t.w.refresh()
    expect(t.w.current().block?.name).toBe('Inne obowiązki')
    expect(line(t.w.current(), 'felt:')).toBeNull()
  })

  it('folder.barFelt odmawia przy wyłączonym module energii – słowami paska, nic nie zapisane', async () => {
    const t = await make()
    await ended(t)
    const click = { day: DAY, block: 'a', feel: 'usual' as const, at: placeLogical(DAY, 10 * 60 + 21) }
    writeFileSync(join(dataDir, paths.settings), JSON.stringify({ general: { modules: { energy: false } } }))
    expect(await t.folder.barFelt(click)).toEqual({ ok: false, why: FELT_NO_ENERGY_TEXT })
    expect(await t.felts()).toHaveLength(0)
  })

  it('folder.barFelt odmawia w dniu zamrożonym: wczorajszy blok przez 04:00, wczoraj zamrożone dziś rano – nic nie zapisane', async () => {
    writeYesterday()
    const t = await make(placeLogical(NEXT, 9 * 60))
    t.folder.append({ day: DAY, dom: 'timer', k: 'day.freeze', at: placeLogical(NEXT, 8 * 60), how: 'ready', know: {}, missing: [], grade: {} })
    expect(await t.folder.barFelt({ day: DAY, block: 'a', feel: 'usual', at: placeLogical(NEXT, 9 * 60) })).toEqual({ ok: false, why: FELT_DAY_FROZEN_TEXT })
    expect((await t.felts()).filter((e) => e.k === 'block.felt')).toHaveLength(0)
  })

  it('hub.barFelt: po udanym zapisie okna słyszą i sprawdzenie folderu rusza od razu (jak „Koszt ▸”); odmowa – nic', async () => {
    const hub = new DataHub({ userData: join(root, 'appdata'), computer: () => 'pca', computerName: 'PC A', appVersion: '1.52.0', runId: 'run-felt', holidays: marketDay, idleSeconds: () => 0, log: () => undefined, writeGuardPlan: false, extraBackupDir: () => null, previousVersion: () => null, onChange: () => undefined })
    const tick = vi.fn(async () => undefined)
    const answers: Array<{ ok: true } | { ok: false; why: string }> = [{ ok: true }, { ok: false, why: 'x' }]
    hub.service = { folder: { barFelt: async () => answers.shift()! }, tick } as never
    const changed = vi.spyOn(hub, 'changed').mockResolvedValue(undefined)
    const c = { day: DAY, block: 'a', feel: 'usual' as const, at: 0 }
    expect(await hub.barFelt(c)).toEqual({ ok: true })
    expect([changed.mock.calls.length, tick.mock.calls.length]).toEqual([1, 1])
    expect(await hub.barFelt(c)).toEqual({ ok: false, why: 'x' })
    expect([changed.mock.calls.length, tick.mock.calls.length]).toEqual([1, 1])
  })
})

describe('D930 – linia „Jak poszło?” bez kliknięcia znika sama po 10 min (T5170, T5171)', () => {
  const felt = (v: WidgetView) => v.lines.filter((l) => /^felt(Said|Skip)?:/.test(l.id)).map((l) => l.id)

  it('10 min od końca bloku linii nie ma – nic nie zapisane, bez „Bez oceny…”; po ponownym starcie aplikacji nie wraca', async () => {
    const t = await make()
    // „Skończyłem” at 10:20:00, the view at 10:20:15.
    await ended(t)
    t.later(9 * 60_000 + 30_000)
    await t.w.refresh()
    expect(felt(t.w.current())).toEqual([`felt:${DAY}:a`])
    t.later(15_000)
    await t.w.refresh()
    expect(felt(t.w.current())).toEqual([])
    expect(await t.felts()).toHaveLength(0)
    expect(t.w.current().note).toBeNull()
    // The app started again: counted from the block's end in the log – not back.
    const again = t.build()
    await again.refresh()
    expect(felt(again.current())).toEqual([])
  })

  it('„Zmień” tuż po 10 min: pytanie wraca na 10 min od tego kliknięcia', async () => {
    const t = await make()
    await ended(t)
    t.later(9 * 60_000 + 40_000)
    await t.w.act('line', `felt:${DAY}:a|usual`, 'bar')
    t.later(8_000)
    // 10:30:03 – past the 10 min of the block's end.
    await t.w.act('line', `feltSaid:${DAY}:a|change`, 'bar')
    expect(felt(t.w.current())).toEqual([`felt:${DAY}:a`])
    t.later(9 * 60_000 + 59_000)
    await t.w.refresh()
    expect(felt(t.w.current())).toEqual([`felt:${DAY}:a`])
    t.later(1_000)
    await t.w.refresh()
    expect(felt(t.w.current())).toEqual([])
    expect(await t.felts()).toHaveLength(1)
  })

  it('T5174: „Oceń jednak” po zniknięciu swojej linii (10 s) – nic: pytanie nie wraca', async () => {
    const t = await make()
    await ended(t)
    await t.w.act('line', `felt:${DAY}:a|skip`, 'bar')
    t.later(CLICK_UNDO_MS + 1)
    await t.w.refresh()
    expect(felt(t.w.current())).toEqual([])
    // A late click (a window's view sent before): the line is gone – the question stays put away.
    await t.w.act('line', `feltSkip:${DAY}:a|rate`, 'bar')
    expect(felt(t.w.current())).toEqual([])
  })

  it('T5153: „Oceń jednak” po 10 s swojej linii, zanim pasek się odświeżył – nic: pytanie nie wraca', async () => {
    const t = await make()
    await ended(t)
    await t.w.act('line', `felt:${DAY}:a|skip`, 'bar')
    t.later(CLICK_UNDO_MS + 1)
    // No refresh between: the line's 10 s are over though the bar has not drawn it away yet.
    await t.w.act('line', `feltSkip:${DAY}:a|rate`, 'bar')
    expect(felt(t.w.current())).toEqual([])
  })

  it('T5153: „Oceń jednak” przy pasku schowanym („Odcinam się”) – nic: po „Wracam” stoi dalej „Bez oceny… · Oceń jednak”, pytanie nie wraca samo', async () => {
    const t = await make()
    await ended(t)
    await t.w.act('line', `felt:${DAY}:a|skip`, 'bar')
    t.later(1_000)
    await t.w.act('cutOff', undefined, 'bar')
    expect(t.w.current().hidden).toBe(true)
    t.later(1_000)
    // A view sent before „Odcinam się” – its „Oceń jednak” clicked late.
    await t.w.act('line', `feltSkip:${DAY}:a|rate`, 'bar')
    t.later(1_000)
    await t.w.act('back', undefined, 'bar')
    expect(t.w.current().hidden).toBe(false)
    expect(felt(t.w.current())).toEqual([`feltSkip:${DAY}:a`])
  })

  it('T5153: „Zmień” po 10 s swojej linii, zanim pasek się odświeżył – nic: pytanie nie wraca, ocena zostaje', async () => {
    const t = await make()
    await ended(t)
    await t.w.act('line', `felt:${DAY}:a|heavier`, 'bar')
    t.later(CLICK_UNDO_MS + 1)
    // No refresh between: the line's 10 s are over though the bar has not drawn it away yet.
    await t.w.act('line', `feltSaid:${DAY}:a|change`, 'bar')
    expect(felt(t.w.current())).toEqual([])
    expect(await t.felts()).toHaveLength(1)
  })

  it('T5153: „Zmień” przy pasku schowanym („Odcinam się”) – nic: po „Wracam” stoi dalej „<nazwa>: ciężej · Zmień”, pytanie nie wraca samo', async () => {
    const t = await make()
    await ended(t)
    await t.w.act('line', `felt:${DAY}:a|heavier`, 'bar')
    t.later(1_000)
    await t.w.act('cutOff', undefined, 'bar')
    expect(t.w.current().hidden).toBe(true)
    t.later(1_000)
    // A view sent before „Odcinam się” – its „Zmień” clicked late.
    await t.w.act('line', `feltSaid:${DAY}:a|change`, 'bar')
    t.later(1_000)
    await t.w.act('back', undefined, 'bar')
    expect(t.w.current().hidden).toBe(false)
    expect(felt(t.w.current())).toEqual([`feltSaid:${DAY}:a`])
  })

  it('T5157: „Zmień” tylko przy linii, którą widok rysuje – widok dnia bloku albo dnia po nim, z policzonym dniem (jak feltView)', async () => {
    const t = await make()
    await ended(t)
    await t.w.act('line', `felt:${DAY}:a|heavier`, 'bar')
    // The engine's own state (no refresh gets there: it takes the line away first, and a view without a day takes no click) – a view of two days
    // on, then a day not counted.
    // (Clicks 0,6 s apart – two of one button closer are a double click, the second not sent.)
    const inner = t.w as unknown as { view: WidgetView; model: unknown }
    t.later(600)
    inner.view = { ...inner.view, day: addDays(DAY, 2) }
    await t.w.act('line', `feltSaid:${DAY}:a|change`, 'bar')
    expect(felt(t.w.current())).toEqual([`feltSaid:${DAY}:a`])
    t.later(600)
    inner.model = null
    await t.w.act('line', `feltSaid:${DAY}:a|change`, 'bar')
    expect(felt(t.w.current())).toEqual([`feltSaid:${DAY}:a`])
    t.later(600)
    await t.w.act('line', `feltSaid:${DAY}:a|change`, 'bar')
    expect(felt(t.w.current())).toEqual([`felt:${DAY}:a`])
    expect(await t.felts()).toHaveLength(1)
  })

  it('T5157: „Oceń jednak” przy widoku innego dnia niż dzień bloku i dzień po nim – nic', async () => {
    const t = await make()
    await ended(t)
    await t.w.act('line', `felt:${DAY}:a|skip`, 'bar')
    const inner = t.w as unknown as { view: WidgetView }
    inner.view = { ...inner.view, day: addDays(DAY, 2) }
    await t.w.act('line', `feltSkip:${DAY}:a|rate`, 'bar')
    expect(felt(t.w.current())).toEqual([`feltSkip:${DAY}:a`])
  })

  it('„Oceń jednak” tuż po 10 min: pytanie wraca na 10 min od tego kliknięcia', async () => {
    const t = await make()
    await ended(t)
    t.later(9 * 60_000 + 40_000)
    await t.w.act('line', `felt:${DAY}:a|skip`, 'bar')
    t.later(8_000)
    await t.w.act('line', `feltSkip:${DAY}:a|rate`, 'bar')
    expect(felt(t.w.current())).toEqual([`felt:${DAY}:a`])
    t.later(10 * 60_000)
    await t.w.refresh()
    expect(felt(t.w.current())).toEqual([])
  })
})

describe('blok przez 04:00 na pasku dziś (T5067)', () => {
  const Y = DAY
  const T = NEXT
  it('wczorajszy blok skończony po 04:00: pasek dziś pyta o niego, odpowiedź idzie do dnia bloku (wczoraj)', async () => {
    // Ended at 08:55 – asked of for 10 min (D930).
    writeYesterday(8 * 60 + 55)
    const t = await make(placeLogical(T, 9 * 60))
    await t.w.refresh()
    expect(t.w.current().day).toBe(T)
    expect(line(t.w.current(), 'felt:')).toMatchObject({ id: `felt:${Y}:a`, text: feltAskText('Inne obowiązki') })
    await t.w.act('line', `felt:${Y}:a|lighter`, 'bar')
    const written = await t.felts()
    expect(written).toHaveLength(1)
    expect(written[0]).toMatchObject({ day: Y, k: 'block.felt', ids: ['a'], feel: 'lighter', src: 'bar' })
    expect(line(t.w.current(), 'felt:')).toBeNull()
    expect(line(t.w.current(), 'feltSaid:')?.id).toBe(`feltSaid:${Y}:a`)
  })
})

describe('T6134 – poprawka po przeglądzie xhigh r1 P2: do pamięci paska tylko blok, którego pytanie zdjęła D1071 / D1072', () => {
  it('koniec bloku B cofnięty, gdy pytanie o A już odpowiedziane: „Jak poszło: B?” po prawdziwym końcu B stoi (B nie „zastąpione” przez A)', async () => {
    const t = await make()
    await ended(t)
    await t.w.act('line', `felt:${DAY}:a|usual`, 'bar')
    t.later(CLICK_UNDO_MS + 1)
    await t.w.refresh()
    await t.w.act('start', undefined, 'bar')
    t.later(10 * 60_000)
    await t.w.refresh()
    await t.w.act('finished', undefined, 'bar')
    t.later(1_000)
    await t.w.refresh()
    expect(line(t.w.current(), 'felt:')?.id).toBe(`felt:${DAY}:b`)
    // „Skończono: … · Cofnij”: b runs again – the bar's last ended is a again (rated, no question).
    await t.w.act('line', `${line(t.w.current(), 'clickUndo:finished:')!.id}|undo`, 'bar')
    t.later(1_000)
    await t.w.refresh()
    expect(t.w.current().block?.name).toBe('Inne obowiązki')
    expect(line(t.w.current(), 'felt:')).toBeNull()
    t.later(5 * 60_000)
    await t.w.refresh()
    await t.w.act('finished', undefined, 'bar')
    t.later(1_000)
    await t.w.refresh()
    expect(line(t.w.current(), 'felt:')?.id).toBe(`felt:${DAY}:b`)
  })

  it('T6135: koniec B i jego ocena z innego komputera w jednym odczycie (pytanie o B nie stoi) zastępują pytanie o A – po cofnięciu końca B nie wraca', async () => {
    const t = await make()
    await ended(t)
    expect(line(t.w.current(), 'felt:')?.id).toBe(`felt:${DAY}:a`)
    await t.w.act('start', undefined, 'bar')
    t.later(2 * 60_000)
    // The laptop: b ended and rated at once – both come with one sync, the bar never shows b's question.
    const end = t.folder.append({ day: DAY, dom: 'timer', k: 'block.end', block: 'b', at: t.folder.clock.now(), done: true, rule: null })
    t.folder.append({ day: DAY, dom: 'energy', k: 'block.felt', at: t.folder.clock.now() + 1_000, ids: ['b'], feel: 'usual', src: 'panel' })
    t.later(15_000)
    await t.w.refresh()
    expect(t.w.current().block).toBeNull()
    expect(line(t.w.current(), 'felt:')).toBeNull()
    // The laptop takes b's end back two minutes later: the last ended is a again (within its 10 min) – its question replaced, it never comes back.
    t.later(2 * 60_000)
    const r = await t.folder.timerClick({ a: 'undoClick', ids: [end.id], day: DAY } as never)
    expect(r.ok).toBe(true)
    await t.w.refresh()
    expect(t.w.current().block?.name).toBe('Inne obowiązki')
    expect(line(t.w.current(), 'felt:')).toBeNull()
  })

  it('D1072: koniec B w „mniej pytań” zastępuje pytanie o A – po „Jest lepiej” i cofnięciu końca B pytanie o A nie wraca (T5066)', async () => {
    const t = await make()
    await ended(t)
    expect(line(t.w.current(), 'felt:')?.id).toBe(`felt:${DAY}:a`)
    await t.w.act('start', undefined, 'bar')
    t.later(60_000)
    await t.w.act('fewer', undefined, 'bar')
    t.later(CLICK_UNDO_MS + 1)
    await t.w.refresh()
    expect(line(t.w.current(), 'felt:')).toBeNull()
    t.later(3 * 60_000)
    await t.w.refresh()
    await t.w.act('finished', undefined, 'bar')
    t.later(1_000)
    await t.w.refresh()
    expect(line(t.w.current(), 'felt:')).toBeNull()
    await t.w.act('line', `${line(t.w.current(), 'clickUndo:finished:')!.id}|undo`, 'bar')
    t.later(1_000)
    await t.w.act('better', undefined, 'bar')
    t.later(1_000)
    await t.w.refresh()
    // a's 10 min still run (ended 10:20, now ~10:25), b runs again: a's question was replaced by b's end – it never comes back.
    expect(t.w.current().fewer).toBe(false)
    expect(t.w.current().block?.name).toBe('Inne obowiązki')
    expect(line(t.w.current(), 'felt:')).toBeNull()
  })
})

describe('D1071: historia ocen z folderu danych (feltHistory)', () => {
  const planned = { name: null, task: null, routine: null, requests: [], categoryId: 'inne', variantId: null, durationMin: 30, fixed: false, costs: null, routineCosts: null, bgCostPct: null }
  /**
   * A day before `DAY` (`back` days) in another computer's log: blocks of `inne` run 20 min each, each rated by a click as `feels` says (null – not
   * rated); `byDefault` – the day closed by the ritual with its default „jak zwykle” (D929).
   */
  function writePast(back: number, feels: ReadonlyArray<'lighter' | 'usual' | 'heavier' | null>, o: { byDefault?: boolean } = {}): string {
    const day = addDays(DAY, -back)
    mkdirSync(join(dataDir, paths.logDir(day)), { recursive: true })
    let n = 0
    const ev = (e: object, at: number, dom = 'timer') => JSON.stringify({ id: `pcb-${n}`, c: 'pcb', n: n++, t: at, l: at, v: RULES_VERSION, day, dom, ...e })
    const lines: string[] = []
    feels.forEach((feel, i) => {
      const from = placeLogical(day, 10 * 60 + i * 30)
      const to = from + 20 * 60_000
      lines.push(ev({ k: 'block.start', block: `p${i}`, at: from, bg: false, planned, confirmUntil: null, how: 'click' }, from))
      lines.push(ev({ k: 'block.end', block: `p${i}`, at: to, done: true, rule: null }, to))
      if (feel) lines.push(ev({ k: 'block.felt', at: to + 60_000, ids: [`p${i}`], feel, src: 'bar' }, to + 60_000, 'energy'))
    })
    if (o.byDefault) {
      const at = placeLogical(day, 22 * 60)
      lines.push(ev({ k: 'day.felt', at, feel: 'usual', byDefault: true }, at, 'energy'))
      lines.push(ev({ k: 'ritual.close', at, how: 'ritual', felt: true }, at, 'meta'))
    }
    writeFileSync(join(dataDir, paths.log(day, 'pcb')), `${lines.join('\n')}\n`)
    return day
  }
  const asked = (v: WidgetView) => line(v, 'felt:')?.id ?? null

  it('3 dni z oceną „jak zwykle” daną kliknięciem w ostatnich 28 dniach: pasek nie pyta o blok tej kategorii', async () => {
    writePast(1, ['usual'])
    writePast(5, ['heavier', 'usual'])
    writePast(20, ['usual'])
    const t = await make()
    await ended(t)
    expect(asked(t.w.current())).toBeNull()
    expect((await t.folder.widgetModel(t.folder.clock.now())).feltHistory).toEqual({ to: DAY, categories: { inne: { days: 3, last: 'usual' } }, unsure: false })
  })

  it('2 dni – pyta; ostatnia kliknięta „ciężej” – pyta; dzień tylko z domyślną zamknięcia i dzień sprzed 28 dni się nie liczą', async () => {
    writePast(1, ['usual'])
    writePast(2, ['usual'])
    writePast(3, [null], { byDefault: true })
    writePast(29, ['usual'])
    const t = await make()
    await ended(t)
    expect(asked(t.w.current())).toBe(`felt:${DAY}:a`)
    expect((await t.folder.widgetModel(t.folder.clock.now())).feltHistory?.categories).toEqual({ inne: { days: 2, last: 'usual' } })
  })

  it('ostatnia ocena dana kliknięciem „ciężej” (najnowszy dzień) – pyta mimo wielu „jak zwykle”', async () => {
    for (const back of [3, 4, 5, 6]) writePast(back, ['usual'])
    writePast(2, ['heavier'])
    const t = await make()
    await ended(t)
    expect(asked(t.w.current())).toBe(`felt:${DAY}:a`)
  })

  it('trzecia ocena kliknięta dziś zdejmuje pytanie z kolejnego bloku tej kategorii od razu (pasek liczy dziś z logu)', async () => {
    writePast(1, ['usual'])
    writePast(2, ['usual'])
    const t = await make()
    await ended(t)
    expect(asked(t.w.current())).toBe(`felt:${DAY}:a`)
    await t.w.act('line', `felt:${DAY}:a|usual`, 'bar')
    t.later(CLICK_UNDO_MS + 1)
    await t.w.refresh()
    // b (inne) begun and ended by the bar: no question – the category is stable now.
    await t.w.act('start', undefined, 'bar')
    t.later(20 * 60_000)
    await t.w.refresh()
    await t.w.act('finished', undefined, 'bar')
    t.later(15_000)
    await t.w.refresh()
    expect(t.w.current().block).toBeNull()
    expect(asked(t.w.current())).toBeNull()
  })

  it('T6134: koniec bloku kategorii stałej zastępuje pytanie o wcześniejszy blok – po cofnięciu tego końca pytanie nie wraca', async () => {
    for (const back of [1, 2, 3]) writePast(back, ['usual'])
    // a – „Analiza” (no answers yet: asked), b – „Inne” (stable: three days „jak zwykle”).
    writeFileSync(
      join(dataDir, paths.day(DAY)),
      JSON.stringify({
        schema: 1,
        date: DAY,
        blocks: [
          { id: 'a', categoryId: 'analiza', startMin: 10 * 60, durationMin: 60, fixed: false, origin: 'user' },
          { id: 'b', categoryId: 'inne', startMin: 11 * 60, durationMin: 60, fixed: false, origin: 'user' }
        ]
      })
    )
    const t = await make()
    await ended(t)
    expect(asked(t.w.current())).toBe(`felt:${DAY}:a`)
    await t.w.act('start', undefined, 'bar')
    t.later(3 * 60_000)
    await t.w.refresh()
    await t.w.act('finished', undefined, 'bar')
    t.later(1_000)
    await t.w.refresh()
    expect(asked(t.w.current())).toBeNull()
    await t.w.act('line', `${line(t.w.current(), 'clickUndo:finished:')!.id}|undo`, 'bar')
    t.later(1_000)
    await t.w.refresh()
    expect(t.w.current().block?.name).toBe('Inne obowiązki')
    expect(asked(t.w.current())).toBeNull()
  })

  it('dzień w oknie nieczytelny – ostrożnie: pyta jak dotąd, a historię liczy znów po minucie', async () => {
    writePast(1, ['usual'])
    writePast(2, ['usual'])
    const broken = writePast(3, ['usual'])
    let failing = true
    const fs: DataFs = { ...nodeFs, read: (abs) => (failing && abs.includes(broken) && abs.endsWith('.jsonl') ? Promise.reject(new Error('EBUSY')) : nodeFs.read(abs)) }
    const t = await make(placeLogical(DAY, 10 * 60), fs)
    await ended(t)
    expect(asked(t.w.current())).toBe(`felt:${DAY}:a`)
    expect((await t.folder.widgetModel(t.folder.clock.now())).feltHistory?.unsure).toBe(true)
    failing = false
    t.later(61_000)
    await t.w.refresh()
    expect((await t.folder.widgetModel(t.folder.clock.now())).feltHistory).toEqual({ to: DAY, categories: { inne: { days: 3, last: 'usual' } }, unsure: false })
    expect(asked(t.w.current())).toBeNull()
  })

  it('liczona raz na 15 min (i przy zmianie dnia): późny log innego komputera wchodzi przy następnym liczeniu', async () => {
    for (const back of [1, 2, 3]) writePast(back, ['usual'])
    const t = await make()
    const history = async () => (await t.folder.widgetModel(t.folder.clock.now())).feltHistory?.categories.inne
    expect(await history()).toEqual({ days: 3, last: 'usual' })
    writePast(4, ['heavier'])
    writePast(1, ['usual', 'heavier'])
    t.later(14 * 60_000)
    expect(await history()).toEqual({ days: 3, last: 'usual' })
    t.later(60_000)
    expect(await history()).toEqual({ days: 4, last: 'heavier' })
  })

  it('moduł energii wyłączony – historii się nie liczy (pasek i tak nie pyta)', async () => {
    writePast(1, ['usual'])
    const t = await make()
    expect((await t.folder.widgetModel(t.folder.clock.now())).feltHistory).not.toBeNull()
    writeFileSync(join(dataDir, paths.settings), JSON.stringify({ general: { modules: { energy: false } } }))
    t.later(16 * 60_000)
    await t.w.refresh()
    expect((await t.folder.widgetModel(t.folder.clock.now())).feltHistory).toBeNull()
  })
})

