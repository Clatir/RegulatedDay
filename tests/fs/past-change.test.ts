/**
 * D1114 na prawdziwym folderze danych: blok zaczęty i skończony przez prowadzącego, poprawiony krawędzią; blok dopisany wstecz – plik dnia i log w jednym
 * kroku; „Cofnij” oddaje całość także po zapisach samej aplikacji, a zderzenie z innym komputerem albo nieudany log nie zostawia nic do połowy.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { paths } from '@shared/data/paths'
import { PAST_TEXT, pastUndoFrom, type PastUndo } from '@shared/engine/pastFix'
import { attachmentRel } from '@shared/model/attachment'
import { planBlock, type PlanBlock } from '@shared/model/plan'
import { placeLogical } from '@shared/time/day'
import { DataFolder } from '../../src/main/data/folder'
import { nodeFs, type DataFs } from '../../src/main/data/fsio'

const DAY = '2026-10-21'
const own = (id: string, startMin: number, durationMin: number, more: Record<string, unknown> = {}) => ({ id, categoryId: 'inne', startMin, durationMin, fixed: false, origin: 'user', ...more })
const FILE = {
  schema: 1,
  date: DAY,
  sessions: { londyn: 'no', ny: 'no' },
  blocks: [own('st', 9 * 60, 60, { fixed: true }), own('po', 12 * 60, 30)]
}
const NEW: PlanBlock = planBlock({ id: 'zak', categoryId: 'inne', startMin: 10 * 60, durationMin: 60, origin: 'user' })

let root: string
let dataDir: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'rd-past-'))
  dataDir = join(root, 'data')
  mkdirSync(join(dataDir, 'days', '2026'), { recursive: true })
  writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify(FILE))
})
afterEach(() => {
  vi.restoreAllMocks()
  rmSync(root, { recursive: true, force: true })
})

const file = () => JSON.parse(readFileSync(join(dataDir, paths.day(DAY)), 'utf8')) as { wakeMin?: number; blocks: Array<{ id: string; startMin: number; durationMin: number }> }
const blockIn = (id: string) => file().blocks.find((b) => b.id === id)

/** The folder with its leader, checking every 5 min from 06:00 to 11:05. */
async function day() {
  const clock = { wall: placeLogical(DAY, 6 * 60), mono: 0 }
  const clash = { with: null as object | null }
  /** `other` comes into the day's file once the change is judged, right before the queue lays it. */
  const clashAtWrite = (other: object) => {
    const target = folder as unknown as { editStep: (...a: unknown[]) => Promise<unknown> }
    const step = target.editStep.bind(folder)
    vi.spyOn(target, 'editStep').mockImplementationOnce((...a) => {
      clash.with = other
      return step(...a)
    })
  }
  const fs: DataFs = {
    ...nodeFs,
    read: async (abs) => {
      if (clash.with && abs.endsWith(`${DAY}.json`)) {
        writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify(clash.with))
        clash.with = null
      }
      return nodeFs.read(abs)
    }
  }
  const folder = await DataFolder.open({ fs, dataDir, stateDir: join(root, 'state'), idleSeconds: () => 0, computer: 'pca', computerName: 'PC A', appVersion: '1.72.0', clock: { wall: () => clock.wall, mono: () => clock.mono }, holidays: marketDay, oneDriveRunning: () => true })
  const to = async (min: number) => {
    while (clock.wall < placeLogical(DAY, min)) {
      clock.wall += 5 * 60_000
      clock.mono += 5 * 60_000
      await folder.check()
    }
  }
  await folder.check()
  await to(11 * 60 + 5)
  const ran = async (id: string) => {
    const f = (await folder.widgetModel(clock.wall)).state.facts.blocks.get(id)
    return f?.startedAt == null ? null : [f.startedAt + 240, f.endedAt == null ? null : f.endedAt + 240]
  }
  return { folder, to, ran, clash, clashAtWrite, clock }
}
/** What the window sends back: through the bridge and its check. */
const sent = (u: PastUndo | null) => pastUndoFrom(JSON.parse(JSON.stringify(u)))!

describe('D1114 – poprawka przeszłości w folderze danych', () => {
  it('blok stały, który zaczął się i skończył sam: krawędzie w dół i w górę, „Cofnij” oddaje oba zdarzenia aplikacji', async () => {
    const d = await day()
    expect(await d.ran('st')).toEqual([540, 600])
    const r = await d.folder.pastChange(DAY, { k: 'hours', block: 'st', startMin: 550, endMin: 625 })
    expect(r).toMatchObject({ ok: true, hours: { startMin: 550, endMin: 625 } })
    expect(await d.ran('st')).toEqual([550, 625])
    expect(blockIn('st')).toMatchObject({ startMin: 540, durationMin: 60 })
    // The leader's later passes give it no end of its own again.
    await d.to(11 * 60 + 20)
    expect(await d.ran('st')).toEqual([550, 625])
    expect(await d.folder.undoPastChange(sent(r.ok ? r.undo : null))).toEqual({ ok: true, why: null })
    expect(await d.ran('st')).toEqual([540, 600])
  })

  it('blok dopisany wstecz: w pliku i odbyty w jednym kroku; „Cofnij” także po tym, jak aplikacja zaczęła następny blok', async () => {
    const d = await day()
    const r = await d.folder.pastChange(DAY, { k: 'add', block: NEW })
    expect(r).toMatchObject({ ok: true, hours: { startMin: 600, endMin: 660 } })
    expect(blockIn('zak')).toMatchObject({ startMin: 600, durationMin: 60 })
    expect(await d.ran('zak')).toEqual([600, 660])
    const fix = await d.folder.pastChange(DAY, { k: 'hours', block: 'zak', startMin: 610, endMin: 650 })
    expect(blockIn('zak')).toMatchObject({ startMin: 610, durationMin: 40 })
    expect(await d.ran('zak')).toEqual([610, 650])
    await d.to(12 * 60 + 10)
    expect(await d.folder.undoPastChange(sent(fix.ok ? fix.undo : null))).toEqual({ ok: true, why: null })
    expect(blockIn('zak')).toMatchObject({ startMin: 600, durationMin: 60 })
    expect(await d.folder.undoPastChange(sent(r.ok ? r.undo : null))).toEqual({ ok: true, why: null })
    expect(blockIn('zak')).toBeUndefined()
    expect(await d.ran('zak')).toBeNull()
    expect(await d.folder.undoPastChange(sent(r.ok ? r.undo : null))).toEqual({ ok: false, why: PAST_TEXT.undone, code: 'clickGone' })
  })

  it('zmiana godzin i „Cofnij” spotkane z zapisem z innego komputera: nic nie zapisane – ani plik, ani log – i bez pytania', async () => {
    const d = await day()
    await d.folder.pastChange(DAY, { k: 'add', block: NEW })
    const kept = file()
    const other = file()
    other.blocks.find((b) => b.id === 'zak')!.durationMin = 45
    // The file changes between what the change is judged on and its write.
    d.clashAtWrite(other)
    expect(await d.folder.pastChange(DAY, { k: 'hours', block: 'zak', startMin: 600, endMin: 650 })).toEqual({ ok: false, why: PAST_TEXT.folder })
    expect(d.clash.with).toBeNull()
    expect(blockIn('zak')!.durationMin).toBe(45)
    expect(await d.ran('zak')).toEqual([600, 660])
    expect(d.folder.queue.questions()).toEqual([])

    writeFileSync(join(dataDir, paths.day(DAY)), JSON.stringify(kept))
    const fix = await d.folder.pastChange(DAY, { k: 'hours', block: 'zak', startMin: 610, endMin: 660 })
    d.clashAtWrite(other)
    // Not for good: the next „Cofnij” may do it (no `clickGone`), so its line stays.
    expect(await d.folder.undoPastChange(sent(fix.ok ? fix.undo : null))).toEqual({ ok: false, why: PAST_TEXT.folder })
    expect(d.clash.with).toBeNull()
    expect(blockIn('zak')!.durationMin).toBe(45)
    expect(await d.ran('zak')).toEqual([610, 660])
    expect(d.folder.queue.questions()).toEqual([])
  })

  it('„Usuń” dopisanego wstecz: plik, przebieg i jego własny załącznik jednym krokiem; „Cofnij” oddaje wszystkie trzy, a nieudany log – nic nie zabiera', async () => {
    const d = await day()
    const link = { schema: 1, id: 'zal1', kind: 'link', name: 'Paragon', link: { url: 'https://example.com/a' }, owner: { scope: 'day', date: DAY, blockId: 'zak' }, addedAt: 1, removedAt: null }
    mkdirSync(join(dataDir, 'attachments'), { recursive: true })
    writeFileSync(join(dataDir, attachmentRel('zal1')), JSON.stringify(link))
    const removedAt = () => (JSON.parse(readFileSync(join(dataDir, attachmentRel('zal1')), 'utf8')) as { removedAt: number | null }).removedAt
    await d.folder.pastChange(DAY, { k: 'add', block: NEW })
    const before = blockIn('zak')
    const writeOn = vi.spyOn(d.folder as unknown as { writeOn: () => Promise<unknown> }, 'writeOn').mockRejectedValueOnce(new Error('dysk zajęty'))
    await expect(d.folder.pastChange(DAY, { k: 'remove', blocks: ['zak'] })).rejects.toThrow('dysk zajęty')
    expect(writeOn).toHaveBeenCalledTimes(1)
    expect([blockIn('zak'), await d.ran('zak'), removedAt()]).toEqual([before, [600, 660], null])

    const r = await d.folder.pastChange(DAY, { k: 'remove', blocks: ['zak'] })
    expect(r).toMatchObject({ ok: true })
    expect([blockIn('zak'), await d.ran('zak')]).toEqual([undefined, null])
    expect(removedAt()).not.toBeNull()
    // The list „Ostatnio usunięte” takes it as any removal: with its attachment.
    expect((await d.folder.removedItems()).items.find((x) => x.id === 'zak')).toMatchObject({ kind: 'block', attachments: { ids: ['zal1'] } })
    await d.to(11 * 60 + 20)
    expect(await d.folder.undoPastChange(sent(r.ok ? r.undo : null))).toEqual({ ok: true, why: null })
    expect([blockIn('zak'), await d.ran('zak'), removedAt()]).toEqual([before, [600, 660], null])
  })

  it('nieudany log: dopisany blok nie zostaje w planie, a „Cofnij” nie oddaje samego pliku', async () => {
    const d = await day()
    const writeOn = vi.spyOn(d.folder as unknown as { writeOn: () => Promise<unknown> }, 'writeOn').mockRejectedValueOnce(new Error('dysk zajęty'))
    await expect(d.folder.pastChange(DAY, { k: 'add', block: NEW })).rejects.toThrow('dysk zajęty')
    expect(blockIn('zak')).toBeUndefined()
    const r = await d.folder.pastChange(DAY, { k: 'add', block: NEW })
    writeOn.mockRejectedValueOnce(new Error('dysk zajęty'))
    await expect(d.folder.undoPastChange(sent(r.ok ? r.undo : null))).rejects.toThrow('dysk zajęty')
    expect(blockIn('zak')).toBeDefined()
    expect(await d.ran('zak')).toEqual([600, 660])
    expect(await d.folder.undoPastChange(sent(r.ok ? r.undo : null))).toEqual({ ok: true, why: null })
    expect(blockIn('zak')).toBeUndefined()
  })

  it('dzień miniony, zamknięty: blok da się dopisać i poprawić; jutro – nie', async () => {
    const d = await day()
    await d.folder.closeDay(DAY, 'ritual')
    d.clock.wall += 24 * 3_600_000
    const r = await d.folder.pastChange(DAY, { k: 'add', block: NEW })
    expect(r).toMatchObject({ ok: true })
    expect((await d.folder.readDay(DAY)).events.filter((e) => 'block' in e && e.block === 'zak').map((e) => e.k)).toEqual(['block.start', 'block.end'])
    expect(await d.folder.pastChange('2026-10-23', { k: 'add', block: NEW })).toEqual({ ok: false, why: PAST_TEXT.day })
  })
})
