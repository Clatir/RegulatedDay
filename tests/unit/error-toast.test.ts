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
    expect(line('Nie zapisano: "Blok A", \'Mama\', «Sprawy», “Nauka” i „bez końca')).toBe(`${head}Nie zapisano: „…”, „…”, „…”, „…” i „…”`)
    expect(line('nie można zapisać C:\\Users\\Jan Kowalski\\OneDrive\\RD\\rd.json')).toBe(`${head}nie można zapisać <ścieżka>`)
    expect(line('nie można odczytać /home/jan/RD dane/rd.json – spróbuj ponownie')).toBe(`${head}nie można odczytać <ścieżka> – spróbuj ponownie`)
    expect(line('brak \\\\serwer\\udział\\RD, folder ~/Dokumenty/RD: niedostępny.')).toBe(`${head}brak <ścieżka>, folder <ścieżka>: niedostępny.`)
    expect(line("EPERM: operation not permitted, open 'D:\\RD\\days\\2026\\2026-12-04.json'")).toBe(`${head}EPERM: operation not permitted, open „…”`)
    // No quotes, no paths – as it was (a time, a fraction, the app's own words).
    expect(line('Dzień się nie zamknął: 08:00–09:00, 1/2 bloku, days/2026 – sprawdź oś.')).toBe(`${head}Dzień się nie zamknął: 08:00–09:00, 1/2 bloku, days/2026 – sprawdź oś.`)
    // Masked already in the window (the console never hears the words) – and once more in the main process (a message without it).
    expect(errorToastMessage('today', 'rutyny „Poranek”')).toBe(`${ERROR_TOAST_MARK} today: rutyny „…”`)
    expect(errorToastLine(`${ERROR_TOAST_MARK} today: rutyny „Poranek” w C:\\RD`)).toBe(`${head}rutyny „…” w <ścieżka>`)
  })

  it('jedna linia i nie dłuższa niż 300 znaków tekstu', () => {
    expect(errorToastLine(errorToastMessage('today', 'a\nb\r\nc'))).toBe('okno: czerwony dymek – today: a b c')
    const long = errorToastLine(errorToastMessage('today', 'x'.repeat(1000)))!
    expect(long.length).toBeLessThanOrEqual('okno: czerwony dymek – '.length + 300 + 1)
    expect(long.endsWith('…')).toBe(true)
  })
})
