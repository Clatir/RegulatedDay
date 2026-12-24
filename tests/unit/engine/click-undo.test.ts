/**
 * „Cofnij” of a click of the bar (D564 P18, UX12): „Dalej”, „Skończyłem” (also of a block behind – it was „Zakończ teraz”, D680), „Przedłuż +15” (D1100), „Koniec pracy” and a signal or a
 * pool's assessment („⋯”, „Ocena puli ▸” – D1070) – the action `undoClick` takes back exactly the events that click wrote, while nothing has
 * happened since that depends on them.
 */
import { describe, expect, it } from 'vitest'
import { activityOf } from '@shared/engine/activity'
import { autoActions } from '@shared/engine/auto'
import { lastDrink } from '@shared/engine/care'
import { requestAction, type RequestAction } from '@shared/engine/requests'
import { timerAction, timerNow, type TimerAction } from '@shared/engine/timer'
import { CLICK_UNDO_TEXT } from '@shared/engine/clickUndo'
import { block, Scenario } from './dsl'

const DATE = '2026-10-28' // a Wednesday

function day(plan = [block({ id: 'a', cat: 'inne', at: '08:00', min: 60 }), block({ id: 'b', cat: 'inne', at: '09:00', min: 60 })]) {
  return new Scenario({ date: DATE, plan }).observe('07:00', null)
}

/** A click at `time`: written, with the ids of what it wrote (as `folder.timerClick` answers them). */
function click(s: Scenario, time: string, act: TimerAction): { ok: boolean; why: string | null; code?: string; ids: string[] } {
  const t = s.at(time)
  const r = timerAction(s.contextAt(t), s.stateAt(t), act, t)
  const from = s.events.length
  if (r.ok) s.write(r.events, t)
  return { ok: r.ok, why: r.ok ? null : r.why, ...(!r.ok && r.code ? { code: r.code } : {}), ids: s.events.slice(from).map((e) => e.id) }
}

const fgId = (s: Scenario, time: string) => timerNow(s.state(time)).fg?.info.id ?? null

describe('„Cofnij” kliknięcia paska (undoClick, D564 P18)', () => {
  it('„Dalej” cofnięte: skończony blok biegnie dalej, następny się nie zaczął', () => {
    const s = day()
    click(s, '08:00', { a: 'start', block: 'a' })
    const next = click(s, '08:40', { a: 'next' })
    expect(fgId(s, '08:41')).toBe('b')
    const undo = click(s, '08:41', { a: 'undoClick', ids: next.ids })
    expect(undo.ok).toBe(true)
    const st = s.state('08:42')
    expect(fgId(s, '08:42')).toBe('a')
    expect(st.facts.blocks.get('a')?.endedAt ?? null).toBeNull()
    expect(st.facts.blocks.get('b')?.startedAt ?? null).toBeNull()
    // Taken back once: a second „Cofnij” finds it undone.
    expect(click(s, '08:43', { a: 'undoClick', ids: next.ids })).toMatchObject({ ok: false, why: CLICK_UNDO_TEXT.undone })
  })

  it('odpowiedź, która cofnęła samoczynny koniec bloku: „Cofnij” działa, ale nie, gdy blok w międzyczasie skończył się naprawdę (T6484)', () => {
    const answered = () => {
      const s = day()
      click(s, '08:00', { a: 'start', block: 'a' })
      const at = s.at('08:20')
      s.write([{ k: 'block.end', at, block: 'a', done: true, rule: 'absence' }], at)
      const end = s.events.at(-1)!.id
      const from = s.events.length
      s.write([{ k: 'undo', at: s.at('08:40'), target: end, reason: 'leave' }, { k: 'question.answer', at: s.at('08:40'), question: 'away:x', answer: 'leave', value: null }], s.at('08:40'))
      expect(fgId(s, '08:41')).toBe('a')
      return { s, ids: s.events.slice(from).map((e) => e.id) }
    }
    const free = answered()
    expect(click(free.s, '08:41', { a: 'undoClick', ids: free.ids })).toMatchObject({ ok: true })
    expect(free.s.state('08:42').facts.blocks.get('a')?.endedAt).toBe(260)
    const ended = answered()
    ended.s.write([{ k: 'block.end', at: ended.s.at('08:50'), block: 'a', done: true }], ended.s.at('08:50'), 'pcb')
    expect(click(ended.s, '08:51', { a: 'undoClick', ids: ended.ids })).toMatchObject({ ok: false, why: CLICK_UNDO_TEXT.later })
    expect(ended.s.state('08:52').facts.blocks.get('a')?.endedAt).toBe(290)
  })

  it('… a koniec, który aplikacja zapisała sama zaraz po odpowiedzi (planowany już minął), „Cofnij” nie wstrzymuje (T6484)', () => {
    const s = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'inne', at: '08:00', min: 60 })] })
    s.observe('07:00', '08:20').start('a', '08:00')
    const at = s.at('08:20')
    s.write([{ k: 'block.end', at, block: 'a', done: true, rule: 'absence', autoRule: 'absence' }], at)
    const end = s.events.at(-1)!.id
    const from = s.events.length
    const t = s.at('09:12')
    s.write([{ k: 'undo', at: t, target: end, reason: 'leave' }, { k: 'question.answer', at: t, question: 'away:x', answer: 'leave', value: null }], t)
    const ids = s.events.slice(from).map((e) => e.id)
    const next = s.at('09:13')
    const [ctx, st] = [s.contextAt(next), s.stateAt(next)]
    const own = autoActions({ ctx, state: st, activity: activityOf(ctx.events, st.grid.start, next, 'pca'), now: next, gate: next })
    expect(own.some((e) => e.k === 'block.end' && e.block === 'a')).toBe(true)
    s.write(own, next)
    expect(click(s, '09:14', { a: 'undoClick', ids })).toMatchObject({ ok: true })
    expect(s.state('09:15').facts.blocks.get('a')?.endedAt).toBe(260)
  })

  it('„Koniec pracy” cofnięte: blok biegnie, zaparkowany wraca do planu, koniec pracy znów niepotwierdzony', () => {
    const s = day([block({ id: 'a', cat: 'inne', at: '08:00', min: 60 }), block({ id: 'b', cat: 'inne', at: '10:00', min: 60 })])
    click(s, '08:00', { a: 'start', block: 'a' })
    const end = click(s, '08:50', { a: 'workEnd' })
    expect(s.state('08:51').facts.blocks.get('b')?.parkedAt).not.toBeNull()
    expect(click(s, '08:51', { a: 'undoClick', ids: end.ids }).ok).toBe(true)
    const st = s.state('08:52')
    expect(fgId(s, '08:52')).toBe('a')
    expect(st.facts.blocks.get('b')?.parkedAt ?? null).toBeNull()
    expect(timerNow(st).workEndConfirmed).toBe(false)
  })

  it('„Skończyłem” sesji i „Skończyłem” bloku w tle (D680) cofnięte: blok biegnie dalej', () => {
    const s = day([block({ id: 'ny', cat: 'sesja', at: '15:30', min: 120, fixed: true, bg: false }), block({ id: 'b', cat: 'inne', at: '18:00', min: 60 })])
    click(s, '15:40', { a: 'start', block: 'ny' })
    const fin = click(s, '16:30', { a: 'finish' })
    expect(fgId(s, '16:31')).toBeNull()
    expect(click(s, '16:31', { a: 'undoClick', ids: fin.ids }).ok).toBe(true)
    expect(fgId(s, '16:32')).toBe('ny')
    const bg = click(s, '16:40', { a: 'finish', block: 'ny' })
    expect(click(s, '16:41', { a: 'undoClick', ids: bg.ids }).ok).toBe(true)
    expect(fgId(s, '16:42')).toBe('ny')
  })

  it('odmowa, gdy po kliknięciu coś się zaczęło albo zmieniło przy jego bloku', () => {
    const s = day([block({ id: 'a', cat: 'inne', at: '08:00', min: 60 }), block({ id: 'b', cat: 'inne', at: '09:00', min: 60 }), block({ id: 'c', cat: 'inne', at: '10:00', min: 60 })])
    click(s, '08:00', { a: 'start', block: 'a' })
    const next = click(s, '08:40', { a: 'next' })
    // B (begun by this „Dalej”) paused since: its pause would stand on a block that never began.
    click(s, '08:42', { a: 'pause' })
    // Every refusal of it is final (the bar takes its line away): its code says so, never its words.
    expect(click(s, '08:43', { a: 'undoClick', ids: next.ids })).toMatchObject({ ok: false, why: CLICK_UNDO_TEXT.later, code: 'clickGone' })
    // Another block begun after a „Koniec pracy”: the ended one would run beside it.
    const t = day()
    click(t, '08:00', { a: 'start', block: 'a' })
    const end = click(t, '08:30', { a: 'workEnd' })
    click(t, '08:35', { a: 'startNew', block: 'x', categoryId: 'inne', durationMin: 30 })
    expect(click(t, '08:36', { a: 'undoClick', ids: end.ids })).toMatchObject({ ok: false, why: CLICK_UNDO_TEXT.later })
    expect(fgId(t, '08:37')).toBe('x')
  })

  it('odmowa, gdy po „Koniec pracy” skończyła się prośba albo „Odcinam się”, które trzymały blok (blok zostałby zapauzowany na zawsze)', () => {
    const request = (s: Scenario, time: string, act: RequestAction) => {
      const t = s.at(time)
      const r = requestAction(s.stateAt(t), act, t)
      if (!r.ok) throw new Error(r.why)
      s.write(r.events, t)
    }
    const s = day()
    click(s, '08:00', { a: 'start', block: 'a' })
    request(s, '08:10', { a: 'requestNow', request: 'r1', person: null })
    const end = click(s, '08:15', { a: 'workEnd' })
    expect(end.ok).toBe(true)
    request(s, '08:16', { a: 'requestEnd', request: 'r1' })
    expect(click(s, '08:17', { a: 'undoClick', ids: end.ids })).toMatchObject({ ok: false, why: CLICK_UNDO_TEXT.later })
    // „Odcinam się” that paused the block before the click, ended after it: the same.
    const t = day()
    click(t, '08:00', { a: 'start', block: 'a' })
    click(t, '08:10', { a: 'cutOff' })
    const tEnd = click(t, '08:15', { a: 'workEnd' })
    expect(tEnd.ok).toBe(true)
    click(t, '08:16', { a: 'back' })
    expect(click(t, '08:17', { a: 'undoClick', ids: tEnd.ids })).toMatchObject({ ok: false, why: CLICK_UNDO_TEXT.later })
  })

  it('odmowa dla zdarzeń, których nie ma w logu, i nie z kliknięcia paska; nic nie pisze', () => {
    const s = day()
    click(s, '08:00', { a: 'start', block: 'a' })
    expect(click(s, '08:10', { a: 'undoClick', ids: ['nie-ma'] })).toMatchObject({ ok: false, why: CLICK_UNDO_TEXT.gone })
    expect(click(s, '08:10', { a: 'undoClick', ids: [] })).toMatchObject({ ok: false, why: CLICK_UNDO_TEXT.gone })
    const fewer = click(s, '08:15', { a: 'fewer' })
    expect(click(s, '08:16', { a: 'undoClick', ids: fewer.ids })).toMatchObject({ ok: false, why: CLICK_UNDO_TEXT.foreign })
    expect(fgId(s, '08:17')).toBe('a')
  })

  it('„wypite” cofnięte (D1127, telefon): woda liczy się znowu od poprzedniego; późniejsze kliknięcia tego nie blokują, a „wypite” – innych', () => {
    const s = day()
    const last = (time: string) => lastDrink(s.events, s.state(time))
    click(s, '08:00', { a: 'start', block: 'a' })
    const first = click(s, '08:05', { a: 'drink' })
    const before = last('08:09')
    const drunk = click(s, '08:10', { a: 'drink' })
    expect(last('08:11')).toBe(before + 5 * 60_000)
    const pause = click(s, '08:12', { a: 'pause' })
    expect(click(s, '08:13', { a: 'undoClick', ids: drunk.ids }).ok).toBe(true)
    expect(last('08:14')).toBe(before)
    click(s, '08:14', { a: 'drink' })
    expect(click(s, '08:15', { a: 'undoClick', ids: pause.ids }).ok).toBe(true)
    expect(fgId(s, '08:16')).toBe('a')
    expect(click(s, '08:16', { a: 'undoClick', ids: first.ids }).ok).toBe(true)
  })

  it('sygnał i ocena puli cofnięte: energia jak bez nich (także po późniejszych kliknięciach)', () => {
    const plain = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'inne', at: '08:00', min: 60 })] }).observe('07:00', null)
    plain.checkin('07:30', { head: [1, 1], emotions: [1, 1], senses: [1, 1], body: [1, 1] })
    const s = new Scenario({ date: DATE, plan: [block({ id: 'a', cat: 'inne', at: '08:00', min: 60 })] }).observe('07:00', null)
    s.checkin('07:30', { head: [1, 1], emotions: [1, 1], senses: [1, 1], body: [1, 1] })
    const from = s.events.length
    s.signal('glasses', '08:10')
    const signal = s.events.slice(from).map((e) => e.id)
    expect(s.energy('08:20').now).not.toEqual(plain.energy('08:20').now)
    // A start meanwhile changes nothing for a signal's „Cofnij”.
    click(s, '08:12', { a: 'start', block: 'a' })
    click(plain, '08:12', { a: 'start', block: 'a' })
    expect(click(s, '08:13', { a: 'undoClick', ids: signal }).ok).toBe(true)
    expect(s.energy('08:20').now).toEqual(plain.energy('08:20').now)
  })

  it('D1100: „Przedłuż +15” cofnięte – planowany koniec jak przed kliknięciem, także po kilku dołożeniach; blok zmieniony po nim – odmowa', () => {
    const s = day()
    const end = (time: string) => timerNow(s.state(time)).fg!.plannedEnd
    click(s, '08:00', { a: 'start', block: 'a' })
    const planned = end('08:30')
    const first = click(s, '08:30', { a: 'extend', minutes: 15 })
    const more = click(s, '08:31', { a: 'extend', block: 'a', minutes: 30 })
    expect(end('08:32')).toBe(planned + 45)
    expect(click(s, '08:32', { a: 'undoClick', ids: [...first.ids, ...more.ids] }).ok).toBe(true)
    expect(end('08:33')).toBe(planned)
    expect(s.state('08:33').forecast.find((p) => p.block.id === 'b')!.from).toBe(planned)
    const again = click(s, '08:40', { a: 'extend', minutes: 15 })
    click(s, '08:41', { a: 'pause' })
    expect(click(s, '08:42', { a: 'undoClick', ids: again.ids })).toMatchObject({ ok: false, why: CLICK_UNDO_TEXT.later })
    // A shortening dragged on the axis is no click of the bar (its own „Cofnij” is the window's).
    click(s, '08:43', { a: 'start', block: 'a' })
    const t = s.at('08:44')
    const shorter = click(s, '08:44', { a: 'resize', block: 'a', to: t + 10 * 60_000 })
    expect(shorter.ids).toHaveLength(1)
    expect(click(s, '08:45', { a: 'undoClick', ids: shorter.ids })).toMatchObject({ ok: false, why: CLICK_UNDO_TEXT.foreign })
  })

  it('D1100: „Przedłuż +15” cofnięte także, gdy w międzyczasie zaczął się albo skończył inny blok, prośba albo „Odcinam się” (T6467)', () => {
    const request = (s: Scenario, time: string, act: RequestAction) => {
      const t = s.at(time)
      const r = requestAction(s.stateAt(t), act, t)
      if (!r.ok) throw new Error(r.why)
      s.write(r.events, t)
    }
    const auto = (s: Scenario, time: string) => {
      const t = s.at(time)
      const ctx = s.contextAt(t)
      const st = s.stateAt(t)
      s.write(autoActions({ ctx, state: st, activity: activityOf(ctx.events, st.grid.start, t, 'pca'), now: t, gate: t }), t)
    }
    const minutes = (s: Scenario, time: string) => {
      const f = s.state(time).facts.blocks.get('a')!
      return f.extends.reduce((n, x) => n + x.minutes, 0)
    }
    // Another block (fixed, in the background) begins by itself at its hour.
    const s = day([block({ id: 'a', cat: 'inne', at: '08:00', min: 60 }), block({ id: 'f', cat: 'inne', at: '08:31', min: 10, fixed: true, bg: true })])
    click(s, '08:00', { a: 'start', block: 'a' })
    const ext = click(s, '08:30', { a: 'extend', minutes: 15 })
    auto(s, '08:31')
    expect(s.state('08:31').facts.blocks.get('f')?.startedAt).not.toBeNull()
    expect(click(s, '08:31', { a: 'undoClick', ids: ext.ids })).toMatchObject({ ok: true })
    expect(minutes(s, '08:32')).toBe(0)
    // A block in the background extended while a request begins and ends in front, then „Odcinam się”.
    const t = day([block({ id: 'a', cat: 'inne', at: '08:00', min: 60, bg: true, fixed: true })])
    click(t, '08:00', { a: 'start', block: 'a' })
    const bg = click(t, '08:30', { a: 'extend', block: 'a', minutes: 15 })
    request(t, '08:31', { a: 'requestNow', request: 'r1', person: null })
    request(t, '08:32', { a: 'requestEnd', request: 'r1' })
    click(t, '08:33', { a: 'cutOff' })
    click(t, '08:34', { a: 'back' })
    expect(minutes(t, '08:34')).toBe(15)
    expect(click(t, '08:35', { a: 'undoClick', ids: bg.ids })).toMatchObject({ ok: true })
    expect(minutes(t, '08:36')).toBe(0)
    // Its own block ended since – refused, as ever.
    const again = click(t, '08:37', { a: 'extend', block: 'a', minutes: 15 })
    click(t, '08:38', { a: 'finish', block: 'a' })
    expect(click(t, '08:39', { a: 'undoClick', ids: again.ids })).toMatchObject({ ok: false, why: CLICK_UNDO_TEXT.later })
  })

  it('D1100: „Przedłuż +15” bloku stałego, który skończył się według planu – „Cofnij” oddaje ten koniec', () => {
    const s = day([block({ id: 'f', cat: 'inne', at: '08:00', min: 60, fixed: true })])
    click(s, '08:00', { a: 'start', block: 'f' })
    const t = s.at('09:10')
    const ctx = s.contextAt(t)
    const st = s.stateAt(t)
    s.write(autoActions({ ctx, state: st, activity: activityOf(ctx.events, st.grid.start, t, 'pca'), now: t, gate: t }), t)
    expect(s.state('09:10').facts.blocks.get('f')).toMatchObject({ endRule: 'fixedNoReaction', endedAt: 300 })
    const ext = click(s, '09:12', { a: 'extend', block: 'f', minutes: 15 })
    expect(ext.ids).toHaveLength(2)
    expect(fgId(s, '09:13')).toBe('f')
    expect(click(s, '09:13', { a: 'undoClick', ids: ext.ids }).ok).toBe(true)
    expect(fgId(s, '09:14')).toBeNull()
    expect(s.state('09:14').facts.blocks.get('f')).toMatchObject({ endRule: 'fixedNoReaction', endedAt: 300 })
  })

  it('CO-2: „Zaparkuj” biegnącego, potem reszta przeniesiona na inny dzień (restMoved) – „Cofnij” kliknięcia odmawia (później), blok nie biegnie znowu', () => {
    const s = day()
    click(s, '08:00', { a: 'start', block: 'a' })
    const park = click(s, '08:20', { a: 'park', block: 'a' })
    expect(park.ok).toBe(true)
    const t = s.at('08:30')
    const r = timerAction(s.contextAt(t, { restMoved: ['a'] }), s.stateAt(t), { a: 'undoClick', ids: park.ids }, t)
    expect(r).toMatchObject({ ok: false, why: CLICK_UNDO_TEXT.later })
    // The list's „Cofnij” goes by the same rule.
    const p = timerAction(s.contextAt(t, { restMoved: ['a'] }), s.stateAt(t), { a: 'undoParked', ids: park.ids }, t)
    expect(p).toMatchObject({ ok: false, why: CLICK_UNDO_TEXT.later })
    // Without the rest moved – taken back.
    expect(timerAction(s.contextAt(t), s.stateAt(t), { a: 'undoClick', ids: park.ids }, t).ok).toBe(true)
  })
})
