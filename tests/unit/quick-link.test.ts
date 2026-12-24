// D1128: the app's link `regulatedday://dodaj?tekst=…` – only its text is read, one line of the field's own limit; no other address is it.
import { describe, expect, it } from 'vitest'
import { TITLE_MAX } from '@shared/model/requests'
import { QUICK_LINK, QUICK_LINK_MAX, quickLinkFrom } from '@shared/quickLink'

const link = (text: string) => quickLinkFrom(`${QUICK_LINK}${text}`)

describe('link „Do Skrzynki” (D1128)', () => {
  it('tekst zakodowany przez skrót: polskie litery, słowa na końcu, prośba „Imię: treść” – te same znaki co w polu', () => {
    expect(link(encodeURIComponent('Zadzwonić do Łucji 15m @jutro'))).toEqual({ text: 'Zadzwonić do Łucji 15m @jutro', cut: false })
    expect(link('Ola%3A%20sprawdzi%C4%87%20umow%C4%99')).toEqual({ text: 'Ola: sprawdzić umowę', cut: false })
    expect(quickLinkFrom('RegulatedDay://dodaj/?tekst=A%20B')?.text).toBe('A B')
  })

  it('tylko ten jeden link: logowanie, inne ścieżki i adresy nic nie znaczą', () => {
    for (const url of ['regulatedday://auth?code=1&state=2', 'regulatedday://dodaj', 'regulatedday://usun?tekst=x', 'regulatedday://dodaj?priorytet=1', 'https://dodaj?tekst=x', ` ${QUICK_LINK}x`, '', null, 7])
      expect(quickLinkFrom(url), String(url)).toBeNull()
  })

  it('wszystko po „tekst=” to tekst – „&”, „#”, „+” i goły „%” niezakodowane nie niosą niczego innego', () => {
    expect(link('A+B&priority=p1&at=600#anal')?.text).toBe('A+B&priority=p1&at=600#anal')
    expect(link('rabat 20% dziś')?.text).toBe('rabat 20% dziś')
    expect(link('100%ab')?.text).toBe('100%ab')
  })

  it('jedna linia bez znaków sterujących i kierunkowych; puste zostaje puste', () => {
    expect(link('%0A%20Kupi%C4%87%0D%0A%09baterie%00%E2%80%AE%E2%80%8B%20')).toEqual({ text: 'Kupić baterie', cut: false })
    expect(link('')).toEqual({ text: '', cut: false })
    expect(link('%20%0A%00')).toEqual({ text: '', cut: false })
    // An emoji joined by ZWJ stays whole.
    expect(link(encodeURIComponent('👩‍💻 raport'))?.text).toBe('👩‍💻 raport')
  })

  it('długość jak w polu (200 znaków), bez połówki emoji; za długi link czytany do końca granicy i oznaczony', () => {
    expect(link('a'.repeat(TITLE_MAX))).toEqual({ text: 'a'.repeat(TITLE_MAX), cut: false })
    expect(link('a'.repeat(TITLE_MAX + 1))).toEqual({ text: 'a'.repeat(TITLE_MAX), cut: true })
    expect(link(encodeURIComponent(`${'a'.repeat(TITLE_MAX - 1)}😀`))).toEqual({ text: 'a'.repeat(TITLE_MAX - 1), cut: true })
    const long = link('b'.repeat(QUICK_LINK_MAX * 3))!
    expect(long).toEqual({ text: 'b'.repeat(TITLE_MAX), cut: true })
  })
})
