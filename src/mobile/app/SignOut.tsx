/**
 * „Wyloguj” of the phone (D825 p. 2, D835, P-5) – the same in the phone's settings and on the folder's screen: the first
 * touch asks („Wyloguj – N zmian przepadnie” in the number's form – D873 –, the number at that moment – D850: the sync's changes,
 * the edits waiting, the journal's writes and the links not saved yet – D1128; none – „kopia folderu zniknie z telefonu”) with „Anuluj” beside it (D876), the second
 * signs out. The sign-in expired with changes waiting: „Zaloguj ponownie” comes first – the one of the screen (the window's banner,
 * the folder screen's button, D867), never a second one here (T4746). More changes left after the last run than the question said:
 * asked again with their number. No copy on the phone yet (the first connection) and no link waiting – one touch. A sign-out that fails says its cause (T4794).
 */
import { useState } from 'react'
import { changesLost } from '../changeText'
import { linksWaiting, pendingChanges, signOut, signOutFailed, usePhone } from '../phone'

export function SignOutButton({ testId, className, cancel, danger, label = 'Wyloguj' }: { testId: string; className: string; cancel: string; danger: string; label?: string }) {
  const hasCopy = usePhone((s) => !!s.folder)
  const [asked, setAsked] = useState<number | null>(null)
  const [going, setGoing] = useState(false)
  const out = async (lose: number): Promise<void> => {
    setGoing(true)
    try {
      const more = await signOut({ lose })
      if (more != null) setAsked(more)
    } catch (e) {
      // Its cause on the screen (T4794): the connecting screens' message, the window's red line.
      signOutFailed(e)
    } finally {
      setGoing(false)
    }
  }
  if (asked == null)
    return (
      <button
        className={className}
        disabled={going}
        onClick={() => {
          const lose = (hasCopy ? pendingChanges() : 0) + linksWaiting()
          if (!hasCopy && !lose) void out(0)
          else setAsked(lose)
        }}
        data-testid={testId}
      >
        {label}
      </button>
    )
  return (
    <>
      <button className={danger} disabled={going} onClick={() => void out(asked)} data-testid={`${testId}-confirm`}>
        {going ? 'Wylogowanie…' : asked > 0 ? `Wyloguj – ${changesLost(asked)}` : 'Wyloguj – kopia folderu zniknie z telefonu'}
      </button>
      {/* D876 (FX-19, U-11): the armed „Wyloguj” can be put down without leaving the screen. */}
      <button className={cancel} disabled={going} onClick={() => setAsked(null)} data-testid={`${testId}-cancel`}>
        Anuluj
      </button>
    </>
  )
}
