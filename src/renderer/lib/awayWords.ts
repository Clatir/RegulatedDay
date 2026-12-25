/**
 * The words of a function put away in „Czego nie używasz?” (D1130) left out of the texts that speak of it among other things – the hints of the
 * settings, the concepts, the list of shortcuts, the buttons' titles. One table: a phrase and what stands there without the function. A phrase that is not
 * in its text any more is found by the test (`tests/web/features-texts.test.ts`) – no text keeps the name of a function you do not see.
 */
import type { FeatureId, Features } from '@shared/model/features'

export const AWAY_WORDS: ReadonlyArray<readonly [id: FeatureId, words: string, without: string]> = [
  ['room', 'Nuty, passa i Pokój.', 'Nuty i passa.'],
  ['room', ' Nuty odblokowują elementy pokoju (roślina, płyty, lampki, plakaty) – odblokowany element zostaje na zawsze.', ''],
  ['room', 'gra pokój punkty', 'gra punkty'],
  ['routines', 'Przy bloku, podkategorii i rutynie:', 'Przy bloku i podkategorii:'],
  ['routines', 'daje rutyny w wersji na gorsze dni i wcześniejszą granicę', 'daje wcześniejszą granicę'],
  ['routines', 'Rutyny dnia w wersji na gorsze dni i wcześniejsza granica pracy', 'Wcześniejsza granica pracy'],
  ['routines', 'szablonach, sprawach, rutynach i ustawieniach', 'szablonach, sprawach i ustawieniach'],
  ['routines', 'zadanie w Sprawach, szablon, rutyna;', 'zadanie w Sprawach, szablon;'],
  ['routines', 'każdy taki dzień, seria – jeden blok powtarzany według reguły, rutyna – kroki z czasem, które wstawiasz do bloku.', 'każdy taki dzień, a seria – jeden blok powtarzany według reguły.'],
  ['routines', 'zapis jako szablon albo rutyna (pasek dnia', 'zapis jako szablon (pasek dnia'],
  ['routines', 'szablonów, próśb, rutyn, ustawień', 'szablonów, próśb, ustawień']
]

/** `text` as it reads with the functions `on` – the phrases of those put away gone. */
export const withoutAway = (text: string, on: Features): string => AWAY_WORDS.reduce((t, [id, words, without]) => (on[id] ? t : t.replace(words, without)), text)
