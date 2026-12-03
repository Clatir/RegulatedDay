// @vitest-environment jsdom
/**
 * D889 (strona komputera D885): kopia `-IPHONE-` rekordu, którego pliku nie ma w folderze danych, trafia do historii – okno mówi
 * to raz krótkim komunikatem z przyciskiem „Historia” (`DataView.phoneKept`, `PhoneKeptNotice`).
 */
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { PhoneKeptNotice, phoneKeptText } from '@renderer/app/Questions'
import { useData } from '@renderer/store/data'
import { useUi } from '@renderer/store/ui'
import type { DataView } from '@shared/api'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

let root: Root | null = null
let host: HTMLElement | null = null
afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
})

const withKept = (phoneKept: Array<{ rel: string; at: number }>) => useData.setState({ view: { ...(useData.getState().view ?? {}), phoneKept } as unknown as DataView })

describe('PhoneKeptNotice (D889)', () => {
  it('nowa zmiana z telefonu w historii: jeden komunikat z „Historia”; ta sama przy następnym odczycie – bez powtórzenia', () => {
    useUi.setState({ toasts: [] })
    withKept([])
    host = document.createElement('div')
    document.body.appendChild(host)
    act(() => {
      root = createRoot(host!)
      root.render(createElement(PhoneKeptNotice))
    })
    expect(useUi.getState().toasts).toEqual([])
    act(() => withKept([{ rel: 'requests/r1.json', at: 1000 }]))
    const toasts = () => useUi.getState().toasts
    expect(toasts()).toHaveLength(1)
    expect(toasts()[0]!.text).toContain('tego pliku nie ma w folderze danych')
    expect(toasts()[0]!.action?.label).toBe('Historia')
    act(() => withKept([{ rel: 'requests/r1.json', at: 1000 }]))
    expect(toasts()).toHaveLength(1)
    expect(phoneKeptText('Zakupy')).toBe('Zmiana z telefonu: Zakupy – tego pliku nie ma w folderze danych (przeniesiony albo usunięty poza RD), więc rekord nie wrócił. Zmiana jest w Historii.')
  })
})
