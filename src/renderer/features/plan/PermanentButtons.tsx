/**
 * „Na stałe w szablonie” in the panel of a day's block (D1119): „Zapisz godzinę na stałe w szablonie „X” od …” under „Początek” (as the length's button
 * under „Długość”, D649), „Zapisz blok…” and „Odwołaj…” beside „Usuń” / „Odwołaj na ten dzień”; a block with a source of its own (a series, a session, a lecture, a class) –
 * one line saying where it is changed for good. The words name the template and the first day the change takes; one save at a time.
 */
import type { PermanentJudged } from '@shared/engine/templatePermanent'
import { useBusy } from '../../lib/busy'
import type { SaveAnswer } from '../../store/data'
import type { PermanentOffer } from './permanent'

const TITLES: Readonly<Record<PermanentOffer['kind'], string>> = {
  hour: 'Dni wcześniejsze i dni zmienione ręcznie zostają bez zmian',
  add: 'Ten dzień ma już ten blok; dni zmienione ręcznie zachowują swoje zmiany',
  cancel: 'Dni wcześniejsze zostają bez zmian, dzień zmieniony ręcznie zachowuje swój blok'
}

/** `save` – the panel's way to the save: the field the click left first (`afterPanelSave`). */
export function PermanentButton({ offer, save, under = false }: { offer: PermanentOffer; save: (run: () => Promise<SaveAnswer>) => Promise<SaveAnswer>; under?: boolean }) {
  const [busy, run] = useBusy()
  return (
    <button
      type="button"
      className={`btn h-auto min-h-[28px] whitespace-normal py-1 text-left leading-tight [overflow-wrap:anywhere]${under ? ' mt-1' : ''}`}
      disabled={busy}
      title={TITLES[offer.kind]}
      onClick={() =>
        void run(async () => {
          try {
            await save(offer.run)
          } catch {
            // A refusal is the save's own toast.
          }
        })
      }
      data-testid={`block-permanent-${offer.kind}`}
    >
      {offer.label}
    </button>
  )
}

/** Where a block with a source of its own is changed for good; any other – nothing. */
export function PermanentNote({ judged }: { judged: PermanentJudged }) {
  if (!judged.source || !judged.why) return null
  return (
    <p className="basis-full text-[12px] text-muted" data-testid="block-permanent-why">
      {judged.why}
    </p>
  )
}
