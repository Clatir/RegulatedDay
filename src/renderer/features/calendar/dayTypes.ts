/** The colours of day types in the calendar (D295) – from the palette the contrast test checks; the holidays' marks. */
import { marketDay } from '@shared/calendar/holidays'
import type { DayTypeId } from '@shared/model/settings'
import { blockFill, categoryStrong, type Theme } from '@shared/theme'

export const DAY_TYPE_COLORS: Record<DayTypeId, string> = {
  zwykly: '#F2B66D',
  weekend: '#79AFAB',
  'zjazd-stacjonarny': '#D49A97',
  'zjazd-zdalny': '#B49FCC',
  regeneracyjny: '#A3C49A',
  wolne: '#8FB3D9'
}

/**
 * The tint of a day's cell in the month (D1030, the mock-ups): a day of the type „zwykły” stays on the panel (none), another type – a light fill of its colour in the mode
 * (`blockFill`, the colour of the palette never goes on the screen as it is), dimmed with the brightness in the dark mode.
 */
export const dayTypeTone = (type: DayTypeId, theme: Theme, brightness = 1): string | null => (type === 'zwykly' ? null : blockFill(DAY_TYPE_COLORS[type], theme, brightness))

/**
 * The swatch of a day type (the legend of the calendar, the badge of a column's heading – P43): the same ground the day's cell has – the type „zwykły” (a cell on the panel)
 * on the panel with the line, another type on its light fill with the edge of its strong colour.
 */
export const dayTypeSwatch = (type: DayTypeId, theme: Theme, brightness = 1): { background: string; borderColor: string } => {
  const tone = dayTypeTone(type, theme, brightness)
  return tone == null ? { background: 'var(--color-panel)', borderColor: 'var(--color-line)' } : { background: tone, borderColor: categoryStrong(DAY_TYPE_COLORS[type], theme) }
}

/**
 * A day's holidays in the calendar (D295, spec „kalendarz świąt USA, Wielkiej Brytanii i Polski”): a holiday is a day
 * with a holiday's name (a market closed on a weekend is not one); an early close where no market of its country is
 * closed. `names` – for the day's hint.
 */
export function holidayMarks(d: string): { marks: string[]; names: string[] } {
  const marks: string[] = []
  const pl = marketDay('PL', d)
  if (pl.closed && pl.names.length) marks.push('święto')
  const us = [marketDay('NYSE', d), marketDay('CME_FX', d)]
  if (us.some((h) => h.closed && h.names.length)) marks.push('święto USA')
  else if (us.some((h) => h.earlyClose)) marks.push('skrócona sesja')
  const uk = marketDay('UK', d)
  if (uk.closed && uk.names.length) marks.push('święto UK')
  else if (uk.earlyClose) marks.push('skrócona sesja UK')
  return { marks, names: [...new Set([...pl.names, ...us.flatMap((h) => h.names), ...uk.names])] }
}
