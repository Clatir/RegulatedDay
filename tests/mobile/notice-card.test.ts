// @vitest-environment jsdom
// P-27 (D842): the phone's settings – a card that explains the notifications and asks iOS, a sentence under the switch when iOS refuses.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { NoticePermission, PhoneHost } from '../../src/mobile/host/host'
import { setPhoneHost } from '../../src/mobile/hostRef'
import { usePhone } from '../../src/mobile/phone'
import { PhoneSettings } from '../../src/mobile/app/PhoneSettings'

const askNotices = vi.fn(async () => undefined)

function host(state: NoticePermission | null, notifyOn = true): void {
  setPhoneHost({ computerId: 'iphone-a1b2c3', notifyOn, noticePermission: state, appVersion: '1.48.0', phoneOut: { on: () => () => undefined }, setNotify: async () => undefined, refreshNoticePermission: () => undefined, askNotices } as unknown as PhoneHost)
}

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

let root: Root | null = null
let el: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  root = null
  el?.remove()
  askNotices.mockClear()
})

function show(): HTMLElement {
  usePhone.setState({ account: 'konto@example.com', busy: false })
  el = document.createElement('div')
  document.body.appendChild(el)
  act(() => {
    root = createRoot(el!)
    root.render(createElement(PhoneSettings))
  })
  return el
}
const byId = (id: string) => el!.querySelector<HTMLElement>(`[data-testid="${id}"]`)

describe('zgoda na powiadomienia (D842)', () => {
  it('iOS jeszcze nie pytał: karta z wyjaśnieniem i przyciskiem, który pyta iOS', () => {
    host('prompt')
    show()
    expect(byId('phone-notify-card')?.textContent).toContain('iOS')
    expect(byId('phone-notify-denied')).toBeNull()
    // The card's button as D892 names it (review of the merge, T4798).
    expect(byId('phone-notify-allow')?.textContent).toBe('Włącz powiadomienia')
    act(() => byId('phone-notify-allow')!.click())
    expect(askNotices).toHaveBeenCalledOnce()
  })

  it('iOS odmawia: zdanie pod przełącznikiem z drogą w Ustawieniach iOS, bez karty', () => {
    host('denied')
    show()
    expect(byId('phone-notify-denied')?.textContent).toContain('Ustawienia iOS')
    expect(byId('phone-notify-card')).toBeNull()
  })

  it('iOS zezwala, jeszcze nieznany stan albo przełącznik wyłączony: ani karty, ani zdania', () => {
    for (const [state, on] of [['granted', true], [null, true], ['denied', false], ['prompt', false]] as const) {
      host(state, on)
      show()
      expect(byId('phone-notify-card'), `${state}/${on}`).toBeNull()
      expect(byId('phone-notify-denied'), `${state}/${on}`).toBeNull()
      act(() => root?.unmount())
      el?.remove()
    }
  })
})
