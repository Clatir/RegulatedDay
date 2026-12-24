/**
 * D1116: the global shortcuts of the bar's buttons without a window. What is saved (none at the start, never one that writes a Polish character), whose a combination is,
 * their registration (given back, taken by another program and tried again, the same keys as „Do Skrzynki” or as each other, a key held down) and which button of the bar
 * a pressed one clicks – kept alike with the phone's one button (`phoneMain`).
 */
import { describe, expect, it, vi } from 'vitest'
import type { BarShortcuts } from '@shared/api'
import { barKeyClick, iconTip, keySaidText } from '@shared/barKeyAct'
import { BAR_KEYS, barKeyFrom, DEFAULT_MACHINE_PREFS, keyOwner, machinePrefsFrom, patchMachinePrefs, writesPolish, type BarKey, type MachinePrefs } from '@shared/machine'
import { ALL_BUTTONS, noFolderView, type BarLine, type WidgetView } from '@shared/widget'

vi.mock('electron', () => ({ globalShortcut: { register: () => true, unregister: () => undefined } }))
/** The phone's own rule (`phoneLine.ts`, pure) – loaded by name: the renderer is not in this project's files (as `tests/fs/phone-row.test.ts`). */
type PhoneMain = { kind: 'confirm' } | { kind: 'act'; id: string; action: string; arg?: string }
const PHONE_LINE: string = '@renderer/widget/phoneLine'
const { phoneMain } = (await import(/* @vite-ignore */ PHONE_LINE)) as { phoneMain: (view: WidgetView, pending: WidgetView['pending']) => PhoneMain | null }
const { BarKeys, HELD_FIRST_MS, HELD_NEXT_MS, NO_BAR_KEYS, touchesBarKeys } = await import('../../src/main/barKeys')

const prefs = (barKeys: Partial<MachinePrefs['barKeys']> = {}, more: Partial<MachinePrefs> = {}): MachinePrefs => ({ ...DEFAULT_MACHINE_PREFS, barKeys: { ...DEFAULT_MACHINE_PREFS.barKeys, ...barKeys }, ...more })

describe('zapis w ustawieniach tego komputera', () => {
  it('na start żaden; plik starszej wersji – też żaden; „Do Skrzynki” zostaje, jak było', () => {
    expect(DEFAULT_MACHINE_PREFS.barKeys).toEqual({ main: null, next: null, extend: null })
    expect(machinePrefsFrom({ quickKey: 'Super+Alt+K' })).toMatchObject({ quickKey: 'Super+Alt+K', barKeys: { main: null, next: null, extend: null } })
    for (const bad of [null, 7, [], 'Ctrl+K']) expect(machinePrefsFrom({ barKeys: bad }).barKeys).toEqual({ main: null, next: null, extend: null })
  })

  it('wpisany – w stałej kolejności klawiszy; skrót z polskim znakiem (AltGr) i niepełny – żaden', () => {
    expect(patchMachinePrefs(DEFAULT_MACHINE_PREFS, { barKeys: { main: 'alt+super+j', next: 'Ctrl+Alt+N', extend: 'J' } }).barKeys).toEqual({ main: 'Super+Alt+J', next: null, extend: null })
    for (const letter of 'ACELNOSXZU') {
      expect(writesPolish(`Ctrl+Alt+${letter}`), letter).toBe(true)
      expect(writesPolish(`Ctrl+Alt+Shift+${letter}`), letter).toBe(true)
      expect(barKeyFrom(`Ctrl+Alt+${letter}`), letter).toBeNull()
      // With the Windows key no character is written.
      expect(barKeyFrom(`Win+Ctrl+Alt+${letter}`.replace('Win', 'Super')), letter).toBe(`Super+Ctrl+Alt+${letter}`)
    }
    for (const fine of ['Ctrl+Alt+K', 'Ctrl+Alt+F5', 'Ctrl+Alt+1', 'Ctrl+Shift+L', 'Alt+Shift+Z']) expect(barKeyFrom(fine), fine).toBe(fine)
  })

  it('czyja jest kombinacja: „Do Skrzynki” tylko, gdy włączony', () => {
    const p = prefs({ main: 'Super+Alt+N', next: 'Super+Alt+M' })
    expect(keyOwner(p, 'Super+Alt+N', 'main')).toBe('quick')
    expect(keyOwner({ ...p, quickOn: false }, 'Super+Alt+N', 'main')).toBeNull()
    expect(keyOwner(p, 'Super+Alt+N', 'quick')).toBe('main')
    expect(keyOwner(p, 'Super+Alt+M', 'extend')).toBe('next')
    expect(keyOwner(p, 'Super+Alt+M', 'next')).toBeNull()
  })
})

function make(refuse: string[] = []) {
  const pressed = new Map<string, () => void>()
  const gone: string[] = []
  const said: BarShortcuts[] = []
  const logs: string[] = []
  const clicks: BarKey[] = []
  const clock = { mono: 10_000 }
  const keys = new BarKeys({
    press: (k) => clicks.push(k),
    changed: (s) => said.push(s),
    log: (m) => logs.push(m),
    mono: () => clock.mono,
    shortcuts: {
      // As Electron: a combination registered already by the app itself is refused too.
      register: (key: string, cb: () => void) => !refuse.includes(key) && !pressed.has(key) && !!pressed.set(key, cb),
      unregister: (key: string) => void (gone.push(key), pressed.delete(key))
    } as never
  })
  return { keys, pressed, gone, said, logs, clicks, clock }
}

describe('rejestracja', () => {
  it('na start nic nie zabiera żadnego klawisza; ustawiony działa od razu, zmieniony i pusty – oddany', () => {
    const m = make()
    m.keys.apply(prefs())
    expect([m.pressed.size, m.said.length, m.keys.now]).toEqual([0, 0, NO_BAR_KEYS])
    m.keys.apply(prefs({ main: 'Super+Alt+J', extend: 'Super+Alt+K' }))
    expect([...m.pressed.keys()]).toEqual(['Super+Alt+J', 'Super+Alt+K'])
    expect(m.keys.now).toEqual({ main: { key: 'Super+Alt+J', state: 'on' }, next: { key: null, state: 'off' }, extend: { key: 'Super+Alt+K', state: 'on' } })
    m.pressed.get('Super+Alt+K')!()
    expect(m.clicks).toEqual(['extend'])
    m.keys.apply(prefs({ main: 'Super+Alt+F9' }))
    expect(m.gone).toEqual(['Super+Alt+J', 'Super+Alt+K'])
    expect([...m.pressed.keys()]).toEqual(['Super+Alt+F9'])
    m.keys.stop()
    expect(m.pressed.size).toBe(0)
    // After the quit nothing is registered again.
    m.keys.apply(prefs({ main: 'Super+Alt+F9' }))
    expect(m.keys.retry()).toEqual(NO_BAR_KEYS)
    expect(m.pressed.size).toBe(0)
  })

  it('zajęty przez inny program – „taken”; zwolniony działa po ponowieniu; mówione raz', () => {
    const refuse = ['Super+Alt+J']
    const m = make(refuse)
    m.keys.apply(prefs({ main: 'Super+Alt+J' }))
    expect(m.keys.now.main).toEqual({ key: 'Super+Alt+J', state: 'taken' })
    m.keys.retry()
    m.keys.retry()
    expect([m.said.length, m.logs.length]).toEqual([1, 1])
    refuse.length = 0
    expect(m.keys.retry().main.state).toBe('on')
    expect(m.said).toHaveLength(2)
  })

  it('te same klawisze co „Do Skrzynki” albo co inny skrót paska: „own” z nazwą, nigdy „zajęty przez inny program”; po zwolnieniu działa', () => {
    const m = make()
    // „Do Skrzynki” takes its keys between the two halves, as the main process does it.
    const quick = (p: MachinePrefs) => () => {
      m.pressed.delete('quick')
      if (p.quickOn) expect(m.pressed.has(p.quickKey)).toBe(false)
    }
    const off = prefs({ main: 'Super+Alt+N' }, { quickOn: false })
    m.keys.apply(off, quick(off))
    expect(m.keys.now.main.state).toBe('on')
    const on = prefs({ main: 'Super+Alt+N', next: 'Super+Alt+M', extend: 'Super+Alt+M' })
    m.keys.apply(on, quick(on))
    expect(m.keys.now).toEqual({ main: { key: 'Super+Alt+N', state: 'own', by: 'quick' }, next: { key: 'Super+Alt+M', state: 'on' }, extend: { key: 'Super+Alt+M', state: 'own', by: 'next' } })
    m.keys.apply(off, quick(off))
    expect(m.keys.now.main).toEqual({ key: 'Super+Alt+N', state: 'on' })
  })

  it('przytrzymany skrót to jedno wciśnięcie – także przy najdłuższym opóźnieniu powtarzania; następne wciśnięcie działa', () => {
    const m = make()
    m.keys.apply(prefs({ main: 'Super+Alt+J' }))
    const press = m.pressed.get('Super+Alt+J')!
    press()
    // Windows' longest delay, then its slowest repeats.
    m.clock.mono += 1_000
    for (let i = 0; i < 6; i++) {
      press()
      m.clock.mono += 500
    }
    expect(m.clicks).toHaveLength(1)
    m.clock.mono += HELD_NEXT_MS
    press()
    expect(m.clicks).toHaveLength(2)
    m.clock.mono += HELD_FIRST_MS
    press()
    expect(m.clicks).toHaveLength(3)
  })

  it('które zmiany ustawień dotyczą tych skrótów', () => {
    for (const patch of [{ barKeys: {} }, { quickKey: 'Super+Alt+N' }, { quickOn: true }]) expect(touchesBarKeys(patch)).toBe(true)
    for (const patch of [{ zoom: 1 }, null, 'barKeys']) expect(touchesBarKeys(patch)).toBe(false)
  })
})

const NONE_OF = { ...ALL_BUTTONS, next: false, nextName: null, pause: false, park: false, extend: false, workEnd: false, finished: false, cutOff: false, start: null }
const view = (o: Partial<WidgetView> = {}, buttons: Partial<WidgetView['buttons']> = {}): WidgetView => ({ ...noFolderView(), day: '2026-11-04', lines: [], ...o, buttons: { ...NONE_OF, ...buttons } })
const running = { name: 'Pisanie', className: 'praca', endsAt: null }
const inFront = { next: true, nextName: 'Obiad', pause: true, park: true, extend: true, workEnd: true, finished: true }
const asks = (id: string, ...actions: string[]): BarLine => ({ id, text: 'Pisanie?', actions: actions.map((a) => ({ id: a, label: a })), dot: true })
const request = { people: [], running: { id: 'r1', day: '2026-11-04', mode: 'now' as const, person: 'bez osoby', from: 0, estimateMin: null }, interrupted: null }

describe('który przycisk klika skrót', () => {
  it('blok trwa: „Skończyłem”, „Dalej”, „Przedłuż +15”', () => {
    const v = view({ block: running }, inFront)
    expect(BAR_KEYS.map((k) => barKeyClick(k, v))).toEqual([{ action: 'finished' }, { action: 'next' }, { action: 'extend', arg: '15' }])
  })

  it('nic nie trwa: główna zaczyna albo wznawia to, co mówi przycisk; „Dalej” i „Przedłuż +15” – nic', () => {
    const v = view({}, { start: 'Start: Obiad', workEnd: true })
    expect(BAR_KEYS.map((k) => barKeyClick(k, v))).toEqual([{ action: 'start' }, null, null])
    // Nothing on view to click („Kończę pracę na dziś” waits in „⋯” by day, an answer of a line is never a shortcut's).
    expect(BAR_KEYS.map((k) => barKeyClick(k, view({ lines: [asks('remind:2026-11-04:checkin', 'usual', 'questions'), asks('wait:s1', 'start', 'cancel')] }, { workEnd: true })))).toEqual([null, null, null])
  })

  it('prośba – „Koniec”; po pracy – „Rytuał”; w nocy – „Dalej”, a bez bloku „Koniec pracy” z rzędu', () => {
    expect(barKeyClick('main', view({ requests: request }, { start: null }))).toEqual({ action: 'requestEnd' })
    expect(barKeyClick('main', view({ ritual: true }))).toEqual({ action: 'openMain', arg: 'ritual' })
    expect(barKeyClick('main', view({ block: running, night: true }, { next: true, extend: true, workEnd: true }))).toEqual({ action: 'next' })
    expect(barKeyClick('main', view({ night: true }, { workEnd: true }))).toEqual({ action: 'endWork' })
  })

  it('„Dalej?” stoi: „Dalej” i „Przedłuż +15” to jego odpowiedzi – jak na pasku, gdzie rząd ich wtedy nie ma (C5)', () => {
    const q = asks('next:2026-11-04:b1', 'next', 'extend')
    const v = view({ block: running, question: q }, inFront)
    expect(barKeyClick('next', v)).toEqual({ action: 'line', arg: `${q.id}|next` })
    expect(barKeyClick('extend', v)).toEqual({ action: 'line', arg: `${q.id}|extend` })
    const night = view({ block: running, night: true, question: asks(q.id, 'extend', 'finish') }, { next: true, extend: true })
    expect(barKeyClick('main', night)).toEqual({ action: 'line', arg: `${q.id}|finish` })
    expect(barKeyClick('next', night)).toEqual({ action: 'next' })
  })

  it('koszt czeka: potwierdza główna albo ten sam skrót, który go zostawił; inny klika swój przycisk', () => {
    const v = view({ block: running, pending: { button: 'extend', text: 'Przedłuż +15: −3 pkt', left: 9_000 } }, inFront)
    expect(barKeyClick('main', v)).toEqual({ action: 'confirm' })
    expect(barKeyClick('extend', v, 'extend')).toEqual({ action: 'confirm' })
    expect(barKeyClick('extend', v)).toEqual({ action: 'extend', arg: '15' })
    expect(barKeyClick('next', v, 'extend')).toEqual({ action: 'next' })
  })

  it('„Odcinam się” i brak dnia – nic', () => {
    for (const k of BAR_KEYS) {
      expect(barKeyClick(k, view({ hidden: true }, inFront))).toBeNull()
      expect(barKeyClick(k, noFolderView())).toBeNull()
    }
  })

  it('główna akcja jest tą samą co jedyny przycisk zwiniętego paska telefonu – poza tym, co telefon ma w linii, a pasek nie w rzędzie', () => {
    const questions = [null, asks('next:2026-11-04:b1', 'next', 'extend'), asks('next2:2026-11-04:b1', 'extend', 'finish'), { ...asks('next:2026-11-04:b1', 'endedAt', 'next'), at: 123 }]
    const buttons: Array<Partial<WidgetView['buttons']>> = [{}, inFront, { ...inFront, finished: false, pause: false, park: false }, { start: 'Start: Obiad' }, { start: 'Wznów: Pisanie', workEnd: true }]
    let compared = 0
    for (const question of questions)
      for (const b of buttons)
        for (const night of [false, true])
          for (const ritual of [false, true])
            for (const running_ of [false, true])
              for (const pending of [null, { button: 'start', text: 'Start: −2 pkt', left: 5_000 }]) {
                const v = view({ question, night, ritual, pending, block: b.next ? running : null, requests: running_ ? request : view().requests }, b)
                const phone = phoneMain(v, v.pending)
                // By day the end of the day's work is in „⋯” of the bar (D960), the phone's line has it (D987).
                if (phone?.kind === 'act' && phone.id === 'workEnd' && !night) continue
                compared++
                const own = phone == null ? null : phone.kind === 'confirm' ? { action: 'confirm' } : { action: phone.action, ...(phone.arg != null ? { arg: phone.arg } : {}) }
                expect(barKeyClick('main', v), JSON.stringify({ q: question?.id, b, night, ritual, running_, pending: !!pending })).toEqual(own)
              }
    expect(compared).toBeGreaterThan(250)
  })
})

describe('dymek ikony, gdy paska nie widać', () => {
  it('najpierw co zrobił skrót i gdzie jest „Cofnij”, dalej jak zawsze; na widocznym pasku mówi linia, dymek bez zmian', () => {
    const v = { tooltip: 'Obiad · do 13:30 (30 min)', keySaid: keySaidText('Skończono: Pisanie, zaczęto: Obiad', 'undo') }
    expect(iconTip(v, false)).toBe('Skończono: Pisanie, zaczęto: Obiad · „Cofnij” w panelu tej ikony\nObiad · do 13:30 (30 min)')
    expect(iconTip(v, true)).toBe(v.tooltip)
    expect(iconTip({ tooltip: 'bez bloku' }, false)).toBe('bez bloku')
  })

  it('długa nazwa nie zabiera miejsca słowom o „Cofnij” (Windows ucina dymek na 127 znakach, z nazwą aplikacji)', () => {
    for (const kind of ['undo', 'cost'] as const) expect(`Regulated Day\n${keySaidText('Skończono: '.padEnd(200, 'x'), kind)}`.length).toBeLessThanOrEqual(127)
  })
})
