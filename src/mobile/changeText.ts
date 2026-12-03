/**
 * The phone's words about the changes waiting to go up (D873, X-11, T4601): the number with the noun in the right Polish form –
 * „1 zmiana”, „2 zmiany”, „5 zmian” – and the verb that goes with it (`countLabel` as `DataSection` and `syncLines` have it).
 */
import { countLabel, plural } from '@shared/format'

/** „1 zmiana”, „2 zmiany”, „5 zmian”. */
export const changesText = (n: number): string => countLabel(n, 'zmiana', 'zmiany', 'zmian')
/** „1 zmiana czeka”, „2 zmiany czekają”, „5 zmian czeka”. */
export const changesWait = (n: number): string => countLabel(n, 'zmiana czeka', 'zmiany czekają', 'zmian czeka')
/** „czeka 1 zmiana”, „czekają 2 zmiany”, „czeka 5 zmian” (the verb first). */
export const waitingChanges = (n: number): string => `${plural(n, 'czeka', 'czekają', 'czeka')} ${changesText(n)}`
/** „1 zmiana przepadnie”, „2 zmiany przepadną”, „5 zmian przepadnie”. */
export const changesLost = (n: number): string => countLabel(n, 'zmiana przepadnie', 'zmiany przepadną', 'zmian przepadnie')
/** „której” after the count: „1 zmiana, której”, „2 zmiany, których”. */
export const changesWhich = (n: number): string => plural(n, 'której', 'których', 'których')
/** „przepadnie” / „przepadną” for the changes just named. */
export const changesGo = (n: number): string => plural(n, 'przepadnie', 'przepadną', 'przepadną')
/** „z 1 pliku”, „z 5 plików”. */
export const filesOf = (n: number): string => plural(n, 'pliku', 'plików', 'plików')
