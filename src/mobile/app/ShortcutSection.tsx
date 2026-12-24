/**
 * D1128: how to make the iPhone's shortcut „Do Skrzynki” (Siri, an icon, the Action button) – in Więcej → „Telefon i synchronizacja”, with
 * „Skopiuj link” (the app's link the shortcut puts the dictated text after, `shared/quickLink.ts`). The steps are folded away: made once.
 */
import { useState } from 'react'
import { QUICK_LINK } from '@shared/quickLink'
import { QUICK_NAME } from '@shared/quickName'
import { phoneHost } from '../hostRef'

const BUTTON = 'h-[40px] rounded-lg border border-line-strong bg-panel px-3 text-[13px] text-fg'

export const SHORTCUT_TITLE = `Skrót iPhone’a „${QUICK_NAME}”`
export const LINK_COPIED = 'Skopiowano link.'

export function ShortcutSection() {
  const [copied, setCopied] = useState<string | null>(null)
  const copy = async () => {
    try {
      await phoneHost().api.copyText(QUICK_LINK)
      setCopied(LINK_COPIED)
    } catch (e) {
      setCopied(`Nie udało się skopiować: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  return (
    <section className="mb-3 rounded-lg border border-line bg-panel p-4" data-testid="phone-shortcut">
      <h2 className="mb-2 text-[14px] font-medium text-fg-strong">{SHORTCUT_TITLE}</h2>
      <p className="text-[13px] leading-snug text-fg">Sprawa jednym dotknięciem albo głosem. Skrót układasz raz; po zapisie aplikacja otwiera się z „Dodano … · Cofnij”.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button className={BUTTON} onClick={() => void copy()} data-testid="phone-shortcut-copy">
          Skopiuj link
        </button>
        {copied && (
          <span className="text-[12px] text-muted" role="status" data-testid="phone-shortcut-copied">
            {copied}
          </span>
        )}
      </div>
      <p className="mt-2 text-[12px] break-all text-muted select-text" data-testid="phone-shortcut-link">
        {QUICK_LINK}
      </p>
      <details className="mt-1 text-[13px] leading-snug" data-testid="phone-shortcut-how">
        <summary className="min-h-[44px] cursor-pointer py-3 text-fg" data-testid="phone-shortcut-how-toggle">
          Jak ułożyć skrót
        </summary>
        <ol className="list-decimal space-y-1.5 pl-5 text-fg" data-testid="phone-shortcut-steps">
          <li>W aplikacji Skróty dotknij „+” i nazwij skrót „{QUICK_NAME}”.</li>
          <li>Dodaj czynność „Dyktuj tekst” (Dictate Text).</li>
          <li>Wpisz w wyszukiwarce czynności „URL” i dodaj kodowanie: „Koduj URL” (URL Encode). Ma kodować podyktowany tekst.</li>
          <li>Dodaj czynność „Tekst”: wklej skopiowany link i tuż za nim, bez spacji, wstaw wynik kodowania.</li>
          <li>Dodaj czynność „Otwórz adresy URL” (Open URLs) z tym tekstem.</li>
        </ol>
        <p className="mt-2 text-fg">Uruchamianie:</p>
        <ul className="mt-1 list-disc space-y-1.5 pl-5 text-fg">
          <li>Siri: powiedz „{QUICK_NAME}”.</li>
          <li>Ikona: w szczegółach skrótu „Dodaj do ekranu początkowego”.</li>
          <li>Przycisk czynności (iPhone 15 Pro i nowsze): Ustawienia iOS › Przycisk czynności › Skrót.</li>
        </ul>
        <p className="mt-2 text-[12px] text-muted">
          Słowa na końcu działają jak w polu („@jutro”, „15m”), także „Imię: treść”. Link umie tylko dodać sprawę.
        </p>
      </details>
    </section>
  )
}
