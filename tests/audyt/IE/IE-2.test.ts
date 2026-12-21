// @vitest-environment jsdom
/** IE-2: the banner „Nie mogę teraz odczytać” names a task by its title, as its own „Historia: …” button does. */
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { newTask, requestFrom } from '@shared/model/requests'
import { ProblemsBanner } from '@renderer/app/Questions'
import { useData } from '@renderer/store/data'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('IE-2', () => {
  it('IE-2: tekst banera i przycisk Historia nazywają zadanie tak samo', () => {
    const t = requestFrom(newTask('t1', 1, '2026-12-21', { title: 'Kupić mleko' } as never))
    expect(t).toBeTruthy()
    useData.setState({ requests: [t!], view: { problems: ['requests/t1.json: uszkodzony JSON', 'rd.json: x'] } } as never)
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    act(() => root.render(createElement(ProblemsBanner)))
    const text = host.textContent ?? ''
    act(() => root.unmount())
    expect(text).toContain('Historia: Zadanie: Kupić mleko')
    expect(text).toContain('Nie mogę teraz odczytać: Zadanie: Kupić mleko')
  })
})
