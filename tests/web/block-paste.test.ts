// @vitest-environment jsdom
/**
 * Kopiowanie bloków Ctrl+C / Ctrl+V (D707): Ctrl+C na zaznaczonych blokach („Dziś”, „Tydzień”, „3 dni”, także hurtem) – schowek aplikacji; Ctrl+V na
 * wybranym dniu wkleja je w te same godziny (godzina planu – blok „po bloku” tam, gdzie go stawia plan): wszystko poza przebiegiem (nazwa, kategoria,
 * wariant, koszt, długość, kroki odznaczone, notatka), zwykły blok (nie seria, nie szablon), bez rozsuwania (ostrzeżenie o nakładaniu), jedna linia
 * „Wklejono N bloków · Cofnij”; sesja, wykład, zjazd, blok bez godziny i blok, którego już nie ma – pominięte. Klawisze: pole tekstu, okno, zaznaczony
 * tekst – nie; zdarzenie `paste` z nowszą treścią schowka systemu (link skopiowany gdzie indziej) – nie bloki.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import type { DataView, DayData, EditEntry, RawRecord, RdApi } from '@shared/api'
import { blockJson } from '@shared/data/dayEdits'
import { setAt } from '@shared/data/merge'
import { clipText, pasteJudge } from '@shared/engine/blockPaste'
import { logicalClock } from '@shared/format'
import { dayFileFrom, type PlanBlock } from '@shared/model/plan'
import { placeLogical } from '@shared/time/day'
import { paths } from '@shared/data/paths'
import { newTask } from '@shared/model/requests'
import { clipCopiedText, PASTE_PAST_TEXT, pasteBlocks } from '@renderer/features/plan/blockPaste'
import { useBlockClipboard, type BlockClipboardOptions } from '@renderer/lib/useBlockClipboard'
import { useBlockClip } from '@renderer/store/blockClip'
import { useData } from '@renderer/store/data'
import { undoGroupLine, useGroupLine } from '@renderer/store/groupLine'
import { useUi } from '@renderer/store/ui'
import { block, lm } from '../unit/engine/dsl'

const TODAY = '2098-12-31'
const MON = '2099-01-05'
const TUE = '2099-01-06'
const flex = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...block({ id, cat: 'inne', at, min, origin: 'user' }), ...o })
const fileOf = (date: string, plan: readonly PlanBlock[]): RawRecord => ({ schema: 1, date, blocks: plan.map((b) => blockJson(b)) })
const dateOf = (rel: string) => /(\d{4}-\d{2}-\d{2})\.json$/.exec(rel)![1]!

const data = useData.getState()
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  Reflect.deleteProperty(window, 'rd')
  useData.setState(data, true)
  useUi.setState({ toasts: [] })
  useGroupLine.setState({ lines: {} })
  useBlockClip.setState({ clip: null })
})

function stub(start: Record<string, RawRecord | null>, requests: RawRecord[] = []) {
  const files: Record<string, RawRecord | null> = { ...start }
  const sent: EditEntry[][] = []
  const rd: Partial<RdApi> = {
    dayFiles: async (dates: readonly string[]) => Object.fromEntries(dates.map((d) => [d, files[d] ?? null])),
    dayData: async (date) => ({ date, dayFile: files[date] ?? null, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false }) as DayData,
    edit: async (entries) => {
      sent.push(entries)
      return entries.map((e) => {
        if (e.rel.startsWith('days/')) files[dateOf(e.rel)] = e.edits.reduce<RawRecord>((r, f) => setAt(r, f.path, f.value) as RawRecord, e.create ? {} : (files[dateOf(e.rel)] ?? {}))
        return { status: 'applied' as const }
      })
    },
    planPushed: async () => undefined,
    dataView: async () => ({ today: TODAY }) as DataView
  }
  Object.defineProperty(window, 'rd', { value: rd, configurable: true, writable: true })
  useData.setState({ view: { today: TODAY, allDay: [], computers: [], attachments: [], requests } as unknown as DataView })
  return { files, sent }
}

describe('D707 – co wkleja się', () => {
  it('godzina planu (także „po bloku”), pominięte: sesja, blok bez godziny, blok, którego nie ma', () => {
    const a = flex('a', '09:00', 60)
    const b: PlanBlock = { ...block({ id: 'b', cat: 'inne', after: 'a', min: 30 }), origin: 'user' }
    const s: PlanBlock = { ...flex('s', '14:00', 60), origin: 'session' }
    const free: PlanBlock = { ...flex('n', '09:00', 30), startMin: null, anchor: null }
    const days = new Map([[MON, { ctx: { plan: [a, b, s, free] } }]])
    const j = pasteJudge(days, [
      { date: MON, id: 'a' },
      { date: MON, id: 'b' },
      { date: MON, id: 's' },
      { date: MON, id: 'n' },
      { date: MON, id: 'gone' },
      { date: MON, id: 'a' }
    ])
    expect(j.take.map((t) => [t.block.id, t.startMin])).toEqual([
      ['a', lm('09:00')],
      ['b', lm('10:00')]
    ])
    expect(j.skipped).toEqual(['sesja', 'bez godziny', 'nie ma w planie'])
    expect(clipText([{ startMin: lm('09:00'), endMin: lm('10:00'), name: 'Pisanie' }], logicalClock)).toBe('09:00–10:00 Pisanie')
    expect(clipCopiedText(2)).toBe('Skopiowano do schowka: 2 bloki')
  })

  it('Ctrl+V na inny dzień: dwa bloki w te same godziny, kopie bez przebiegu i kroków, nic nie rozsuwa; linia „Wklejono 2 bloki · Nakłada się na 1 blok”; „Cofnij” je zdejmuje', async () => {
    const mon = [flex('x', '11:00', 30, { name: 'Pisanie', note: 'notatka', steps: [{ id: 's1', title: 'krok', order: 0, done: true }] }), flex('y', '13:00', 60)]
    const tue = [flex('t', '11:15', 30)]
    const s = stub({ [MON]: fileOf(MON, mon), [TUE]: fileOf(TUE, tue) })
    const r = await pasteBlocks({
      view: 'week',
      keys: [
        { date: MON, id: 'x' },
        { date: MON, id: 'y' }
      ],
      to: TUE
    })
    expect(r).toMatchObject({ saved: true, pasted: 2 })
    const after = dayFileFrom(s.files[TUE]!, TUE).blocks
    expect(after.find((b) => b.id === 't')!.startMin).toBe(lm('11:15'))
    const copies = after.filter((b) => b.id !== 't')
    expect(copies.map((b) => [b.startMin, b.durationMin, b.origin]).sort()).toEqual([
      [lm('11:00'), 30, 'user'],
      [lm('13:00'), 60, 'user']
    ])
    const x = copies.find((b) => b.startMin === lm('11:00'))!
    expect(x).toMatchObject({ name: 'Pisanie', note: 'notatka', categoryId: 'inne' })
    expect(x.steps.map((st) => st.done)).toEqual([false])
    // The originals stay.
    expect(dayFileFrom(s.files[MON]!, MON).blocks.map((b) => b.id)).toEqual(['x', 'y'])
    expect(useGroupLine.getState().lines.week?.text).toBe('Wklejono 2 bloki · Nakłada się na 1 blok')
    await act(() => undoGroupLine('week'))
    expect(dayFileFrom(s.files[TUE]!, TUE).blocks.map((b) => b.id)).toEqual(['t'])
  })

  it('blok zadania: nowa sprawa idzie za plikiem dnia (T923) – plik dnia pierwszy, sprawa z `after: [0]`', async () => {
    const task = { ...newTask('t1', 1, TODAY, { title: 'Napisać raport' })!, day: MON, block: 'x', state: 'planned' } as unknown as RawRecord
    const s = stub({ [MON]: fileOf(MON, [flex('x', '11:00', 30, { task: 't1' })]), [TUE]: null }, [task])
    expect(await pasteBlocks({ view: 'week', keys: [{ date: MON, id: 'x' }], to: TUE, at: placeLogical(TODAY, 600) })).toMatchObject({ saved: true, pasted: 1 })
    const copy = dayFileFrom(s.files[TUE]!, TUE).blocks[0]!
    expect(copy.task).not.toBe('t1')
    expect(s.sent[0]!.map((e) => [e.rel, e.after ?? null])).toEqual([
      [paths.day(TUE), null],
      [paths.record('request', copy.task!), [0]]
    ])
  })

  it('na miniony dzień – nic, dymek mówi dlaczego', async () => {
    const s = stub({ [MON]: fileOf(MON, [flex('x', '11:00', 30)]) })
    const r = await pasteBlocks({ view: 'today', keys: [{ date: MON, id: 'x' }], to: '2098-12-30', at: placeLogical(TODAY, 600) })
    expect(r.saved).toBe(false)
    expect(s.sent).toHaveLength(0)
    expect(useUi.getState().toasts.map((t) => t.text)).toContain(PASTE_PAST_TEXT)
  })
})

describe('D707 – klawisze Ctrl+C / Ctrl+V', () => {
  let root: Root | null = null
  afterEach(() => {
    act(() => root?.unmount())
    root = null
    document.body.innerHTML = ''
  })
  function Probe(p: BlockClipboardOptions) {
    useBlockClipboard(p)
    return createElement('input', { 'data-testid': 'field' })
  }
  async function mount(o: Partial<BlockClipboardOptions> = {}) {
    const paste = vi.fn()
    const copied = vi.fn()
    const host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
    const props: BlockClipboardOptions = { enabled: true, when: () => true, copy: () => ({ keys: [{ date: MON, id: 'x' }], text: '11:00–11:30 Pisanie' }), paste, copied, ...o }
    await act(async () => root!.render(createElement(Probe, props)))
    return { paste, copied }
  }
  const key = (code: 'KeyC' | 'KeyV', target: EventTarget = document.body) => target.dispatchEvent(new KeyboardEvent('keydown', { code, ctrlKey: true, bubbles: true, cancelable: true }))
  // The hook's own turn after the key (`setTimeout(0)` – the `copy` / `paste` event comes before it) – run by the fake clock, no waiting.
  beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }))
  afterEach(() => void vi.useRealTimers())
  const tick = () => vi.runAllTimers()

  it('Ctrl+C – schowek aplikacji (+ dymek), Ctrl+V bez zdarzenia `paste` – wklejenie', async () => {
    const m = await mount()
    key('KeyC')
    expect(useBlockClip.getState().clip?.keys).toEqual([{ date: MON, id: 'x' }])
    expect(m.copied).toHaveBeenCalledWith(1)
    tick()
    key('KeyV')
    tick()
    expect(m.paste).toHaveBeenCalledWith([{ date: MON, id: 'x' }])
  })

  it('w polu tekstu – nic; nic nie zaznaczone – nic', async () => {
    const m = await mount({ copy: () => null })
    key('KeyC')
    expect(useBlockClip.getState().clip).toBeNull()
    useBlockClip.setState({ clip: { keys: [{ date: MON, id: 'x' }], text: 't', marked: false } })
    key('KeyV', document.querySelector('[data-testid="field"]')!)
    tick()
    expect(m.paste).not.toHaveBeenCalled()
  })

  it('zdarzenie `paste` z nowszą treścią schowka systemu – nie bloki (strona wkleja swoje); z tą samą – bloki', async () => {
    const m = await mount()
    useBlockClip.setState({ clip: { keys: [{ date: MON, id: 'x' }], text: '11:00–11:30 Pisanie', marked: true } })
    const paste = (text: string) => {
      const e = new Event('paste', { bubbles: true, cancelable: true }) as Event & { clipboardData: { getData: () => string } }
      Object.defineProperty(e, 'clipboardData', { value: { getData: () => text } })
      document.body.dispatchEvent(e)
      return e
    }
    key('KeyV')
    const other = paste('https://example.com')
    tick()
    expect(other.defaultPrevented).toBe(false)
    expect(m.paste).not.toHaveBeenCalled()
    key('KeyV')
    const same = paste('11:00–11:30 Pisanie')
    tick()
    expect(same.defaultPrevented).toBe(true)
    expect(m.paste).toHaveBeenCalledTimes(1)
  })
})
