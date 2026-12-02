// @vitest-environment jsdom
/**
 * Okno „Na skali: <nazwa>” (D734, D735, T3561): zakładki G·E·B·C, wiersz celu na górze (wyróżniony), pod nim inne wydarzenia puli (te same `PoolRow`),
 * liczby jak teraz i zmiana klawiaturą jak w konfiguratorze, filtr i szukanie, znak „faktycznie” (trójkącik; za mało danych – ⓘ z dymkiem), jeden zapis
 * „Zapisz N wydarzeń” (`applyOnScale`), „Anuluj” i Esc porzucają, wybór „Tylko ten blok” / źródło dla bloku, formularz oddaje liczby przez `onPick`.
 * Zapis (`onScaleSave`) – atrapa; plan i liczenie (`onScale`) – prawdziwe.
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DataView } from '@shared/api'
import { DEFAULT_SCALE, newDraft, wizardItems, wizardSourcesOf, type WizardItem } from '@shared/engine/costWizard'
import type { OnScaleTarget, OnScaleValues } from '@shared/engine/onScale'
import type { Costs, Pool } from '@shared/model/categories'
import { rdFrom } from '@shared/model/rd'
import { settingsOn } from '@shared/model/settings'

const applied: Array<{ target: OnScaleTarget; values: OnScaleValues; choice: string }> = []
let applyResult: number | null = 2
let felt = new Map<string, { value: number | null; title: string }>()
vi.mock('@renderer/features/costWizard/onScaleSave', () => ({
  applyOnScale: async (target: OnScaleTarget, _items: unknown, values: OnScaleValues, choice: string) => {
    applied.push({ target, values, choice })
    return applyResult
  },
  FELT_MIN_BLOCKS: 5,
  useFeltCosts: () => felt,
  feltMark: (m: Map<string, { value: number | null; title: string }>, key: string, pool: Pool) => (pool === 'head' ? (m.get(key) ?? null) : null)
}))
let storedScale: unknown = null
vi.mock('@renderer/features/costWizard/costWizardSave', async (orig) => ({
  ...(await orig<typeof import('@renderer/features/costWizard/costWizardSave')>()),
  useWizardStored: () => ({ draft: null, scale: storedScale, hint: null })
}))

const { OnScaleDialog } = await import('@renderer/features/costWizard/OnScaleDialog')
const { useData } = await import('@renderer/store/data')
const { handleEscape } = await import('@renderer/lib/escape')
const { PoolStep } = await import('@renderer/features/costWizard/PoolStep')

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

const TODAY = '2026-12-02'
const rd = rdFrom(undefined)
const ITEMS: WizardItem[] = wizardItems(wizardSourcesOf(settingsOn(rd.settings, '2026-12-03'), rd, []))
const first = ITEMS.find((i) => i.kind === 'category')!
const second = ITEMS.filter((i) => i.kind === 'category')[1]!
const c = (head: number, emotions = 0, senses = 0, body = 0): Costs => ({ head, emotions, senses, body })

let root: Root | null = null
let host: HTMLElement | null = null
let closed = 0
let picked: Costs[] = []
const q = (testid: string) => document.querySelector<HTMLElement>(`[data-testid="${testid}"]`)
const all = (testid: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${testid}"]`)]
const axis = (key: string) => document.querySelector<HTMLElement>(`[data-axis="${CSS.escape(key)}"]`)!
const flush = async () => {
  for (let i = 0; i < 4; i++) await act(async () => undefined)
}
const key = async (el: Element, k: string) => {
  await act(async () => void el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })))
}
const click = async (el: Element | null) => {
  expect(el).not.toBeNull()
  await act(async () => void el!.dispatchEvent(new MouseEvent('click', { bubbles: true })))
  await flush()
}
const now = (k: string) => Number(axis(k).getAttribute('aria-valuenow'))

const open = async (target: OnScaleTarget, onPick?: (c: Costs) => void) => {
  await act(async () => root!.render(createElement(OnScaleDialog, { open: { target, onPick }, onClose: () => void closed++ })))
  await flush()
}

beforeEach(() => {
  applied.length = 0
  applyResult = 2
  felt = new Map()
  storedScale = null
  closed = 0
  picked = []
  Element.prototype.scrollIntoView = () => undefined
  useData.setState({ view: { status: 'open', today: TODAY, folder: 'C:\\Dane' } as DataView, rd, routines: [] })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
  useData.setState({ view: null, rd: rdFrom(undefined) })
})

describe('okno „Na skali”', () => {
  it('tytuł z nazwą, cztery zakładki, cel na górze wyróżniony, pod nim inne wydarzenia bez celu; liczby jak teraz', async () => {
    await open({ kind: 'item', key: first.key })
    expect(q('on-scale-title')!.textContent).toBe(`Na skali: ${first.name}`)
    expect(all('on-scale-tab-head').length + all('on-scale-tab-emotions').length + all('on-scale-tab-senses').length + all('on-scale-tab-body').length).toBe(4)
    const top = q('on-scale-target')!
    expect(top.querySelector(`[data-axis="${CSS.escape(first.key)}"]`)).not.toBeNull()
    expect(top.querySelector('[data-target="true"]')).not.toBeNull()
    const list = q('on-scale-list')!
    expect(list.querySelector(`[data-axis="${CSS.escape(first.key)}"]`)).toBeNull()
    expect(list.querySelector(`[data-axis="${CSS.escape(second.key)}"]`)).not.toBeNull()
    expect(now(first.key)).toBe(first.current.head)
    expect(now(second.key)).toBe(second.current.head)
    // „Zapisz” czeka na zmianę.
    expect((q('on-scale-save') as HTMLButtonElement).disabled).toBe(true)
  })

  it('skala zapamiętana konfiguratora: słowa na osi i w wierszu idą za nią', async () => {
    storedScale = [1, 2, 3, 4, 5, 6]
    await open({ kind: 'item', key: first.key })
    // Pasek słów nad osią: liczby słów zapamiętanej skali.
    expect(q('cost-axis-header')!.textContent).toContain('6')
    expect(q('cost-axis-header')!.textContent).not.toContain('40')
  })

  it('klawisze jak w konfiguratorze: → zmienia o 1 (cel, potem inne), przycisk liczy wydarzenia, zakładka – zmiany puli; Delete cofa wiersz', async () => {
    await open({ kind: 'item', key: first.key })
    const was = first.current.head
    await key(axis(first.key), 'ArrowRight')
    expect(now(first.key)).toBe(was + 1)
    expect(q('on-scale-save')!.textContent).toBe('Zapisz 1 wydarzenie')
    expect(q('on-scale-tab-head')!.textContent).toContain('· 1')
    await key(axis(second.key), 'ArrowRight')
    expect(q('on-scale-save')!.textContent).toBe('Zapisz 2 wydarzenia')
    await key(axis(second.key), 'Delete')
    expect(now(second.key)).toBe(second.current.head)
    expect(q('on-scale-save')!.textContent).toBe('Zapisz 1 wydarzenie')
    // Inna pula ma własne liczby i własny licznik.
    await click(q('on-scale-tab-emotions'))
    expect(q('on-scale-tab-emotions')!.textContent).not.toContain('·')
    expect(now(first.key)).toBe(first.current.emotions)
  })

  it('„Zapisz N wydarzeń”: jeden zapis z liczbami celu (`self`) i innych, potem okno się zamyka', async () => {
    await open({ kind: 'item', key: first.key })
    await key(axis(first.key), 'ArrowRight')
    await key(axis(second.key), 'ArrowLeft')
    await click(q('on-scale-save'))
    expect(applied).toHaveLength(1)
    expect(applied[0]!.values).toEqual({ self: { head: first.current.head + 1 }, others: { [second.key]: { head: second.current.head - 1 } } })
    expect(closed).toBe(1)
  })

  it('zapis, który nic nie wysłał (null – dymek powiedział dlaczego): okno zostaje z liczbami', async () => {
    applyResult = null
    await open({ kind: 'item', key: first.key })
    await key(axis(first.key), 'ArrowRight')
    await click(q('on-scale-save'))
    expect(applied).toHaveLength(1)
    expect(closed).toBe(0)
    expect(now(first.key)).toBe(first.current.head + 1)
  })

  it('„Anuluj” i Esc porzucają zmiany: nic się nie zapisuje', async () => {
    await open({ kind: 'item', key: first.key })
    await key(axis(first.key), 'ArrowRight')
    await click(q('on-scale-cancel'))
    expect(closed).toBe(1)
    await key(axis(first.key), 'ArrowRight')
    await act(async () => void handleEscape())
    expect(closed).toBe(2)
    expect(applied).toHaveLength(0)
  })

  it('szukanie i filtr listy: nic nie pasuje – komunikat; cel zostaje na górze', async () => {
    await open({ kind: 'item', key: first.key })
    const search = q('on-scale-search') as HTMLInputElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, 'zzzzqqq')
      search.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(q('on-scale-empty')).not.toBeNull()
    expect(q('on-scale-list')!.querySelectorAll('[data-testid="cost-row"]')).toHaveLength(0)
    expect(q('on-scale-target')!.querySelector('[data-testid="cost-row"]')).not.toBeNull()
  })

  it('znak „faktycznie” (D734 p. 2): trójkącik z dymkiem przy ≥5 blokach, ⓘ z „za mało danych” przy mniejszej liczbie, nic bez danych', async () => {
    felt = new Map([
      [first.key, { value: 12, title: 'faktycznie ok. 12 (z 7 bloków)' }],
      [second.key, { value: null, title: 'za mało danych (3/5)' }]
    ])
    await open({ kind: 'item', key: first.key })
    const mark = q('on-scale-target')!.querySelector<HTMLElement>('[data-testid="axis-felt"]')!
    expect(mark.title).toBe('faktycznie ok. 12 (z 7 bloków)')
    expect(mark.getAttribute('data-value')).toBe('12')
    const few = q('on-scale-list')!.querySelector<HTMLElement>('[data-testid="felt-few"]')!
    expect(few.title).toBe('za mało danych (3/5)')
    expect(q('on-scale-list')!.querySelectorAll('[data-testid="axis-felt"]')).toHaveLength(0)
    // Inna pula – bez znaku (w atrapie tylko głowa).
    await click(q('on-scale-tab-body'))
    expect(all('axis-felt')).toHaveLength(0)
  })
})

describe('cel – blok (D734)', () => {
  const block = (over: Partial<Extract<OnScaleTarget, { kind: 'block' }>> = {}): OnScaleTarget => ({ kind: 'block', where: 'day', ref: TODAY, version: null, blockId: 'b1', name: 'Mój blok', sourceKey: second.key, costs: c(20), own: false, typicalMin: 45, ...over })

  it('wiersz celu to blok (jego liczby i nazwa), źródło bloku nie powtarza się na liście; wybór dopiero po zmianie liczb', async () => {
    await open(block())
    expect(q('on-scale-title')!.textContent).toBe('Na skali: Mój blok')
    expect(now('b:day:2026-12-02::b1')).toBe(20)
    expect(q('on-scale-list')!.querySelector(`[data-axis="${CSS.escape(second.key)}"]`)).toBeNull()
    expect(q('on-scale-choice')).toBeNull()
    await key(axis('b:day:2026-12-02::b1'), 'ArrowRight')
    expect(q('on-scale-choice')).not.toBeNull()
    expect(q('on-scale-choice-source')!.parentElement!.textContent).toBe(`Podkategoria ${second.name} – wszystkie bloki bez własnego kosztu`)
    expect(q('on-scale-choice-block')!.parentElement!.textContent).toBe('Tylko ten blok')
  })

  it('blok bez własnego kosztu: domyślnie źródło; „Tylko ten blok” – zapis z wyborem „block”', async () => {
    await open(block())
    await key(axis('b:day:2026-12-02::b1'), 'ArrowRight')
    expect((q('on-scale-choice-source') as HTMLInputElement).checked).toBe(true)
    await click(q('on-scale-choice-block'))
    await click(q('on-scale-save'))
    expect(applied[0]!.choice).toBe('block')
    expect(applied[0]!.values.self).toEqual({ head: 21 })
  })

  it('blok z własnym kosztem: domyślnie „Tylko ten blok”; źródło – po wyborze', async () => {
    await open(block({ own: true }))
    await key(axis('b:day:2026-12-02::b1'), 'ArrowRight')
    expect((q('on-scale-choice-block') as HTMLInputElement).checked).toBe(true)
    await click(q('on-scale-choice-source'))
    await click(q('on-scale-save'))
    expect(applied[0]!.choice).toBe('source')
  })

  it('źródło spoza listy (archiwum): bez wyboru, zapis tylko bloku', async () => {
    await open(block({ own: true, sourceKey: 'c:gone-forever' }))
    await key(axis('b:day:2026-12-02::b1'), 'ArrowRight')
    expect(q('on-scale-choice')).toBeNull()
    await click(q('on-scale-save'))
    expect(applied[0]!.choice).toBe('block')
  })
})

describe('cel – formularz', () => {
  it('„Zapisz” oddaje liczby celu formularzowi (`onPick`) i zapisuje tylko inne; liczby niezmienione – nic nie wraca', async () => {
    const target: OnScaleTarget = { kind: 'form', name: 'Nowa podkategoria', costs: c(10, 2), sourceKey: null, typicalMin: 60 }
    await open(target, (x) => picked.push(x))
    expect(q('on-scale-title')!.textContent).toBe('Na skali: Nowa podkategoria')
    expect(q('on-scale-list')!.querySelector(`[data-axis="${CSS.escape(first.key)}"]`)).not.toBeNull()
    await key(axis('f:'), 'ArrowRight')
    await key(axis(second.key), 'ArrowRight')
    await click(q('on-scale-save'))
    expect(applied[0]!.target).toEqual(target)
    expect(applied[0]!.values.others).toEqual({ [second.key]: { head: second.current.head + 1 } })
    expect(picked).toEqual([c(11, 2)])
    expect(closed).toBe(1)
  })

  it('formularz istniejącej pozycji nie powtarza jej na liście', async () => {
    await open({ kind: 'form', name: first.name, costs: first.current, sourceKey: first.key, typicalMin: 60 }, (x) => picked.push(x))
    expect(q('on-scale-list')!.querySelector(`[data-axis="${CSS.escape(first.key)}"]`)).toBeNull()
  })

  it('formularz bez zmiany liczb celu: `onPick` nie woła', async () => {
    await open({ kind: 'form', name: 'Nowa', costs: c(10), sourceKey: null, typicalMin: 60 }, (x) => picked.push(x))
    await key(axis(second.key), 'ArrowRight')
    await click(q('on-scale-save'))
    expect(applied).toHaveLength(1)
    expect(picked).toEqual([])
  })
})

describe('znak „faktycznie” w konfiguratorze (D734 p. 2)', () => {
  it('ten sam znak na osi wiersza kroku puli: trójkącik przy ≥5 blokach, ⓘ z dymkiem przy mniejszej liczbie', async () => {
    felt = new Map([
      [first.key, { value: -4, title: 'faktycznie ok. −4 (z 6 bloków)' }],
      [second.key, { value: null, title: 'za mało danych (2/5)' }]
    ])
    await act(async () => root!.render(createElement(PoolStep, { pool: 'head', draft: { ...newDraft(DEFAULT_SCALE, null, '2026-12-02T08:00:00.000Z'), step: 1 }, items: ITEMS })))
    await flush()
    const row = (k: string) => axis(k).closest('[data-testid="cost-row"]')!
    expect(row(first.key).querySelector<HTMLElement>('[data-testid="axis-felt"]')!.title).toBe('faktycznie ok. −4 (z 6 bloków)')
    expect(row(second.key).querySelector<HTMLElement>('[data-testid="felt-few"]')!.title).toBe('za mało danych (2/5)')
    expect(row(second.key).querySelector('[data-testid="axis-felt"]')).toBeNull()
  })
})

describe('tło okna (T3599)', () => {
  const backdrop = () => document.querySelector<HTMLElement>('[data-dialog-backdrop]')!
  const press = async () => act(async () => void backdrop().dispatchEvent(new MouseEvent('mousedown', { bubbles: true })))

  it('bez zmian tło zamyka okno jak w innych oknach', async () => {
    await open({ kind: 'item', key: first.key })
    await press()
    expect(closed).toBe(1)
  })

  it('z niezapisanymi zmianami tło okna nie zamyka; „Anuluj” i Esc – tak, i porzucają', async () => {
    await open({ kind: 'item', key: first.key })
    await key(axis(first.key), 'ArrowRight')
    await press()
    expect(closed).toBe(0)
    expect(now(first.key)).toBe(first.current.head + 1)
    await act(async () => void handleEscape())
    expect(closed).toBe(1)
    await click(q('on-scale-cancel'))
    expect(closed).toBe(2)
    expect(applied).toHaveLength(0)
  })

  it('zmiana cofnięta Delete nadal liczy się jako ruszona (liczba zostaje w stanie okna) – po zdjęciu wszystkich tło znów zamyka', async () => {
    await open({ kind: 'item', key: first.key })
    await key(axis(first.key), 'ArrowRight')
    await key(axis(first.key), 'Delete')
    await press()
    expect(closed).toBe(1)
  })
})

describe('wybór bloku po cofnięciu liczb (T3600) i pozycje idące za źródłem (T3601)', () => {
  const BLK = 'b:day:2026-12-02::b2'
  const block = (over: Partial<Extract<OnScaleTarget, { kind: 'block' }>> = {}): OnScaleTarget => ({ kind: 'block', where: 'day', ref: TODAY, version: null, blockId: 'b2', name: 'Blok', sourceKey: second.key, costs: c(20), own: true, typicalMin: 45, ...over })

  it('wybór „źródło” zapamiętany, liczby bloku cofnięte (wybór zniknął), ruszone inne wydarzenie: zapis idzie z domyślnego „Tylko ten blok”', async () => {
    await open(block())
    await key(axis(BLK), 'ArrowRight')
    await click(q('on-scale-choice-source'))
    await key(axis(BLK), 'Delete')
    expect(q('on-scale-choice')).toBeNull()
    await key(axis(first.key), 'ArrowRight')
    await click(q('on-scale-save'))
    expect(applied[0]!.choice).toBe('block')
  })

  it('zapis do źródła: wydarzenie bez własnego kosztu, które idzie za źródłem, pokazuje nowe liczby; „Tylko ten blok” – wraca do swoich', async () => {
    const follower = ITEMS.find((i) => i.origin === 'unset' && i.baseKey != null)!
    await open(block({ own: false, sourceKey: follower.baseKey! }))
    await key(axis(BLK), 'ArrowRight')
    expect((q('on-scale-choice-source') as HTMLInputElement).checked).toBe(true)
    expect(now(follower.key)).toBe(21)
    await click(q('on-scale-choice-block'))
    expect(now(follower.key)).toBe(follower.current.head)
  })
})

describe('formularz nowego wariantu (T3575)', () => {
  it('lista nie pokazuje wariantów jego podkategorii (jej lista wariantów jest zapisywana w całości), pokazuje warianty innych', async () => {
    const variant = ITEMS.find((i) => i.kind === 'variant')!
    const other = ITEMS.find((i) => i.kind === 'variant' && i.parentKey !== variant.parentKey)!
    await open({ kind: 'form', name: 'Nowy wariant', costs: c(5), sourceKey: null, typicalMin: 60, variantsOf: variant.parentKey! })
    const list = q('on-scale-list')!
    expect(list.querySelector(`[data-axis="${CSS.escape(variant.key)}"]`)).toBeNull()
    expect(list.querySelector(`[data-axis="${CSS.escape(other.key)}"]`)).not.toBeNull()
    expect(list.querySelector(`[data-axis="${CSS.escape(variant.parentKey!)}"]`)).not.toBeNull()
  })
})

describe('znak „faktycznie” celu-bloku i formularza (T3616) i liczby za źródłem (T3615)', () => {
  const BLK = 'b:day:2026-12-02::b3'
  const block = (over: Partial<Extract<OnScaleTarget, { kind: 'block' }>> = {}): OnScaleTarget => ({ kind: 'block', where: 'day', ref: TODAY, version: null, blockId: 'b3', name: 'Blok', sourceKey: first.key, costs: c(20), own: true, typicalMin: 45, ...over })

  it('wiersz celu-bloku czyta znak po źródle bloku', async () => {
    felt = new Map([[first.key, { value: 12, title: 'faktycznie ok. 12 (z 7 bloków)' }]])
    await open(block())
    const mark = q('on-scale-target')!.querySelector<HTMLElement>('[data-testid="axis-felt"]')!
    expect(mark.getAttribute('data-value')).toBe('12')
    // Źródło bloku nie powtarza się na liście, więc znaku nie ma w drugim miejscu.
    expect(all('axis-felt')).toHaveLength(1)
  })

  it('wiersz celu-formularza czyta znak po edytowanej pozycji; nowa rzecz – bez znaku', async () => {
    felt = new Map([[first.key, { value: null, title: 'za mało danych (3/5)' }]])
    await open({ kind: 'form', name: first.name, costs: first.current, sourceKey: first.key, typicalMin: 60 })
    expect(q('on-scale-target')!.querySelector('[data-testid="felt-few"]')).not.toBeNull()
    await act(async () => root!.unmount())
    root = createRoot(host!)
    await open({ kind: 'form', name: 'Nowa', costs: c(5), sourceKey: null, typicalMin: 60 })
    expect(q('on-scale-target')!.querySelector('[data-testid="felt-few"]')).toBeNull()
  })

  it('zapis do źródła: wiersz za źródłem idzie tylko za pulami, które plan zapisze (liczba równa obecnej – bez zmiany)', async () => {
    const follower = ITEMS.find((i) => i.origin === 'unset' && i.baseKey != null)!
    await open(block({ own: false, sourceKey: follower.baseKey!, costs: c(20, 3) }))
    // Pula emocji: cel z 3 → 4 i z powrotem na 3 (równa obecnej) – nie idzie do źródła; głowa → 21 idzie.
    await key(axis(BLK), 'ArrowRight')
    expect(now(follower.key)).toBe(21)
    await click(q('on-scale-tab-emotions'))
    await key(axis(BLK), 'ArrowRight')
    await key(axis(BLK), 'ArrowLeft')
    expect(now(follower.key)).toBe(follower.current.emotions)
  })
})
