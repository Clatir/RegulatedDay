// @vitest-environment jsdom
/**
 * Ctrl+C / Ctrl+V in „Szablony” (D1103): the copied blocks of a template – or of a day – pasted into the version shown of another
 * template at their hours (nothing pushed apart; sessions and lectures of a day left out; a template's session stays that session),
 * and a template's block pasted onto a day; one line with „Cofnij”.
 */
import { act } from 'react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { nameWithoutCases } from '@shared/blockName'
import { pasteJudge } from '@shared/engine/blockPaste'
import { paths } from '@shared/data/paths'
import { templateJson } from '@shared/model/defaults'
import { isSessionEntry, planBlock, templateFrom, type PlanBlock, type Template } from '@shared/model/plan'
import { rdFrom } from '@shared/model/rd'
import { requestFrom } from '@shared/model/requests'
import { DEFAULT_SETTINGS } from '@shared/model/settings'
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

  it('blok „po sesji” zapisany jako `session:<id>` (T6461): godzina końca sesji – do szablonu i na dzień; sesji nie ma w wersji – „bez godziny”', async () => {
    // The entry of session „ny” has an id of its own (T1406); „z” follows a block that follows the session.
    const ny = { ...session, id: 'ny-sesja', session: { ...session.session!, id: 'ny' } }
    const after = (id: string, anchor: string, min: number) => ({ ...own(id, '10:00', min, { name: id }), startMin: null, anchor })
    const C = tpl('c', [ny, after('j', 'session:ny', 30), after('z', 'j', 15), after('l', 'session:londyn', 30)])
    const keys = ['j', 'z', 'l'].map((id) => key('c', id))
    const s = stub({ [D2]: null }, [], { templates: [templateJson(C), templateJson(B)] })
    const r = await pasteIntoTemplate({ keys, templateId: 'b', from: FROM, at: AT })
    expect(r).toMatchObject({ saved: true, pasted: 2 })
    expect(r.text).toContain('pominięto 1: bez godziny')
    const made = versionOf(s.recs.get(paths.record('template', 'b')))!.blocks.slice(1)
    expect(made.map((b) => [b.name, b.startMin, b.anchor])).toEqual([
      ['j', lm('16:00'), null],
      ['z', lm('16:30'), null]
    ])
    await pasteBlocks({ view: 'today', keys, to: D2, at: AT })
    expect(blocksOf(s.files[D2], D2).map((b) => [b.name, b.startMin])).toEqual([
      ['j', lm('16:00')],
      ['z', lm('16:30')]
    ])
  })

  it('blok zadania i blok prośby do szablonu (T6462): nazwa, jaką mają na dniu, bez samych spraw; własna nazwa zostaje', async () => {
    const task = { schema: 1, id: 't1', kind: 'task', title: 'Raport kwartalny', createdAt: 1, state: 'planned', list: 'inbox', day: D1, block: 'z' }
    const ask = { schema: 1, id: 'r1', kind: 'request', person: null, note: 'kupić mleko', createdAt: 1, state: 'planned', list: 'inbox', day: D1, block: 'p' }
    const plan = [flex('z', '09:00', 30, { task: 't1' }), flex('p', '10:00', 15, { requests: ['r1'] }), flex('w', '11:00', 30, { task: 't1', name: 'Własna' }), flex('g', '12:00', 30, { task: 'usuniete' })]
    const s = stub({ [D1]: fileOf(D1, plan) }, [task, ask], { templates: [templateJson(B)] })
    const r = await pasteIntoTemplate({ keys: plan.map((b) => ({ date: D1, id: b.id })), templateId: 'b', from: FROM, at: AT })
    expect(r).toMatchObject({ saved: true, pasted: 4 })
    const made = versionOf(s.recs.get(paths.record('template', 'b')))!.blocks.slice(1)
    expect(made.map((b) => [b.name, b.task, b.requests])).toEqual([
      ['Raport kwartalny', null, []],
      ['Prośba: bez osoby – kupić mleko', null, []],
      ['Własna', null, []],
      [null, null, []]
    ])
  })
})

describe('nazwa bloku bez jego spraw (T6462)', () => {
  const asks = ['Mama', 'Tata'].map((name, i) => requestFrom({ schema: 1, id: `r${i}`, kind: 'request', person: `p${i}`, note: i ? '' : 'zakupy', createdAt: 1, state: 'planned', list: 'inbox' })!)
  const names = {
    rd: { ...rdFrom({}), people: [{ id: 'p0', name: 'Mama' }, { id: 'p1', name: 'Tata' }] } as unknown as ReturnType<typeof rdFrom>,
    settings: DEFAULT_SETTINGS,
    routines: [{ id: 'rano', name: 'Poranek' }] as never,
    requests: asks
  }
  const b = (o: Partial<PlanBlock>) => nameWithoutCases(own('x', '09:00', 30, o), names)

  it('prośba – osoba i notatka, kilka – osoby; rutyna i brak rekordu – bez własnej nazwy; najwyżej 120 znaków', () => {
    expect(b({ requests: ['r0'] })).toBe('Prośba: Mama – zakupy')
    expect(b({ requests: ['r0', 'r1'] })).toBe('Prośby: Mama, Tata')
    expect(b({ requests: ['r0', 'nie-ma'] })).toBe('Prośba: Mama – zakupy')
    expect(b({ requests: ['nie-ma'] })).toBeNull()
    expect(b({ routine: 'rano', requests: ['r0'] })).toBeNull()
    expect(b({})).toBeNull()
    expect(nameWithoutCases(own('x', '09:00', 30, { requests: ['r0'] }), { ...names, requests: [{ ...asks[0]!, note: 'a'.repeat(300) }] })).toHaveLength(120)
  })
})
