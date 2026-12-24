// @vitest-environment jsdom
/**
 * The row of the bar's buttons (UX12, D564 P17–P20, C4–C7, B7): a block of work has „Dalej: <nazwa>”, Pauza, „Przedłuż +15”,
 * „+ Do Skrzynki” and „⋯” – the signals (D1070), Odcinam się, „Prośba ▸”, „Ocena puli ▸” and „Kończę pracę na dziś” (D960) wait in „⋯” (in the night's quiet, without „⋯”,
 * „Koniec pracy” and „Prośba ▸” stand in the row); under „Dalej?” the row never repeats its answers; a cost waiting for its second click has „Anuluj”; the
 * handle ⠿ is always seen (D982); the desktop bar's „×” draws its hint (Shift+×) in the bar; a running request says
 * „Prośba: <osoba>”; the main process's line „<akcja> · Cofnij” answers with `line`.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RdApi } from '@shared/api'
import { Bar, type BarMode } from '@renderer/widget/Bar'
import { ALL_BUTTONS, noFolderView, type BarLine, type WidgetView } from '@shared/widget'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

/** A block of work in front (Dalej begins „Nauka”), the energy on (signals), no line. */
const work = (over: Partial<WidgetView> = {}): WidgetView => ({
  ...noFolderView(),
  day: '2026-11-21',
  block: { name: 'Pisanie', className: 'praca', endsAt: Date.UTC(2026, 10, 21, 11, 0) },
  buttons: { ...ALL_BUTTONS, nextName: 'Nauka' },
  signals: true,
  requests: { people: [{ id: 'mama', name: 'Mama' }], running: null, interrupted: null },
  lines: [],
  ...over
})

let root: Root | null = null
let host: HTMLElement | null = null
let widgetAction: ReturnType<typeof vi.fn<RdApi['widgetAction']>>
const hadObserver = 'ResizeObserver' in globalThis

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-21T10:30:00Z'))
  widgetAction = vi.fn<RdApi['widgetAction']>(() => Promise.resolve())
  const api: Partial<RdApi> = { widgetAction, seen: vi.fn(), showMain: vi.fn(), barAction: vi.fn(() => Promise.resolve()), barClose: vi.fn(), barLayout: vi.fn(), panelTouch: () => undefined, barDrag: () => undefined, onBarDragOver: () => () => undefined, quickToday: () => Promise.resolve({ today: '2026-11-21', nowMin: null }) }
  ;(window as unknown as { rd: Partial<RdApi> }).rd = api
  if (!hadObserver)
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
      observe() {}
      disconnect() {}
    }
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  vi.useRealTimers()
  delete (window as unknown as { rd?: unknown }).rd
  if (!hadObserver) delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver
})

async function bar(view: WidgetView, mode: BarMode = 'panel'): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  await act(async () => root!.render(createElement(Bar, { view, mode })))
}
const q = (id: string) => host!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, detail: 1 })))
const rowIds = () => [...q('bar-buttons')!.querySelectorAll('button')].map((b) => b.getAttribute('data-testid'))
const acts = () => widgetAction.mock.calls.map(([a, arg]) => (arg == null ? a : `${a}|${arg}`))

describe('wiersz bloku pracy (D564 P17, C4)', () => {
  it('Dalej: <nazwa>, Pauza, Przedłuż, „+ Do Skrzynki”, „⋯” – rzadsze akcje w „⋯” (D960: „Koniec pracy” też tam)', async () => {
    for (const mode of ['main', 'panel', 'desktop'] as const) {
      await bar(work(), mode)
      expect(rowIds(), mode).toEqual(['bar-next', 'bar-pause', 'bar-park', 'bar-extend', 'bar-quick', 'bar-group-more'])
      expect(q('bar-next')!.textContent).toBe('Dalej: Nauka')
      act(() => root?.unmount())
      host?.remove()
    }
    await bar(work())
    click(q('bar-group-more')!)
    expect([...q('bar-more-actions')!.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['okulary', 'zatyczki', 'więcej bujania', 'drażnią pytania', 'Odcinam się', 'Prośba ▸', 'Ocena puli ▸'])
    // „Prośba ▸” unfolds in place of „⋯”, which stays pressed – its click folds it.
    click(q('bar-group-request')!)
    expect(q('bar-request-group')).not.toBeNull()
    expect(q('bar-unfold-more')).toBeNull()
    expect(q('bar-group-more')!.getAttribute('aria-pressed')).toBe('true')
    click(q('bar-group-more')!)
    expect(q('bar-request-group')).toBeNull()
    click(q('bar-group-more')!)
    click(q('bar-cut-off')!)
    expect(acts()).toEqual(['cutOff'])
  })

  it('„Dalej” bez następnego bloku to samo „Dalej”; nazwa skraca się, przycisk zajmuje resztę wiersza (jeden wiersz przy 100 %)', async () => {
    await bar(work({ buttons: { ...ALL_BUTTONS, nextName: null } }))
    expect(q('bar-next')!.textContent).toBe('Dalej')
    act(() => root?.unmount())
    host?.remove()
    await bar(work({ buttons: { ...ALL_BUTTONS, nextName: 'Bardzo długa nazwa bloku, który zacznie się po tym' } }), 'desktop')
    const next = q('bar-next')!
    expect(next.className).toContain('min-w-[4.5rem]')
    expect(next.className).not.toContain('shrink-0')
    expect(next.querySelector('span')!.className).toContain('truncate')
    expect(q('bar-pause')!.className).toContain('shrink-0')
  })

  it('D666: „Skończyłem: <nazwa>” bloku z przodu – po „Przedłuż” (D960: „Koniec pracy” w „⋯”), nazwa tnie się jak w „Dalej: <nazwa>”; klik wysyła „finished”', async () => {
    await bar(work({ block: { name: 'Bardzo długa nazwa bloku, który biegnie teraz z przodu', className: 'praca', endsAt: Date.UTC(2026, 10, 21, 11, 0) }, buttons: { ...ALL_BUTTONS, nextName: 'Nauka', finished: true } }))
    expect(rowIds()).toEqual(['bar-next', 'bar-pause', 'bar-park', 'bar-extend', 'bar-finished', 'bar-quick', 'bar-group-more'])
    const finished = q('bar-finished')!
    expect(finished.textContent).toBe('Skończyłem: Bardzo długa nazwa bloku, który biegnie teraz z przodu')
    expect(finished.querySelector('span')!.className).toContain('truncate')
    // D673: two names in the row – each as long as its label (the row may go to a second line), cut only to the line's width.
    for (const id of ['bar-next', 'bar-finished']) {
      expect(q(id)!.className, id).toContain('flex-[0_1_auto]')
      expect(q(id)!.className, id).toContain('max-w-full')
      expect(q(id)!.className, id).toContain('min-w-[4.5rem]')
      expect(q(id)!.className, id).not.toContain('min-w-[3rem]')
    }
    click(finished)
    expect(acts()).toEqual(['finished'])
    act(() => root?.unmount())
    host?.remove()
    // Under „Dalej?” (its „Dalej” not in the row) the name takes the room the row has left, as „Dalej: <nazwa>” alone does.
    await bar(work({ buttons: { ...ALL_BUTTONS, nextName: 'Nauka', finished: true }, question: { id: 'next:2026-11-21:a:0', text: 'Dalej?', dot: true, actions: [{ id: 'next', label: 'Dalej: Nauka' }, { id: 'extend', label: 'Przedłuż +15' }] } }))
    expect(rowIds()).toEqual(['bar-pause', 'bar-park', 'bar-finished', 'bar-quick', 'bar-group-more'])
    expect(q('bar-finished')!.className).toContain('flex-[1_1_0%]')
    expect(q('bar-finished')!.className).toContain('min-w-[4.5rem]')
  })

  it('D1040: „Zaparkuj” obok „Pauzy” – klik wysyła „park” bez id (main parkuje blok pokazany z przodu); bez `buttons.park` go nie ma', async () => {
    for (const mode of ['main', 'panel', 'desktop'] as const) {
      await bar(work(), mode)
      const park = q('bar-park')!
      expect(park.textContent, mode).toBe('Zaparkuj')
      click(park)
      expect(acts().at(-1), mode).toBe('park')
      act(() => root?.unmount())
      host?.remove()
    }
    await bar(work({ buttons: { ...ALL_BUTTONS, park: false } }))
    expect(q('bar-park')).toBeNull()
  })

  it('D680: blok w tle w „⋯” – „Skończyłem: <nazwa>” (dawniej „Zakończ teraz”), klik wysyła „bgEnd” z jego id', async () => {
    await bar(work({ background: [{ id: 'tlo', name: 'Pranie', endsAt: Date.UTC(2026, 10, 21, 11, 0) }] }))
    click(q('bar-group-more')!)
    const finish = q('bar-bg-finish-tlo')!
    expect(finish.textContent).toBe('Skończyłem: Pranie')
    expect(q('bar-bg-tlo')!.textContent).not.toContain('Zakończ teraz')
    // As long as its label (T3199): a new line rather than a cut beside „W tle: …”; a name longer than the bar (a request's whole note, D671) is cut
    // to the line – never past the bar (T3196).
    expect(finish.className).toContain('flex-[0_1_auto]')
    expect(finish.className).toContain('max-w-full')
    expect(finish.className).toContain('min-w-[4.5rem]')
    expect(finish.className).not.toContain('shrink-0')
    expect(finish.querySelector('span')!.className).toContain('truncate')
    click(finish)
    expect(acts()).toEqual(['bgEnd|tlo'])
  })

  it('w ciszy nocnej (bez „⋯”) „Prośba ▸” stoi w wierszu (D346)', async () => {
    await bar(work({ night: true, buttons: { ...ALL_BUTTONS, pause: false, park: false, cutOff: false, nextName: null } }))
    expect(rowIds()).toEqual(['bar-next', 'bar-extend', 'bar-end-work', 'bar-group-request', 'bar-quick'])
  })

  it('uchwyt ⠿ stale widoczny – kolor przygaszonego tekstu, bez przezroczystości (P17, D982)', async () => {
    await bar(work(), 'desktop')
    const grip = q('bar-drag')!
    expect(grip.className).toContain('text-muted')
    expect(grip.className).not.toContain('opacity-')
  })
})

describe('„Dalej?” bez dubli w wierszu (C5)', () => {
  const question = (withWorkEnd: boolean): BarLine => ({
    id: 'next:2026-11-21:a:0',
    text: 'Dalej?',
    dot: true,
    actions: [{ id: 'next', label: 'Dalej: Nauka' }, { id: 'extend', label: 'Przedłuż +15' }, ...(withWorkEnd ? [{ id: 'workEnd', label: 'Koniec pracy' }] : [])]
  })

  it('odpowiedzi pytania nie stoją drugi raz w wierszu; „Kończę pracę na dziś” w „⋯” zostaje, gdy pytanie nie ma „Koniec pracy” (D960)', async () => {
    await bar(work({ question: question(true) }))
    expect(rowIds()).toEqual(['bar-pause', 'bar-park', 'bar-quick', 'bar-group-more'])
    expect(q('bar-q-next')!.textContent).toBe('Dalej: Nauka')
    click(q('bar-group-more')!)
    expect(q('bar-end-work')).toBeNull()
    act(() => root?.unmount())
    host?.remove()
    await bar(work({ question: question(false) }))
    expect(rowIds()).toEqual(['bar-pause', 'bar-park', 'bar-quick', 'bar-group-more'])
    click(q('bar-group-more')!)
    expect(q('bar-end-work')!.textContent).toBe('Kończę pracę na dziś')
  })

  it('długa nazwa w „Dalej: <nazwa>” pytania się tnie – „Przedłuż” i „Koniec pracy” zostają w pasku (pytanie może się zwęzić)', async () => {
    const long: BarLine = { ...question(true), actions: [{ id: 'next', label: 'Dalej: Przegląd tygodnia i planowanie kolejnych dni' }, { id: 'extend', label: 'Przedłuż +15' }, { id: 'workEnd', label: 'Koniec pracy' }] }
    await bar(work({ question: long }), 'desktop')
    const box = q('bar-question')!
    expect(box.className).toContain('min-w-0')
    expect(box.className).not.toContain('shrink-0')
    const next = q('bar-q-next')!
    expect(next.className).toContain('min-w-[4.5rem]')
    expect(next.querySelector('span')!.className).toContain('truncate')
    expect(q('bar-q-workEnd')!.className).toContain('shrink-0')
  })

  it('D1100: „Przedłuż +15” działa od razu – w wierszu i w „Dalej?”; nic się nie rozwija, wysyła „extend” z 15 min', async () => {
    for (const mode of ['main', 'panel', 'desktop'] as const) {
      await bar(work(), mode)
      const extend = q('bar-extend')!
      expect(extend.textContent, mode).toBe('Przedłuż +15')
      // The desktop bar acts on the button's release.
      act(() => void extend.dispatchEvent(new MouseEvent(mode === 'desktop' ? 'pointerup' : 'click', { bubbles: true, cancelable: true, button: 0, detail: 1 })))
      expect(acts(), mode).toEqual(['extend|15'])
      expect(host!.querySelector('[data-testid^="bar-unfold"]'), mode).toBeNull()
      act(() => root?.unmount())
      host?.remove()
      widgetAction.mockClear()
    }
    await bar(work({ question: question(false) }))
    expect(q('bar-q-extend')!.textContent).toBe('Przedłuż +15')
    click(q('bar-q-extend')!)
    expect(acts()).toEqual(['extend|15'])
    expect(host!.querySelector('[data-testid^="bar-unfold"]')).toBeNull()
  })

  it('D1100, D1098, D1095: przyciski linii po kliknięciu wysyłają odpowiedź tej linii („+15”, „+30”, „Mniej pytań”, „Wraca na listę”, „Cofnij”)', async () => {
    const lines: BarLine[] = [
      { id: 'clickUndo:extend:3', text: 'Przedłużono do 11:30', dot: false, actions: [{ id: 'add15', label: '+15' }, { id: 'add30', label: '+30' }, { id: 'undo', label: 'Cofnij' }] },
      { id: 'clickUndo:signal:4', text: 'Sygnał: okulary', dot: false, actions: [{ id: 'undo', label: 'Cofnij' }, { id: 'fewer', label: 'Mniej pytań' }] }
    ]
    await bar(work({ lines }))
    expect([...q('bar-line-clickUndo:extend:3')!.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['+15', '+30', 'Cofnij'])
    click(q('bar-act-clickUndo-add30')!)
    click(q('bar-act-clickUndo-fewer')!)
    expect(acts()).toEqual(['line|clickUndo:extend:3|add30', 'line|clickUndo:signal:4|fewer'])
  })

  it('koszt „Przedłuż” z pytania stoi w wierszu w miejscu przycisku, z ±15 i „Anuluj”', async () => {
    await bar(work({ question: question(true), pending: { button: 'extend', text: 'Przedłuż +15 · −15 min puli', left: 9_000, steps: true } }))
    expect(q('bar-extend-confirm')!.textContent).toBe('Przedłuż +15 · −15 min puli · Potwierdź')
    expect(q('bar-pending')).toBeNull()
    click(q('bar-extend-cancel')!)
    expect(acts()).toEqual(['cancelPending'])
  })
})

describe('koszt z „Potwierdź · Anuluj” (C6)', () => {
  it('w miejscu przycisku „Start” i w wierszu pod przyciskami – „Anuluj” wysyła cancelPending', async () => {
    await bar(work({ block: null, buttons: { ...ALL_BUTTONS, next: false, pause: false, park: false, extend: false, start: 'Start: Nauka' }, pending: { button: 'start', text: 'Start: przedłużenie · −31 min puli', left: 9_000 } }))
    expect(q('bar-start-confirm')).not.toBeNull()
    click(q('bar-start-cancel')!)
    act(() => root?.unmount())
    host?.remove()
    await bar(work({ pending: { button: 'line:anchor:x|start', text: 'Zacznij: przedłużenie · −10 min puli', left: 9_000 } }))
    expect([...q('bar-pending')!.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Potwierdź', 'Anuluj'])
    click(q('bar-cancel')!)
    expect(acts()).toEqual(['cancelPending', 'cancelPending'])
  })
})

describe('podpowiedź Shift+× w pasku (C6, D982 – słowami stopki panelu)', () => {
  it('kursor nad „×” rysuje podpowiedź w samym pasku (bez okna i bez zmiany wysokości); zjechanie ją chowa', async () => {
    await bar(work(), 'desktop')
    expect(q('bar-hint')).toBeNull()
    act(() => void q('bar-close')!.dispatchEvent(new MouseEvent('pointerover', { bubbles: true })))
    const hint = q('bar-hint')!
    expect(hint.textContent).toBe('Schowaj pasek pulpitu (z Shift – zakończ aplikację)')
    expect(hint.className).toContain('absolute')
    expect(hint.className).toContain('pointer-events-none')
    act(() => void q('bar-close')!.dispatchEvent(new MouseEvent('pointerout', { bubbles: true, relatedTarget: document.body })))
    expect(q('bar-hint')).toBeNull()
  })

  it('podpowiedź znika po puszczeniu „×”, przerwaniu wskaźnika i utracie fokusu okna (nie zostaje po schowaniu paska)', async () => {
    await bar(work(), 'desktop')
    const over = () => act(() => void q('bar-close')!.dispatchEvent(new MouseEvent('pointerover', { bubbles: true })))
    for (const end of [
      () => q('bar-close')!.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, button: 0 })),
      () => q('bar-close')!.dispatchEvent(new MouseEvent('pointercancel', { bubbles: true })),
      () => window.dispatchEvent(new Event('blur')),
      // The bar hidden (its „×”, a rule): it has no focus to lose – the page's visibility says it.
      () => document.dispatchEvent(new Event('visibilitychange'))
    ]) {
      over()
      expect(q('bar-hint')).not.toBeNull()
      act(() => void end())
      expect(q('bar-hint')).toBeNull()
    }
  })
})

describe('pasek bez dnia (T3198)', () => {
  it('notka kliknięcia (np. „Skończyłem” z okna, gdy dnia nie da się policzyć) stoi także w pasku bez dnia', async () => {
    await bar({ ...noFolderView('failed'), note: { text: 'Dnia nie da się teraz policzyć – nic nie zapisano, spróbuj za chwilę', left: 5_000 } })
    expect(q('bar-note-click')!.textContent).toBe('Dnia nie da się teraz policzyć – nic nie zapisano, spróbuj za chwilę')
  })
})

describe('trwająca prośba i linia „<akcja> · Cofnij” (P20, P18)', () => {
  it('„Prośba: Mama · 0:04 · Koniec” zamiast „Zrobione teraz”; „Pilne” bez zmian', async () => {
    const from = Date.now() - 4 * 60_000
    await bar(work({ block: null, requests: { people: [], running: { id: 'r1', day: '2026-11-21', mode: 'now', person: 'Mama', from, estimateMin: null }, interrupted: null } }))
    expect(q('bar-request')!.textContent).toBe('Prośba: Mama · 0:04Koniec')
    act(() => root?.unmount())
    host?.remove()
    await bar(work({ block: null, requests: { people: [], running: { id: 'r1', day: '2026-11-21', mode: 'urgent', person: 'Mama', from, estimateMin: 30 }, interrupted: null } }))
    expect(q('bar-request')!.textContent).toBe('Pilne · Mama · 0:04 z 30 minKoniec')
  })

  it('„Cofnij” linii po kliknięciu idzie do procesu głównego jako odpowiedź linii', async () => {
    await bar(work({ lines: [{ id: 'clickUndo:next:1', text: 'Skończono: Pisanie, zaczęto: Nauka', actions: [{ id: 'undo', label: 'Cofnij' }], dot: false }] }))
    expect(q('bar-line-clickUndo:next:1')!.textContent).toBe('Skończono: Pisanie, zaczęto: NaukaCofnij')
    click(q('bar-act-clickUndo-undo')!)
    expect(acts()).toEqual(['line|clickUndo:next:1|undo'])
  })
})
