/**
 * The weekdays as a typed word names them (the quick capture „!pt”, „!pon”, „!piątek”; the fields of a date – D660), without the Polish
 * letters too, 1 = Monday. One map for both: light and without imports (the window „Do skrzynki” and `format` share it, no cycle).
 */
export const WEEKDAY_WORDS = new Map<string, number>([
  ...['pn', 'pon', 'poniedziałek', 'poniedzialek'].map((w) => [w, 1] as const),
  ...['wt', 'wto', 'wtorek'].map((w) => [w, 2] as const),
  ...['śr', 'sr', 'śro', 'sro', 'środa', 'sroda'].map((w) => [w, 3] as const),
  ...['cz', 'czw', 'czwartek'].map((w) => [w, 4] as const),
  ...['pt', 'pią', 'pia', 'piątek', 'piatek'].map((w) => [w, 5] as const),
  ...['sb', 'sob', 'sobota'].map((w) => [w, 6] as const),
  ...['nd', 'ndz', 'niedz', 'niedziela'].map((w) => [w, 7] as const)
])
