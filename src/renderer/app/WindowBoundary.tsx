// adapted from FI src/renderer/app/WindowBoundary.tsx @ 8ebcf98
/**
 * The boundary of one of the window's global parts outside the screen's own (dryf FI #6; FI T707): the bar „Teraz” at the top, the
 * banners, the search, the dialogs, the messages in the corner, the celebration. Without it a rendering error in one of them unmounted
 * the whole window (React 19): a blank window until a restart. Now the part is closed in its store (`onClose`) and drawn again –
 * closed, it draws nothing; a part without a close is hidden until `resetKey` changes (the screen). A message says what was closed
 * and why; the rest of the window goes on. Failing again before a good drawing: the part's queue given up (`onGiveUp`) and the part
 * hidden, said once.
 */
import { Component, useEffect, type ReactNode } from 'react'
import { toast } from '../store/ui'

export interface WindowGuard {
  /** What happened to the part, its participle agreeing with the noun („Wyszukiwarka zamknięta”). */
  closed: string
  /** A sentence after the reason (what the close meant – „Nic nie zostało usunięte.”). */
  after?: string
  /** Closes the part in its store; none – hidden until `resetKey` changes. */
  onClose?: () => void
  /** Failing again at once after its close: gives the part's whole queue up (questions answered as „Anuluj”); none – `onClose`. */
  onGiveUp?: () => void
  /** The part given up, its participle agreeing with the noun; none – `closed`. */
  hidden?: string
}

/** The reason of a rendering error in one line (at most 200 characters). */
export function viewErrorReason(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  const line = (text.split('\n')[0] ?? '').trim() || 'nieznany błąd'
  return line.length > 200 ? `${line.slice(0, 199)}…` : line
}

/** The message of a part closed after a rendering error. */
export function windowErrorText(guard: WindowGuard, error: unknown): string {
  return `${guard.closed} po błędzie widoku (${viewErrorReason(error)}).${guard.after ? ` ${guard.after}` : ''} Dane na dysku nie zostały naruszone.`
}

/** The message of a part given up – failing again right after it was closed and drawn again. */
export function windowGiveUpText(guard: WindowGuard, error: unknown, untilScreen = false): string {
  return `${guard.hidden ?? guard.closed} do ${untilScreen ? 'zmiany ekranu' : 'ponownego uruchomienia aplikacji'} – widok pada znowu (${viewErrorReason(error)}). Dane na dysku nie zostały naruszone.`
}

/**
 * Drawn after the part: its effect runs after the part's own effects of the drawing – the boundary's `componentDidUpdate` comes before
 * them, and a part failing in its effect would be taken for drawn well (a loop of closes and messages). The mark waits for a timer; an
 * error caught meanwhile hides the part – this unmounts and the timer goes.
 */
function Drawn({ drawn }: { drawn: () => () => void }): null {
  useEffect(drawn, [drawn])
  return null
}

interface Props extends WindowGuard {
  /** A hidden part is drawn again when this changes. */
  resetKey?: string
  children?: ReactNode
}

interface State {
  error: Error | null
  resetKey?: string
}

export class WindowBoundary extends Component<Props, State> {
  override state: State = { error: null, resetKey: this.props.resetKey }
  /** Drawn again after a failure and not drawn well since: failing now is failing again – given up and hidden (no loop). */
  private retried = false
  /** The failure since the last good drawing is said already (once). */
  private told = false

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey !== state.resetKey ? { error: null, resetKey: props.resetKey } : null
  }

  /** The part drawn well – its effects ran, no error since (`Drawn`): a failure from now on is a first one again. */
  private drawn = (): (() => void) => {
    const timer = setTimeout(() => {
      if (this.state.error) return
      this.retried = false
      this.told = false
    }, 0)
    return () => clearTimeout(timer)
  }

  override componentDidCatch(error: Error): void {
    console.error(`Błąd widoku (${this.props.closed}):`, error)
    if (this.retried) {
      const giveUp = this.props.onGiveUp ?? this.props.onClose
      try {
        giveUp?.()
      } catch (e) {
        console.error('Porzucenie po błędzie widoku nie udało się:', e)
      }
      toast(windowGiveUpText(this.props, error, this.props.resetKey !== undefined), 'error')
      return
    }
    // Closed first: the messages' own close must not take this message with it.
    try {
      this.props.onClose?.()
    } catch (e) {
      console.error('Zamknięcie po błędzie widoku nie udało się:', e)
    }
    if (!this.told) {
      this.told = true
      toast(windowErrorText(this.props, error), 'error')
    }
    // Closed, it draws nothing: drawn again at once (once – failing before a good drawing is failing again).
    if (this.props.onClose) {
      this.retried = true
      this.setState({ error: null })
    }
  }

  override render(): ReactNode {
    if (this.state.error) return null
    return (
      <>
        {this.props.children}
        <Drawn drawn={this.drawn} />
      </>
    )
  }
}
