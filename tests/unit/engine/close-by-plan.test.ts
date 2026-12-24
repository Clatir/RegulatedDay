/**
 * D1097 „Zamknij dzień · N według planu”: one write takes the blocks „bez zapisu” as done by their plan and closes the day, one „Cofnij” takes it all back;
 * D1106: the close from the bar's one line does the rest of „Tak” of „Koniec pracy?” – the flexible work ahead parked –, taken back with it too.
 */
import { describe, expect, it } from 'vitest'
import { feltItems } from '@shared/engine/felt'
import { CLOSE_UNDO, closeDayDrafts, closeUndoEvents, ritualRows, ritualView, unrecordedBlocks, type CloseOptions } from '@shared/engine/ritual'
import type { PlanBlock } from '@shared/model/plan'
import { block, hhmm, Scenario } from './dsl'

const DATE = '2026-10-28' // a Wednesday

/** Work 08:00–09:00 ran; 10:00–11:00 and a fixed 12:00–13:00 passed without a start; c parked; f still ahead (20:00). */
function day(more: PlanBlock[] = []) {
  return new Scenario({
    date: DATE,
    plan: [
      block({ id: 'a', cat: 'inne', at: '08:00', min: 60 }),
      block({ id: 'b', cat: 'inne', at: '10:00', min: 60 }),
      block({ id: 'x', cat: 'inne', at: '12:00', min: 60, fixed: true }),
      block({ id: 'c', cat: 'inne', at: '14:00', min: 60 }),
      block({ id: 'f', cat: 'inne', at: '20:00', min: 60 }),
      ...more
    ]
  })
    .using('07:00', '23:59')
    .ran('a', '08:00', '09:00')
    .raw({ k: 'block.park', block: 'c', at: Date.parse('2026-10-28T13:00:00+01:00'), rule: null }, '13:00')
}

/** The close at `time` written as the folder writes it; its events and the state after it. */
function close(s: Scenario, time: string, o: CloseOptions = {}, felt = true) {
  const t = s.at(time)
  const out = closeDayDrafts(s.contextAt(t), s.stateAt(t), 'ritual', t, felt, o)
  const from = s.events.length
  s.write(out.drafts as unknown as Array<Record<string, unknown>>, t)
  return { ...out, written: s.events.slice(from) }
}

const names = (drafts: ReadonlyArray<{ k: string }>) => drafts.map((d) => `${d.k} ${((d as { block?: string }).block ?? '')}`.trim())

describe('bloki bez zapisu (D1097)', () => {
  it('to bloki planu, których czas minął bez startu – te same co wiersze „niezaczęty” rytuału; zaparkowany, zaczęty i ten przed nami nie', () => {
    const s = day()
    expect(unrecordedBlocks(s.state('18:00'))).toEqual(['b', 'x'])
    expect(ritualRows(s.state('18:00'), null).filter((r) => r.kind === 'skipped').map((r) => r.id)).toEqual([`ritual:${DATE}:skipped:b`, `ritual:${DATE}:skipped:x`])
    expect(unrecordedBlocks(s.state('10:30'))).toEqual([])
  })
})

describe('„Zamknij dzień · N według planu” (D1097)', () => {
  it('jeden zapis: bloki odbyły się według planu, koniec pracy tam, gdzie kończy się potwierdzona praca, dzień zamknięty', () => {
    const s = day()
    const r = close(s, '18:00', { byPlan: ['b', 'x'] })
    expect(names(r.drafts)).toEqual(['block.start b', 'block.end b', 'block.start x', 'block.end x', 'work.end', 'day.felt', 'ritual.close'])
    expect(r.confirmed).toEqual(['b', 'x'])
    const st = s.state('18:05')
    expect(st.facts.closed).toMatchObject({ how: 'ritual' })
    expect(['b', 'x'].map((id) => [hhmm(st, st.facts.blocks.get(id)!.startedAt), hhmm(st, st.facts.blocks.get(id)!.endedAt), st.facts.blocks.get(id)!.startHow])).toEqual([
      ['10:00', '11:00', 'plan'],
      ['12:00', '13:00', 'plan']
    ])
    expect(hhmm(st, st.workEnd)).toBe('13:00')
    expect(unrecordedBlocks(st)).toEqual([])
  })

  it('„Zamknij bez nich” – zamknięcie jak dotąd: bloki zostają bez zapisu, koniec pracy tam, gdzie stanęła', () => {
    const s = day()
    const r = close(s, '18:00')
    expect(names(r.drafts)).toEqual(['work.end', 'day.felt', 'ritual.close'])
    const st = s.state('18:05')
    expect(hhmm(st, st.workEnd)).toBe('09:00')
    expect(unrecordedBlocks(st)).toEqual(['b', 'x'])
  })

  it('tylko pokazane przy kliknięciu: odwołany w międzyczasie i ten, którego czas dopiero minął, zostają', () => {
    const s = day()
    s.raw({ k: 'block.cancel', block: 'b', at: s.at('17:59'), rule: 'ritual' }, '17:59')
    const r = close(s, '21:30', { byPlan: ['b', 'x'] })
    expect(r.confirmed).toEqual(['x'])
    expect(unrecordedBlocks(s.state('21:35'))).toEqual(['f'])
  })

  it('rano („Jak zapisano”) nic się nie potwierdza – nawet z listą', () => {
    const s = day()
    const t = s.at('18:00')
    expect(names(closeDayDrafts(s.contextAt(t), s.stateAt(t), 'asWritten', t, false, { byPlan: ['b', 'x'] }).drafts)).toEqual(['work.end', 'ritual.close'])
  })

  it('pytanie o dzień, którego nie było (nic nie zaczęte): potwierdzone bloki nie dostają domyślnej odpowiedzi', () => {
    const s = new Scenario({ date: DATE, plan: [block({ id: 'b', cat: 'inne', at: '10:00', min: 60 })] }).using('07:00', '23:59')
    const t = s.at('18:00')
    expect(feltItems(s.contextAt(t), s.stateAt(t))).toEqual([])
    const r = close(s, '18:00', { byPlan: ['b'] })
    expect(names(r.drafts)).toEqual(['block.start b', 'block.end b', 'work.end', 'ritual.close'])
    expect(r.drafts.at(-1)).not.toHaveProperty('felt')
  })

  it('jedno „Cofnij”: dzień otwarty, bloki znowu bez zapisu, koniec pracy niepotwierdzony', () => {
    const s = day()
    const r = close(s, '18:00', { byPlan: ['b', 'x'] })
    const t = s.at('18:01')
    const undo = closeUndoEvents(s.stateAt(t), s.contextAt(t).events, r.written.map((e) => e.id), t)
    expect(Array.isArray(undo) && undo.map((d) => d.target).sort()).toEqual(r.written.map((e) => e.id).sort())
    s.write(undo as unknown as Array<Record<string, unknown>>, t)
    const st = s.state('18:02')
    expect(st.facts.closed).toBeNull()
    expect(st.facts.workEnds).toEqual([])
    expect(unrecordedBlocks(st)).toEqual(['b', 'x'])
  })

  it('„Cofnij” nie rusza bloku zmienionego od zamknięcia; obce „odbył się” – odmowa', () => {
    const s = day()
    const r = close(s, '18:00', { byPlan: ['b', 'x'] })
    s.raw({ k: 'block.fix', block: 'x', what: 'end', at: s.at('12:30') }, '18:00')
    const t = s.at('18:01')
    const ids = r.written.map((e) => e.id)
    const kept: string[] = []
    const undo = closeUndoEvents(s.stateAt(t), s.contextAt(t).events, ids, t, kept)
    expect(kept).toEqual(['x'])
    const ofX = r.written.filter((e) => (e as { block?: string }).block === 'x').map((e) => e.id)
    expect(Array.isArray(undo) && undo.map((d) => d.target).sort()).toEqual(ids.filter((id) => !ofX.includes(id)).sort())
    // A start clicked by hand among the ids is not the close's.
    const started = s.events.find((e) => e.k === 'block.start' && (e as { block?: string }).block === 'a')!
    expect(closeUndoEvents(s.stateAt(t), s.contextAt(t).events, [...ids, started.id], t)).toBe(CLOSE_UNDO.foreign)
  })

  it('widok rytuału mówi, co zmienia zamknięcie z blokami według planu; bez takich bloków i po zamknięciu – nic osobnego', () => {
    const s = day()
    const at = (time: string) => ritualView(s.contextAt(s.at(time)), s.at(time))
    const v = at('18:00')
    expect(v.byPlan).toBeDefined()
    expect(v.byPlan).not.toEqual(v.asWritten)
    expect(at('09:30').byPlan).toBeUndefined()
    close(s, '18:00')
    expect(at('18:05').byPlan).toBeUndefined()
  })
})

describe('ocena kończy pracę jak „Tak” na „Koniec pracy?” (D1106)', () => {
  it('elastyczna praca przed nami idzie do „Zaparkowane”, blok bez zapisu zostaje rytuałowi; bez tej opcji nic się nie parkuje', () => {
    const s = day()
    expect(names(close(day(), '18:00').drafts)).not.toContain('block.park f')
    const r = close(s, '18:00', { endWork: true })
    expect(names(r.drafts)).toEqual(['work.end', 'block.park f', 'day.felt', 'ritual.close'])
    expect(s.state('18:05').facts.blocks.get('f')?.parkedAt).not.toBeNull()
    expect(unrecordedBlocks(s.state('18:05'))).toEqual(['b', 'x'])
  })

  it('„Cofnij” zdejmuje też to parkowanie', () => {
    const s = day()
    const r = close(s, '18:00', { endWork: true, byPlan: ['b', 'x'] })
    const t = s.at('18:01')
    const undo = closeUndoEvents(s.stateAt(t), s.contextAt(t).events, r.written.map((e) => e.id), t)
    s.write(undo as unknown as Array<Record<string, unknown>>, t)
    const st = s.state('18:02')
    expect(st.facts.blocks.get('f')?.parkedAt ?? null).toBeNull()
    expect(st.facts.closed).toBeNull()
  })
})
