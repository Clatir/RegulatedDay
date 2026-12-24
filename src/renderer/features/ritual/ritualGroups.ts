/**
 * The ritual on one screen (D1063–D1066; T6084–T6087), pure: which rows wait for your choice, which of them change the day's outcome (shown on the
 * folded card above „Jak minął dzień?”), the group of each row in the unfolded card („Czas i nieobecności”, „Zaparkowane i niezrobione”, „Prośby”)
 * and the choice of a group's button („Zgadza się na wszystkie (N)”, „Wszystkie jutro (N)”). The card (`RitualPanel`) only draws them.
 */
import type { RitualEffect, RitualRow } from '@shared/engine/ritual'
import { countLabel } from '@shared/format'
import { unrecordedText } from '@shared/widget'

/** A row still waiting for your choice (closing the day takes it as written). */
export function untouched(r: RitualRow): boolean {
  switch (r.kind) {
    case 'workEnd':
      return !r.confirmed
    case 'boundary':
      return r.approved == null
    case 'skipped':
    case 'person':
      return true
    default:
      return !r.answered
  }
}

/**
 * A row that changes the day's outcome (D1064): waiting for your choice, and its ✓ – which is what the close takes for it when untouched – changes some
 * reward or pool (`RitualEffect.changes`, „granica dotrzymana zamiast bez danych”). The folded card shows only these rows; the rest goes as written.
 */
export const changesOutcome = (r: RitualRow, effect: RitualEffect | undefined): boolean => untouched(r) && effect != null && effect.changes.length > 0

/** The groups of the unfolded card, in its order (D1065); „important” – the rows that change the outcome (`changesOutcome`), first. */
export type RitualGroup = 'important' | 'time' | 'parked' | 'person'
export const GROUP_ORDER: readonly RitualGroup[] = ['important', 'time', 'parked', 'person']
export const GROUP_TITLE: Readonly<Record<RitualGroup, string>> = {
  important: 'Wpływa na wynik dnia',
  time: 'Czas i nieobecności',
  parked: 'Zaparkowane i niezrobione',
  person: 'Prośby'
}

/** The group of a row by its kind (`important` is decided by the card – a row stays there once shown, T6085). */
export function groupOf(r: RitualRow): Exclude<RitualGroup, 'important'> {
  switch (r.kind) {
    case 'parked':
    case 'parkedBegun':
    case 'skipped':
      return 'parked'
    case 'person':
      return 'person'
    default:
      return 'time'
  }
}

/**
 * What a group's button answers for a row (D1065): the row's ✓ („Zgadza się”, `ok`) – for a parked block its ✓ is „Jutro” (`tomorrow`, D1040) – or
 * null: answered already, or a row without a ✓ (a block not begun, a request without its person, the boundary to approve).
 */
export function bulkChoice(r: RitualRow): 'ok' | 'tomorrow' | null {
  if (!untouched(r)) return null
  switch (r.kind) {
    case 'parked':
      return 'tomorrow'
    case 'workEnd':
    case 'silent':
    case 'absence':
    case 'away':
    case 'shutdown':
    case 'fixedMinutes':
    case 'rest':
    case 'parkedBegun':
      return 'ok'
    default:
      return null
  }
}

/** The name of a group's button: „Wszystkie jutro (2)” for parked blocks only, else „Zgadza się na wszystkie (3)”. */
export function bulkLabel(rows: readonly RitualRow[]): string {
  const n = rows.length
  return rows.every((r) => r.kind === 'parked') ? `Wszystkie jutro (${n})` : `Zgadza się na wszystkie (${n})`
}

/**
 * The rows of a group that a block not begun waits in (D1075): „Odbył się” is their only way to a ✓ – none of the group's „Zgadza się na wszystkie” takes
 * them (`bulkChoice` – a block not begun has no ✓), so this is the one button for them. With two or more it stands in their group.
 */
export const happenedRows = (rows: readonly RitualRow[]): RitualRow[] => rows.filter((r) => r.kind === 'skipped' && untouched(r))

/** The button for them (D1075): „Wszystkie odbyły się wg planu (2)” – the words of „Potwierdź minione wg planu” over the axis, the same „Cofnij”. */
export const happenedLabel = (n: number): string => `Wszystkie odbyły się wg planu (${n})`

/** The line under the folded card (D1063): what the close does with the rows it does not show. */
export function restLine(n: number): string {
  return n > 0 ? `${countLabel(n, 'pozostałe wydarzenie zostanie', 'pozostałe wydarzenia zostaną', 'pozostałych wydarzeń zostanie')} jak zapisano` : 'Nic więcej nie czeka na wybór'
}

/**
 * The same line with blocks „bez zapisu” (D1097: the main button takes them by their plan, so they are named first): `gone` – all such blocks, `others` – the
 * other rows not shown, taken as written: „9 bloków bez zapisu”, „2 bloki bez zapisu · 3 pozostałe wydarzenia zostaną jak zapisano”.
 */
export const foldedLine = (others: number, gone: number): string => (gone <= 0 ? restLine(others) : others > 0 ? `${unrecordedText(gone)} · ${restLine(others)}` : unrecordedText(gone))
