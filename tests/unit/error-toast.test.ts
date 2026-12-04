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

  it('jedna linia i nie dłuższa niż 300 znaków tekstu', () => {
    expect(errorToastLine(errorToastMessage('today', 'a\nb\r\nc'))).toBe('okno: czerwony dymek – today: a b c')
    const long = errorToastLine(errorToastMessage('today', 'x'.repeat(1000)))!
    expect(long.length).toBeLessThanOrEqual('okno: czerwony dymek – '.length + 300 + 1)
    expect(long.endsWith('…')).toBe(true)
  })
})
