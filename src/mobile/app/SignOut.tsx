/**
 * „Wyloguj” of the phone (D825 p. 2, D835, P-5) – the same in the phone's settings and on the folder's screen: the first
 * touch asks („Wyloguj – N zmian przepadnie”, the number at that moment – D850: the sync's changes, the edits waiting and the
 * journal's writes; none – „kopia folderu zniknie z telefonu”), the second signs out; the sign-in expired with changes
 * waiting – „Zaloguj ponownie” first (they go up then). More changes left after the last run than the question said: asked
 * again with their number. No copy on the phone yet (the first connection) – one touch.
 */
import { useState } from 'react'
import { pendingChanges, signIn, signOut, usePhone } from '../phone'

export function SignOutButton({ testId, className, primary, danger, label = 'Wyloguj' }: { testId: string; className: string; primary: string; danger: string; label?: string }) {
  const hasCopy = usePhone((s) => !!s.folder)
  // The sign-in refused by the sync's run or by the folders' search (D841) – as the folder's screen says it.
  const expired = usePhone((s) => s.sync.state === 'auth' || s.expired)
  const busy = usePhone((s) => s.busy)
  const [asked, setAsked] = useState<number | null>(null)
  const [going, setGoing] = useState(false)
  const out = async (lose: number): Promise<void> => {
    setGoing(true)
    try {
      const more = await signOut({ lose })
      if (more != null) setAsked(more)
    } catch (e) {
      console.error('wylogowanie nie udało się', e)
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
          if (!hasCopy) void out(0)
          else setAsked(pendingChanges())
        }}
        data-testid={testId}
      >
        {label}
      </button>
    )
  return (
    <>
      {expired && asked > 0 && (
        // The changes go up once signed in again (T4194): the safe way first.
        <button className={primary} disabled={busy || going} onClick={() => void signIn()} data-testid={`${testId}-signin`}>
          {busy ? 'Logowanie…' : 'Zaloguj ponownie'}
        </button>
      )}
      <button className={danger} disabled={going} onClick={() => void out(asked)} data-testid={`${testId}-confirm`}>
        {going ? 'Wylogowanie…' : asked > 0 ? `Wyloguj – ${asked} zmian przepadnie` : 'Wyloguj – kopia folderu zniknie z telefonu'}
      </button>
    </>
  )
}
