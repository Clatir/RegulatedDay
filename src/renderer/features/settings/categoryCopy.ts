/**
 * „Skopiuj podkategorię” (D1105): a new subcategory with everything of the one copied but the name – its rules as the screen shows them
 * (dated as „+ Podkategoria”, `save`), its variants (new ids; the removed ones stay behind), its colour, calendar and category.
 */
import { calendarOfCategory, DEFAULT_CALENDAR_ID, setCategoryCalendarRaw } from '@shared/model/calendars'
import type { CategoryRules } from '@shared/model/categories'
import { groupOfCategory } from '@shared/model/categoryTree'
import { newId } from '@shared/model/ids'
import { selfRunJson } from '@shared/model/plan'
import type { RdFile } from '@shared/model/rd'
import { saveCalendars } from './calendarEdits'
import { createCategory } from './categoryFields'

/** The copy's name until you type yours (the field has it selected) – as „Skopiuj szablon” names a template. */
export const copiedName = (name: string): string => `Kopia: ${name}`.slice(0, 60)

/** The rules of a copy: every field of `c` (D1083: „Zaczyna i kończy się sam” with its mirror), the variants as new ones. */
export function copiedRules(c: CategoryRules, id: () => string = () => newId(10)): Record<string, unknown> {
  const { autoStart, variants, ...rest } = c
  return { ...rest, ...selfRunJson(autoStart), variants: variants.filter((v) => !v.archived).map((v) => ({ ...v, id: id() })) }
}

/** The copy of the subcategory `source` made; its id, null – refused (the save says why). */
export async function copySubcategory(save: (patch: Record<string, unknown>) => Promise<boolean>, source: string, rules: CategoryRules, rd: RdFile): Promise<string | null> {
  const id = newId(10)
  const meta = rd.categories[source]
  if (!(await createCategory(save, id, copiedRules(rules), { name: copiedName(meta?.name ?? ''), color: meta?.color ?? null, group: groupOfCategory(rd, source) }))) return null
  const calendar = calendarOfCategory(rd, source)
  if (calendar !== DEFAULT_CALENDAR_ID) await saveCalendars((raw) => setCategoryCalendarRaw(raw, id, calendar))
  return id
}
