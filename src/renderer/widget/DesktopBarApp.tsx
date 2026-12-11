/** The desktop bar's window: only the bar, unfolding the way the main process says (up, or down at the top). */
import { useEffect, useRef, useState } from 'react'
import { useWidget } from '../store/widget'
import { Bar, useReportLayout } from './Bar'

export function DesktopBarApp() {
  const view = useWidget((s) => s.view)
  const [grows, setGrows] = useState<'up' | 'down'>('up')
  const [unfolded, setUnfolded] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => window.rd.onBarGrows(setGrows), [])
  useReportLayout(ref, unfolded)
  return (
    // The ground of the window's page is the panel of the mode (as its native ground, `windowBackground('bar')`): a change of the mode in flight repaints it with the page,
    // the window itself is never touched (D229) – whatever the bar's own ground leaves bare (a moment of a resize) is the same colour.
    <div className="flex h-full flex-col bg-panel" style={{ justifyContent: grows === 'up' ? 'flex-end' : 'flex-start' }}>
      <div ref={ref}>{view && <Bar view={view} mode="desktop" grows={grows} onUnfold={setUnfolded} />}</div>
    </div>
  )
}
