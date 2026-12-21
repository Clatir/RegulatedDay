// adapted from FI src/renderer/app/ErrorBoundary.tsx @ 8ebcf98
/**
 * The boundary of a screen (dryf FI #3, #6; FI T707): a rendering error in one screen never blanks the whole window – React 19
 * unmounts the whole root on an error no boundary takes (a white window with no word and no way out until a restart). The screen
 * says it met an error, that the data on the disk is untouched, „Spróbuj ponownie” draws it again; „Wróć do „Dziś”” only where
 * „Dziś” is not the screen that failed (`home` – it would fail again at once). The computer's windows, the desktop bar, the icon's
 * panel and the phone take this one (`small` – the bar and the panel: the words and „Spróbuj ponownie” only).
 */
import { Component, type ReactNode } from 'react'
import { viewErrorReason } from './WindowBoundary'

/** The title of a screen that failed to draw. */
export const VIEW_ERROR_TITLE = 'Ten widok napotkał błąd'
/** The sentence under it (the data are files of the folder – a failed drawing changes none of them). */
export const VIEW_ERROR_SAFE = 'Dane na dysku nie zostały naruszone.'
export const VIEW_ERROR_RETRY = 'Spróbuj ponownie'
export const VIEW_ERROR_HOME = 'Wróć do „Dziś”'

interface Props {
  children?: ReactNode
  /** „Wróć do „Dziś”” – none: no such button (the bar, the panel, a window without „Dziś”). */
  onHome?: () => void
  /** The screen that failed is „Dziś” itself: no way back to it, the logs instead. */
  home?: boolean
  /** The computer's logs (`window.rd.openLogs`); none – no button (the phone has no folder of logs). */
  onLogs?: () => void
  /** A small window (the desktop bar, the icon's panel): the words and „Spróbuj ponownie” in one line. */
  small?: boolean
  /** A failed screen drawn again when this changes (another screen chosen). */
  resetKey?: string
}

interface State {
  error: Error | null
  resetKey?: string
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null, resetKey: this.props.resetKey }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey !== state.resetKey ? { error: null, resetKey: props.resetKey } : null
  }

  override componentDidCatch(error: Error): void {
    console.error('Błąd widoku:', error)
  }

  override render(): ReactNode {
    const { error } = this.state
    if (!error) return this.props.children
    const retry = (
      <button type="button" className="btn" onClick={() => this.setState({ error: null })} data-testid="error-boundary-retry">
        {VIEW_ERROR_RETRY}
      </button>
    )
    if (this.props.small)
      return (
        <div className="flex h-full min-w-0 items-center gap-2 px-2 text-[12px]" role="alert" data-testid="error-boundary">
          <span className="min-w-0 truncate text-danger" title={viewErrorReason(error)}>
            {VIEW_ERROR_TITLE}. {VIEW_ERROR_SAFE}
          </span>
          {retry}
        </div>
      )
    const { onHome, home, onLogs } = this.props
    return (
      <div className="flex h-full items-center justify-center p-6" role="alert" data-testid="error-boundary">
        <div className="max-w-[620px] rounded-lg border border-danger/50 bg-panel p-4">
          <div className="mb-1 text-[13px] font-semibold text-fg">{VIEW_ERROR_TITLE}</div>
          <div className="mb-3 text-[12px] break-words text-danger" data-testid="error-boundary-message">
            {viewErrorReason(error)}
          </div>
          <div className="mb-3 text-[12px] text-muted">
            {VIEW_ERROR_SAFE}
            {home || !onHome ? (onLogs ? ' Spróbuj ponownie; gdy błąd wraca, zajrzyj do logów.' : ' Spróbuj ponownie.') : ' Możesz spróbować ponownie albo wrócić do „Dziś”.'}
          </div>
          <div className="flex flex-wrap gap-2">
            {retry}
            {!home && onHome && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  this.setState({ error: null })
                  onHome()
                }}
                data-testid="error-boundary-home"
              >
                {VIEW_ERROR_HOME}
              </button>
            )}
            {onLogs && (
              <button type="button" className="btn" onClick={onLogs} data-testid="error-boundary-logs">
                Otwórz logi
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }
}
