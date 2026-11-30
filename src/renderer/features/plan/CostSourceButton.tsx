/**
 * The buttons of „Zapisz na stałe w <źródło>” (D649): in the window of a tile's cost (`CostSourceButton` – its click is one of the window's intents, the
 * window's queue says when it writes) and under „Długość” in the panel of a day's block (`LengthSourceButton` – a block of a template whose length on its day
 * is not the template's). They wrap inside the window's fixed width (`POP_BUTTON`). D656 – the way back: „Przywróć z szablonu „X” (…)” in the window
 * (`CostRestoreButton`) and „Przywróć długość z szablonu „X” (…)” in the panel (`LengthRestoreButton`).
 */
import { useBusy } from '../../lib/busy'
import { lengthSourceLabel, type CostSourceKind } from '@shared/engine/costSource'
import { durationLabel } from '@shared/format'
import { costsText } from '@shared/model/blockCosts'
import type { Costs } from '@shared/model/categories'
import type { SaveAnswer } from '../../store/data'

/**
 * The buttons of the window under the numbers (1.38.1): they wrap inside its fixed width – `.btn` is one line of a fixed height, and
 * „Jak podkategoria (20·−10·20·−10)” or a long name stood past its right edge.
 */
export const POP_BUTTON = 'btn mt-0.5 h-auto min-h-[28px] whitespace-normal py-1 text-left leading-tight [overflow-wrap:anywhere]'

/** The source by its name in the nominative (the button's reason when it has nothing to do) and in the genitive (the toast of a click that waits). */
const NOMINATIVE: Record<CostSourceKind, string> = { template: 'Szablon', routine: 'Rutyna', variant: 'Wariant', category: 'Podkategoria' }
const GENITIVE: Record<CostSourceKind, string> = { template: 'Szablonu', routine: 'Rutyny', variant: 'Wariantu', category: 'Podkategorii' }

/** The length's button right after a save of the panel that became a question (or whose result is not known): nothing written (D649, T3026). */
export const LENGTH_WAITS_TEXT = 'Szablonu nie zmieniono – zapis bloku dnia czeka na rozstrzygnięcie.'

/** A click right after a save of the day that became a question (or whose result is not known): nothing is written (T2974, once). */
export const sourceWaitsText = (kind: CostSourceKind): string => `${GENITIVE[kind]} nie zmieniono – zapis kosztu dnia czeka na rozstrzygnięcie.`

/** What the click writes and from when (its `title`). */
function sourceTitle(kind: CostSourceKind, name: string, holds: boolean): string {
  if (holds) return `${NOMINATIVE[kind]} „${name}” ma już ten koszt`
  if (kind === 'template') return `Zapisz ten koszt w bloku szablonu „${name}” – od dnia tego bloku (dni wcześniejsze bez zmian)`
  if (kind === 'routine') return `Zapisz ten koszt jako koszt rutyny „${name}” – zaczęte bloki od teraz, dni minione bez zmian`
  return `Zapisz ten koszt w ${kind === 'variant' ? 'wariancie' : 'podkategorii'} „${name}” od dziś (dni wcześniejsze bez zmian)`
}

/** D656 (T3085): „Przywróć z szablonu „X” (3·1·1·0)” – the template's cost of the block's day into the day; off while the window shows it already. */
export function CostRestoreButton({ name, label, done, onClick }: { name: string; label: string; done: boolean; onClick: () => void }) {
  return (
    <button type="button" className={POP_BUTTON} disabled={done} title={done ? `Koszt jest już taki jak w szablonie „${name}”` : `Wpisz temu blokowi koszt z szablonu „${name}” tego dnia`} onClick={onClick} data-testid="cost-pop-restore">
      {label}
    </button>
  )
}

/** The words of „Przywróć z szablonu” (D656): the template's name and the cost it gives the block's day. */
export const restoreLabel = (name: string, costs: Costs): string => `Przywróć z szablonu „${name}” (${costsText(costs, true)})`

/** The words of „Przywróć długość z szablonu” (D656): the template's name and the length it gives the block's day. */
export const lengthRestoreLabel = (name: string, minutes: number): string => `Przywróć długość z szablonu „${name}” (${durationLabel(minutes)})`

/**
 * D656 (T3086): „Przywróć długość z szablonu „X” (1 h)” under „Długość” – shown while the block's length on its day is not the template's (not one a variant
 * set); the save is the panel's own (as the field), one at a time.
 */
export function LengthRestoreButton({ name, minutes, save }: { name: string; minutes: number; save: () => Promise<unknown> }) {
  const [busy, run] = useBusy()
  return (
    <button
      type="button"
      className="btn mt-1 h-auto min-h-[28px] whitespace-normal py-1 text-left leading-tight [overflow-wrap:anywhere]"
      disabled={busy}
      title={`Wpisz temu blokowi długość z szablonu „${name}” tego dnia`}
      onClick={() =>
        void run(async () => {
          try {
            await save()
          } catch {
            // A refusal is the save's own toast.
          }
        })
      }
      data-testid="block-length-restore"
    >
      {lengthRestoreLabel(name, minutes)}
    </button>
  )
}

export function CostSourceButton({ kind, name, label, holds, onClick }: { kind: CostSourceKind; name: string; label: string; holds: boolean; onClick: () => void }) {
  return (
    <button type="button" className={POP_BUTTON} disabled={holds} title={sourceTitle(kind, name, holds)} onClick={onClick} data-testid="cost-pop-source" data-source={kind}>
      {label}
    </button>
  )
}

/** What the length's button writes and from when (its `title`, D649, D662, D663). */
function lengthTitle(kind: CostSourceKind, name: string): string {
  if (kind === 'template') return `Zapisz tę długość w bloku szablonu „${name}” – od dnia tego bloku (dni wcześniejsze bez zmian)`
  if (kind === 'routine') return `Rozłóż tę długość na kroki rutyny „${name}” proporcjonalnie (pełne minuty, suma – ta długość)`
  return `Zapisz tę długość jako długość domyślną ${kind === 'variant' ? 'wariantu' : 'podkategorii'} „${name}” od dziś – dla nowych bloków i przy zmianie wyboru`
}

/**
 * D649 (T3026): „Zapisz długość na stałe w szablonie „X”” under „Długość” – shown only while the block's length on its day is not the template's (whatever
 * changed it: the field, „Koniec”, an edge on the axis, a routine picked); D662, D663 (T3097): the same button for a routine, a variant or a subcategory
 * (`kind`) while the block's length is not what that source gives; one save at a time.
 */
export function LengthSourceButton({ name, save, kind = 'template' }: { name: string; save: () => Promise<SaveAnswer>; kind?: CostSourceKind }) {
  const [busy, run] = useBusy()
  return (
    <button
      type="button"
      className="btn mt-1 h-auto min-h-[28px] whitespace-normal py-1 text-left leading-tight [overflow-wrap:anywhere]"
      disabled={busy}
      title={lengthTitle(kind, name)}
      onClick={() =>
        void run(async () => {
          try {
            await save()
          } catch {
            // A refusal is the save's own toast – as a click of the window's queue (`TileCost`).
          }
        })
      }
      data-testid="block-length-source"
      data-source={kind}
    >
      {lengthSourceLabel(kind, name)}
    </button>
  )
}
