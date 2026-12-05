/**
 * T5203: the main process reads the window's console – a message with the mark of a red toast becomes one line of main.log; anything else
 * is not its business.
 */
import { describe, expect, it } from 'vitest'
import { ERROR_TOAST_MARK, errorToastLine, errorToastMessage } from '@shared/errorToast'

describe('linia logu z czerwonego dymka (T5203)', () => {
  it('znacznik → „okno: czerwony dymek – <ekran>: <tekst>”; bez znacznika – nic', () => {
    expect(errorToastMessage('today', 'tego wiersza już nie ma')).toBe(`${ERROR_TOAST_MARK} today: tego wiersza już nie ma`)
    expect(errorToastLine(errorToastMessage('today', 'tego wiersza już nie ma'))).toBe('okno: czerwony dymek – today: tego wiersza już nie ma')
    expect(errorToastLine('zwykły komunikat konsoli')).toBeNull()
    expect(errorToastLine(`x ${ERROR_TOAST_MARK} today: y`)).toBeNull()
    expect(errorToastLine(ERROR_TOAST_MARK)).toBeNull()
  })

  it('bez treści rekordów (T5208): fragmenty w cudzysłowach → „…”, ścieżki → <ścieżka>; stałe słowa aplikacji zostają', () => {
    const line = (text: string) => errorToastLine(errorToastMessage('today', text))
    const head = 'okno: czerwony dymek – today: '
    expect(line('Nie zapisano: rutyny „Poranek” już nie ma.')).toBe(`${head}Nie zapisano: rutyny „…” już nie ma.`)
    // From the first quote to the last – several names give one „…” (a quote inside a name never shows its middle); one opening at the
    // end („bez końca) – to the end.
    expect(line('Nie zapisano: "Blok A", \'Mama\', «Sprawy», “Nauka” i „bez końca')).toBe(`${head}Nie zapisano: „…”`)
    expect(line('Nie zapisano: „Blok A” i „Blok B” – spróbuj ponownie.')).toBe(`${head}Nie zapisano: „…” – spróbuj ponownie.`)
    expect(line('nie można zapisać C:\\Users\\Jan Kowalski\\OneDrive\\RD\\rd.json')).toBe(`${head}nie można zapisać <ścieżka>`)
    // A path runs to the end of the words (T5208, round 2): what follows it in a sentence is no longer told from its own folders.
    expect(line('nie można odczytać /home/jan/RD dane/rd.json – spróbuj ponownie')).toBe(`${head}nie można odczytać <ścieżka>`)
    expect(line('brak \\\\serwer\\udział\\RD, folder ~/Dokumenty/RD: niedostępny.')).toBe(`${head}brak <ścieżka>`)
    expect(line("EPERM: operation not permitted, open 'D:\\RD\\days\\2026\\2026-12-04.json'")).toBe(`${head}EPERM: operation not permitted, open „…”`)
    // No quotes, no paths – as it was (a time, a fraction, the app's own words).
    expect(line('Dzień się nie zamknął: 08:00–09:00, 1/2 bloku, days/2026 – sprawdź oś.')).toBe(`${head}Dzień się nie zamknął: 08:00–09:00, 1/2 bloku, days/2026 – sprawdź oś.`)
    // Masked already in the window (the console never hears the words) – and once more in the main process (a message without it).
    expect(errorToastMessage('today', 'rutyny „Poranek”')).toBe(`${ERROR_TOAST_MARK} today: rutyny „…”`)
    expect(errorToastLine(`${ERROR_TOAST_MARK} today: rutyny „Poranek” w C:\\RD`)).toBe(`${head}rutyny „…” w <ścieżka>`)
  })

  it('ścieżka do końca tekstu: „OneDrive - Firma”, „Dokumenty. Kopia”, UNC, unix, „~/”, adres – zwykły tekst („tak/nie”, „16:30”) zostaje', () => {
    const line = (text: string) => errorToastLine(errorToastMessage('today', text))
    const head = 'okno: czerwony dymek – today: '
    expect(line('Nie mogę odczytać folderu: C:\\Users\\Jan\\OneDrive - Firma\\RD')).toBe(`${head}Nie mogę odczytać folderu: <ścieżka>`)
    expect(line('brak C:/Users/Jan/Dokumenty. Kopia/rd.json')).toBe(`${head}brak <ścieżka>`)
    expect(line('brak \\\\serwer\\Jan Kowalski, kopia\\RD')).toBe(`${head}brak <ścieżka>`)
    expect(line('nie można zapisać /home/jan/Moje dane; stare/rd.json')).toBe(`${head}nie można zapisać <ścieżka>`)
    expect(line('folder ~/RD Jana nie istnieje')).toBe(`${head}folder <ścieżka>`)
    expect(line('Nie otworzono adresu: https://example.com/jan?x=1 – błąd')).toBe(`${head}Nie otworzono adresu: <ścieżka>`)
    expect(line('Nie otworzono adresu: mailto:jan@example.com')).toBe(`${head}Nie otworzono adresu: <ścieżka>`)
    expect(line('Odpowiedź tak/nie o 16:30, blok 1/2 – bez zmian.')).toBe(`${head}Odpowiedź tak/nie o 16:30, blok 1/2 – bez zmian.`)
    // A drive inside a word is no drive; a folder right after a colon is a path (an address – by its scheme, before it).
    expect(line('Błąd:\\x')).toBe(`${head}Błąd:\\x`)
    expect(line('Błąd:/home/jan')).toBe(`${head}Błąd:<ścieżka>`)
    expect(line('brak //serwer/udział/RD')).toBe(`${head}brak <ścieżka>`)
  })

  it('cudzysłowy każdego rodzaju: od pierwszego do ostatniego, jeden – do końca; apostrof między literami nic nie otwiera', () => {
    const line = (text: string) => errorToastLine(errorToastMessage('today', text))
    const head = 'okno: czerwony dymek – today: '
    expect(line('Nie zapisano "Blok "A" B" teraz')).toBe(`${head}Nie zapisano „…” teraz`)
    expect(line('nazwa "Blok bez końca')).toBe(`${head}nazwa „…”`)
    expect(line("nazwa 'Blok bez końca")).toBe(`${head}nazwa „…”`)
    // An apostrophe between letters opens nothing; the last quote of any kind – an apostrophe too – closes.
    expect(line("Jan's 'Blok O'Brien' i rock'n'roll")).toBe(`${head}Jan's „…”roll`)
    expect(line("Jan's plan, rock'n'roll")).toBe(`${head}Jan's plan, rock'n'roll`)
    // A name with a quote inside (T5208, round 3): never its middle.
    expect(line('Blok „Czytanie "Atomowe nawyki"” nie otworzył się – spróbuj ponownie.')).toBe(`${head}Blok „…” nie otworzył się – spróbuj ponownie.`)
    expect(line('Nie zapisano: „Raport ”Q4” dla Jana”.')).toBe(`${head}Nie zapisano: „…”.`)
    expect(line('Nie zapisano: „Mama 5" tablet”.')).toBe(`${head}Nie zapisano: „…”.`)
    expect(line('Nie zapisano: ‘Jan’s plan’.')).toBe(`${head}Nie zapisano: „…”.`)
    expect(line('Nie zapisano: ”Blok” i ‚Mama’.')).toBe(`${head}Nie zapisano: „…”.`)
    // A path in a name and a quote in a path: nothing of either shows.
    expect(line("open 'D:\\x'. users' files")).toBe(`${head}open „…”`)
    expect(line('Nie zapisano: "A" i "B C:\\Users\\Jan" – dalej')).toBe(`${head}Nie zapisano: „…”`)
    expect(line("nie można zapisać C:\\Users\\Jan's files\\„Raport” Q4\\rd.json")).toBe(`${head}nie można zapisać <ścieżka>`)
    expect(line("open 'C:\\Users\\Jan\\x'y\\Jan Kowalski\\rd.json")).toBe(`${head}open „…”`)
  })

  it('jedna linia i nie dłuższa niż 300 znaków tekstu', () => {
    expect(errorToastLine(errorToastMessage('today', 'a\nb\r\nc'))).toBe('okno: czerwony dymek – today: a b c')
    // The same clean-up as the log's values (`oneLine`): U+2028, U+2029 and a tab – a space; ESC and the other control characters – gone.
    expect(errorToastMessage('today', 'a\u2028b\u001b[31mc\u2029d\te\u0007')).toBe(`${ERROR_TOAST_MARK} today: a b[31mc d e`)
    const long = errorToastLine(errorToastMessage('today', 'x'.repeat(1000)))!
    expect(long.length).toBeLessThanOrEqual('okno: czerwony dymek – '.length + 300 + 1)
    expect(long.endsWith('…')).toBe(true)
  })
})
