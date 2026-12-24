/**
 * The notes of one release as „Co nowego” shows them (D1099: the line of the window, the phone's line, Ustawienia → „Co nowego”): the
 * text of CHANGELOG.md with „**…**” in bold, its lines and „- ” points kept.
 */
import { cx } from './ui'

export function ReleaseText({ text, className, ...rest }: { text: string; className?: string; 'data-testid'?: string }) {
  return (
    <div className={cx('leading-relaxed whitespace-pre-wrap text-fg', className)} data-testid={rest['data-testid']}>
      {text.split(/(\*\*[^*\n]+\*\*)/).map((part, i) => (part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part))}
    </div>
  )
}
