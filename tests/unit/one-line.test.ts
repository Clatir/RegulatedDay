/**
 * T5208: one line of a log from words that came from elsewhere (`oneLine`) – breaks a space, control characters gone, the ends trimmed;
 * in a time that grows with the words, not with their square (a long run of spaces is no hang of the main process).
 */
import { describe, expect, it } from 'vitest'
import { oneLine } from '@shared/oneLine'

describe('jedna linia (T5208)', () => {
  it('łamania i tabulator z białymi znakami wokół – jedna spacja; znaki sterujące – precz; końce przycięte', () => {
    expect(oneLine('a\nb\r\nc')).toBe('a b c')
    expect(oneLine('a \n\n  b\t\tc')).toBe('a b c')
    expect(oneLine('a\u2028b\u001b[31mc\u2029d\te\u0007')).toBe('a b[31mc d e')
    expect(oneLine('  a  b  ')).toBe('a  b')
    expect(oneLine('\n\t ')).toBe('')
  })

  it('długi ciąg spacji – w milisekundach, nie w sekundach', () => {
    const start = performance.now()
    expect(oneLine(`${' '.repeat(200_000)}x`)).toBe('x')
    expect(oneLine(`a${' '.repeat(200_000)}\n${' '.repeat(200_000)}b`)).toBe('a b')
    expect(performance.now() - start).toBeLessThan(1000)
  })
})
