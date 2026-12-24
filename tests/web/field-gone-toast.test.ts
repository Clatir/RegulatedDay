// @vitest-environment jsdom
/**
 * D959 + D981, T5325: a refused value says why under its field – no message in the corner. One synchronous rule: a field that asked for it
 * (`sayWhenGone`) refusing its value in the commit of a CLOSING of its window (`closingCommit`: the new-block window of „Tydzień”, the block
 * panel and sheet of „Dziś”) also says it once in a red message with a time, at most one for one closing. Any other commit (a blur, Enter,
 * „Anuluj”, „po bloku”, a click away from a draft that leaves the panel) and a reason that stood before the closing say nothing.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { act, createElement, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseInteger } from '@shared/format'
import { CommitField, TextField } from '@renderer/components/fields'
import { closingCommit } from '@renderer/lib/closing'
import { useUi } from '@renderer/store/ui'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

let root: Root | null = null
let host: HTMLElement | null = null
beforeEach(() => {
  vi.useFakeTimers()
  useUi.setState({ toasts: [] })
})
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = host = null
  useUi.setState({ toasts: [] })
  vi.useRealTimers()
})

const shown = () => useUi.getState().toasts
const q = (id: string) => document.body.querySelector<HTMLElement>(`[data-testid="${id}"]`)
const typeLeave = (id: string, text: string) =>
  act(() => {
    const el = q(id) as HTMLInputElement
    el.focus()
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, text)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.blur()
  })

/** A window with a field (`say` – it asked for the message, `sayWhenGone`); `close` takes the window away (the way is the caller's own). */
function mount(kind: 'commit' | 'text', say = true): { close: () => void; set: (v: number) => void } {
  const control = {} as { close: () => void; set: (v: number) => void }
  function Window() {
    const [open, setOpen] = useState(true)
    const [value, setValue] = useState(3)
    control.close = () => setOpen(false)
    control.set = setValue
    if (!open) return null
    return kind === 'commit'
      ? createElement(CommitField<number>, { value, onCommit: vi.fn(), parse: (t: string) => parseInteger(t, -100, 100), format: String, sayWhenGone: say, 'data-testid': 'f' })
      : createElement(TextField, { value: 'a', onCommit: vi.fn(), required: true, sayWhenGone: say, 'data-testid': 'f' })
  }
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(createElement(Window)))
  return control
}

const closeWith = (fn?: () => void) => act(() => closingCommit(fn))

describe.each([
  ['commit', '101', 'Wpisz liczbę od −100 do 100.'],
  ['text', '  ', 'To pole nie może być puste.']
] as const)('odrzucona wartość pola ze zgodą (%s)', (kind, typed, said) => {
  it('zwykłe zatwierdzenie (blur, Enter, „Anuluj”, klik obok szkicu) – odmowa tylko pod polem, bez dymka', () => {
    mount(kind)
    typeLeave('f', typed)
    expect(q('f-error')?.textContent).toContain(said)
    expect(shown()).toHaveLength(0)
  })

  it('odmowa w zatwierdzeniu zamknięcia (closingCommit) – pod polem i raz czerwony dymek z czasem', () => {
    mount(kind)
    closeWith(() => typeLeave('f', typed))
    expect(q('f-error')?.textContent).toContain(said)
    expect(shown()).toHaveLength(1)
    expect(shown()[0]).toMatchObject({ kind: 'error' })
    expect(shown()[0]!.text).toContain(said)
    expect(shown()[0]!.ms).toBeGreaterThan(0)
    vi.advanceTimersByTime(shown()[0]!.ms + 10)
    expect(shown()).toHaveLength(0)
  })

  it('powód stał już pod polem (użytkownik go widział) – zamknięcie bez nowej odmowy nic nie mówi', () => {
    mount(kind)
    typeLeave('f', typed)
    expect(q('f-error')).not.toBeNull()
    closeWith()
    expect(shown()).toHaveLength(0)
  })

  it('pole bez zgody (sayWhenGone) – zamknięcie go nie mówi', () => {
    mount(kind, false)
    closeWith(() => typeLeave('f', typed))
    expect(q('f-error')).not.toBeNull()
    expect(shown()).toHaveLength(0)
  })

  it('pole odmontowane z powodem (wiersz „×”, „Anuluj”, ekran) – cisza', () => {
    const c = mount(kind)
    typeLeave('f', typed)
    act(() => c.close())
    expect(shown()).toHaveLength(0)
  })
})

it('wartość z zewnątrz zdjęła powód (commit) – nic do powiedzenia przy zamknięciu', () => {
  const c = mount('commit')
  typeLeave('f', '101')
  act(() => c.set(4))
  expect(q('f-error')).toBeNull()
  closeWith()
  expect(shown()).toHaveLength(0)
})

it('dwa pola odrzucone w jednym zamknięciu – jeden dymek z pierwszym powodem; następne zamknięcie ma własny', () => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  act(() =>
    root!.render(
      createElement('div', null, [
        createElement(CommitField<number>, { key: 'a', value: 3, onCommit: vi.fn(), parse: (t: string) => parseInteger(t, -100, 100), format: String, sayWhenGone: true, 'data-testid': 'a' }),
        createElement(TextField, { key: 'b', value: 'a', onCommit: vi.fn(), required: true, sayWhenGone: true, 'data-testid': 'b' })
      ])
    )
  )
  closeWith(() => {
    typeLeave('a', '101')
    typeLeave('b', ' ')
  })
  expect(shown().map((t) => t.text)).toEqual(['Wpisz liczbę od −100 do 100.'])
  expect(q('b-error')).not.toBeNull()
  useUi.setState({ toasts: [] })
  closeWith(() => typeLeave('b', ' '))
  expect(shown().map((t) => t.text)).toEqual(['To pole nie może być puste.'])
})

describe('kto zamyka (źródła)', () => {
  const src = (f: string) => readFileSync(`src/renderer/${f}`, 'utf8')

  it('okienko „Tygodnia”: klik poza nim zamyka (closes) i zmiana ekranu zatwierdza w zamknięciu; „Anuluj” i Enter nie', () => {
    const popover = src('features/week/NewBlockPopover.tsx')
    expect(popover).toMatch(/useOutsidePointer\(true, ref, \(press\) => leave\.current\(press\), \(\) => !busy && !exchange\)/)
    expect(popover).toMatch(/leaveScreen\.current = \(\) => \{[^]*?closingCommit\(\)/)
    expect(popover.match(/closingCommit\(/g)).toHaveLength(1)
    const outside = src('lib/outside.ts')
    expect(outside).toMatch(/if \(closing\.current\?\.\(\)\) closingCommit\(\)\n\s*else commitActiveField\(\)/)
  })

  it('„Dziś”: „Zamknij”, tło i „×” arkusza (naciśnięcie), przesunięcie (closePanel), inny blok / szkic / ekran ze szkicem (leaveDraft) – zatwierdzają w zamknięciu; klik obok szkicu (useOutsidePointer bez closes) nie', () => {
    const page = src('features/today/TodayPage.tsx')
    expect(page).toMatch(/const closePanel = \(\) => \{[^]*?closingCommit\(\)\n\s*return leaveDraft\(\)/)
    expect(page).toMatch(/closingCommit\(\)\n\s*const started = firstSave\.of\(draft\.id\)/)
    expect(page).toMatch(/onPointerDown=\{\(\) => closingCommit\(\)\} onClick=\{onClose\} data-testid="phone-sheet-backdrop"/)
    expect(page).toMatch(/onPointerDown=\{\(\) => closingCommit\(\)\} onClick=\{onClose\} data-testid="phone-sheet-close"/)
    expect(page).toMatch(/useOutsidePointer\(draft != null, DRAFT_OWN, \(\) => void leaving\.current\(\)\)/)
    expect(src('features/plan/BlockEditor.tsx')).toMatch(/onPointerDown=\{\(\) => closingCommit\(\)\} onClick=\{onClose\} data-testid="block-editor-close"/)
  })

  const dir = 'src/renderer'
  const sources = (d: string): string[] => readdirSync(d).flatMap((f: string) => (statSync(`${d}/${f}`).isDirectory() ? sources(`${d}/${f}`) : f.endsWith('.tsx') ? [`${d}/${f}`] : []))
  const count = (f: string) => (readFileSync(f, 'utf8').match(/\bsayWhenGone\b/g) ?? []).length

  it('kto prosi o dymek (sayWhenGone): tylko okienko „Nowy blok”, BlockEditor (przez sayRefusals, tylko z „Dziś”) i w jego panelu „Zaczął się · Skończył się” (D1114); żadne inne pole ani miejsce', () => {
    const asking = sources(dir).filter((f) => count(f) > 0).map((f) => f.replace(/\\/g, '/')).sort()
    expect(asking).toEqual(['src/renderer/components/fields.tsx', 'src/renderer/features/plan/BlockEditor.tsx', 'src/renderer/features/plan/pastEdit.tsx', 'src/renderer/features/week/NewBlockPopover.tsx'])
    expect(count('src/renderer/features/plan/pastEdit.tsx')).toBe(2)
    expect(count('src/renderer/features/week/NewBlockPopover.tsx')).toBe(4)
    expect(readFileSync('src/renderer/features/plan/BlockEditor.tsx', 'utf8').match(/sayWhenGone=\{sayRefusals\}/g)).toHaveLength(4)
  })

  it('zgodę panelu bloku daje tylko „Dziś” – szablon i seria (też BlockEditor) jej nie dają', () => {
    const uses = (f: string) => readFileSync(`src/renderer/features/${f}.tsx`, 'utf8').match(/\bsayRefusals\b/g)?.length ?? 0
    expect(uses('today/TodayPage')).toBe(1)
    expect(uses('templates/TemplatesPage')).toBe(0)
    expect(uses('series/SeriesEditor')).toBe(0)
  })
})
