// @vitest-environment jsdom
/**
 * Ctrl+C / Ctrl+V in „Szablony” (D1103): the copied blocks of a template – or of a day – pasted into the version shown of another
 * template at their hours (nothing pushed apart; sessions and lectures of a day left out; a template's session stays that session),
 * and a template's block pasted onto a day; one line with „Cofnij”.
 */
import { act } from 'react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { pasteJudge } from '@shared/engine/blockPaste'
import { paths } from '@shared/data/paths'
import { templateJson } from '@shared/model/defaults'
import { isSessionEntry, planBlock, templateFrom, type PlanBlock, type Template } from '@shared/model/plan'
import { pasteBlocks, pasteIntoTemplate } from '@renderer/features/plan/blockPaste'
import { useData } from '@renderer/store/data'
import { undoGroupLine, useGroupLine } from '@renderer/store/groupLine'
import { useUi } from '@renderer/store/ui'
import { lm } from '../unit/engine/dsl'
import { AT, blocksOf, D1, D2, fileOf, flex, stub } from './copyStub'

const data = useData.getState()
beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterEach(() => {
  useData.setState(data, true)
  useUi.setState({ toasts: [] })
  useGroupLine.setState({ lines: {} })
})

const FROM = '2099-01-01'
const own = (id: string, at: string, min: number, o: Partial<PlanBlock> = {}): PlanBlock => ({ ...planBlock({ id, categoryId: 'inne', startMin: lm(at), durationMin: min, origin: 'template' }), ...o })
const session = own('s1', '14:00', 120, { session: { zone: 'America/New_York', markets: [], days: ['yes', 'yes', 'yes', 'yes', 'yes', 'no', 'no'] } })
const tpl = (id: string, blocks: PlanBlock[]): Template => ({ id, name: id, dayType: 'zwykly', weekdays: [], archived: false, versions: [{ from: '2000-01-01', blocks, budgetMin: null, maxMin: null }] })
const A = tpl('a', [own('x', '09:00', 45, { name: 'Pisanie', note: 'notatka' }), { ...own('y', '10:00', 30), startMin: null, anchor: 'x' }, session])
const B = tpl('b', [own('t', '09:30', 30)])

const versionOf = (raw: unknown, from = FROM) => templateFrom(raw)!.versions.find((v) => v.from === from) ?? null
const key = (templateId: string, id: string) => ({ date: '', id, template: { id: templateId, from: FROM } })

describe('D1103 – co wkleja się z szablonu', () => {
  it('sesja szablonu: na dzień – pominięta jak sesja dnia; do szablonu – wklejana', () => {
    const plans = new Map([[`template:a:${FROM}`, { ctx: { plan: A.versions[0]!.blocks } }]])
    const keys = [key('a', 'x'), key('a', 's1')]
    expect(pasteJudge(plans, keys, { toDay: true }).skipped).toEqual(['sesja'])
    expect(pasteJudge(plans, keys).take.map((t) => t.block.id)).toEqual(['x', 's1'])
  })

  it('blok szablonu A do szablonu B: te same godziny (blok „po bloku” tam, gdzie stoi), sesja zostaje tą samą sesją; linia i „Cofnij”', async () => {
    const s = stub({}, [], { templates: [templateJson(A), templateJson(B)] })
    const r = await pasteIntoTemplate({ keys: [key('a', 'x'), key('a', 'y'), key('a', 's1')], templateId: 'b', from: FROM, at: AT })
    expect(r).toMatchObject({ saved: true, pasted: 3 })
    const blocks = versionOf(s.recs.get(paths.record('template', 'b')))!.blocks
    expect(blocks.map((b) => [b.startMin, b.durationMin, b.origin])).toEqual([
      [lm('09:30'), 30, 'template'],
      [lm('09:00'), 45, 'template'],
      [lm('09:45'), 30, 'template'],
      [lm('14:00'), 120, 'template']
    ])
    expect(blocks[1]).toMatchObject({ name: 'Pisanie', note: 'notatka' })
    expect(blocks[1]!.id).not.toBe('x')
    const pasted = blocks[3]!
    expect(isSessionEntry(pasted) && pasted.session.id).toBe('s1')
    // The source stays as it was.
    expect(templateFrom(s.recs.get(paths.record('template', 'a')))!.versions).toHaveLength(1)
    expect(useGroupLine.getState().lines.template?.text).toContain('Wklejono 3 bloki')
    expect(useGroupLine.getState().lines.template?.text).toContain('Nakłada się na')
    await act(() => undoGroupLine('template'))
    expect(versionOf(s.recs.get(paths.record('template', 'b')))).toBeNull()
  })

  it('wklejone drugi raz do tego samego szablonu – sesja dostaje własną (T1461)', async () => {
    const s = stub({}, [], { templates: [templateJson(A)] })
    await pasteIntoTemplate({ keys: [key('a', 's1')], templateId: 'a', from: FROM, at: AT })
    const blocks = versionOf(s.recs.get(paths.record('template', 'a')))!.blocks.filter(isSessionEntry)
    expect(blocks).toHaveLength(2)
    expect(blocks[1]!.session.id).toBeUndefined()
  })

  it('blok dnia do szablonu: o swojej godzinie, bez przebiegu; sesja i wykład dnia pominięte', async () => {
    const s = stub({ [D1]: fileOf(D1, [flex('d', '11:00', 30, { name: 'Raport' }), { ...flex('z', '15:00', 60), origin: 'lecture' }]) }, [], { templates: [templateJson(B)] })
    const r = await pasteIntoTemplate({ keys: [{ date: D1, id: 'd' }, { date: D1, id: 'z' }], templateId: 'b', from: FROM, at: AT })
    expect(r).toMatchObject({ saved: true, pasted: 1 })
    const made = versionOf(s.recs.get(paths.record('template', 'b')))!.blocks.find((b) => b.id !== 't')!
    expect(made).toMatchObject({ startMin: lm('11:00'), durationMin: 30, name: 'Raport', origin: 'template', requests: [], task: null })
    expect(r.text).toContain('pominięto 1: wykład')
  })

  it('blok szablonu na dzień (Ctrl+V w „Dziś”): blok Twój o godzinie z szablonu', async () => {
    const s = stub({ [D2]: null }, [], { templates: [templateJson(A)] })
    const r = await pasteBlocks({ view: 'today', keys: [key('a', 'x'), key('a', 's1')], to: D2, at: AT })
    expect(r).toMatchObject({ saved: true, pasted: 1 })
    expect(blocksOf(s.files[D2], D2).map((b) => [b.startMin, b.name, b.origin])).toEqual([[lm('09:00'), 'Pisanie', 'user']])
    expect(r.text).toContain('pominięto 1: sesja')
  })
})
