/**
 * The choices of a sprawa's menu (UX17, D565 P25; D1123) – pure lists of entries for `ContextMenu`: „Priorytet ▸” (the five), „Termin ▸”
 * and „Wykonać ▸” (the ready dates of the sprawa's own form – `DATE_PRESETS` – and „Wyczyść”). For one sprawa ✓ stands at the value it has; for
 * several ✓ / „—” count the ones a change concerns (not the done ones), and a value all of them have is off with its reason. Nothing here
 * writes: the callbacks come from the menu (`groupActions.ts` `casesMenu`).
 */
import type { CaseItem } from '@shared/engine/cases'
import { triState } from '@shared/selection'
import type { MenuEntry } from '../../components/ContextMenu'
import { DATE_PRESETS, PRIORITY_CHOICES, presetDate, type DatePreset, type PriorityChoice } from './casesLogic'

export type DateField = 'dueDate' | 'doDate'

/** The name of a date's submenu and the word of its test ids. */
export const DATE_MENUS: ReadonlyArray<{ field: DateField; label: string; id: 'due' | 'do' }> = [
  { field: 'dueDate', label: 'Termin', id: 'due' },
  { field: 'doDate', label: 'Wykonać', id: 'do' }
]

/** ✓ / „—” of a value over the sprawy, and – when all of several have it – the reason it is off. */
function chosen(has: boolean[], allText: string): Pick<Extract<MenuEntry, { label: string; kind?: 'item' }>, 'check' | 'disabled'> {
  const check = triState(has)
  return { ...(check !== 'none' ? { check } : {}), ...(check === 'all' && has.length > 1 ? { disabled: allText } : {}) }
}

/** „Priorytet ▸” items: every choice of `PRIORITY_CHOICES`; `items` – the sprawy it would change. */
export function priorityEntries(items: readonly CaseItem[], pick: (p: PriorityChoice) => void, prefix = 'case-menu'): MenuEntry[] {
  return PRIORITY_CHOICES.map((c) => ({
    label: c.label,
    ...chosen(items.map((x) => (x.record.priority ?? 'none') === c.value), 'Wszystkie mają już ten priorytet'),
    onPick: () => pick(c.value),
    testId: `${prefix}-priority-${c.value}`
  }))
}

/** „Termin ▸” / „Wykonać ▸” items: „Dziś”, „Jutro”, „Koniec tygodnia” and – off when none of them has a date – „Wyczyść”. */
export function dateEntries(field: DateField, items: readonly CaseItem[], today: string, pick: (preset: DatePreset | null) => void, prefix = 'case-menu'): MenuEntry[] {
  const id = DATE_MENUS.find((m) => m.field === field)!.id
  const entries: MenuEntry[] = DATE_PRESETS.map((p) => {
    const date = presetDate(p.id, today)
    return { label: p.label, ...chosen(items.map((x) => x.record[field] === date), 'Wszystkie mają już tę datę'), onPick: () => pick(p.id), testId: `${prefix}-${id}-${p.id}` }
  })
  const dated = items.some((x) => x.record[field] != null)
  entries.push({ kind: 'separator' }, { label: 'Wyczyść', ...(dated ? {} : { disabled: 'Nie ma daty' }), onPick: () => pick(null), testId: `${prefix}-${id}-clear` })
  return entries
}
