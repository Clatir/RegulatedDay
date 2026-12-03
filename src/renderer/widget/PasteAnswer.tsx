/**
 * The pasted list's question under a quick-capture field (N11, D605, D847): the sentence; on the phone also its two answers as buttons –
 * „Dodaj N” (the lines become sprawy) and „Jeden tytuł” (the paste goes into the field as one title) – there is no Enter and no Esc there.
 */
import type { PasteList } from './usePasteList'

export function PasteAnswer({ paste, testId }: { paste: PasteList; testId: string }) {
  return (
    <span className="flex flex-col gap-1.5 text-[12px] text-muted" data-testid={testId}>
      <span>{paste.question}</span>
      {paste.phone && (
        <span className="flex gap-2">
          <button type="button" className="h-[44px] flex-1 rounded-md border border-lamp bg-lamp-soft text-[14px] text-fg-strong" onClick={paste.add} data-testid={`${testId}-add`}>
            Dodaj {paste.count}
          </button>
          <button type="button" className="h-[44px] flex-1 rounded-md border border-line-strong text-[14px] text-fg" onClick={paste.one} data-testid={`${testId}-one`}>
            Jeden tytuł
          </button>
        </span>
      )}
    </span>
  )
}
