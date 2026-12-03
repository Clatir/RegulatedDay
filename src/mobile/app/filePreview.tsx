/**
 * An attachment's file shown in the app (TEL5, T4265): a layer over the whole screen with the image, the PDF or the text, and
 * „Zamknij”. The file is a blob of the web view – no plugin, no file of the app's folder; mounted when asked and gone when closed
 * (its own root, over the window – the window knows nothing of it). A „Otwórz wszystko” gives several files (`PreviewFile.nav`,
 * T4267): ‹ › step between them, each one fetched when entered. A PDF is drawn page by page (`PdfView`); a text cut says so.
 */
import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import { previewText, TEXT_CUT_LINE, type PreviewFile } from '../host/preview'
import { PdfView } from './PdfView'

function FileBody({ file }: { file: PreviewFile }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (file.kind === 'text' || file.kind === 'pdf') return
    const u = URL.createObjectURL(new Blob([file.bytes as BlobPart], { type: file.type }))
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])
  if (file.kind === 'pdf') return <PdfView bytes={file.bytes} name={file.name} />
  if (file.kind === 'text') {
    const { text, cut } = previewText(file.bytes)
    return (
      <div className="min-h-0 flex-1 overflow-auto pb-[env(safe-area-inset-bottom)]">
        <pre className="select-text whitespace-pre-wrap break-words p-3 text-[14px] leading-relaxed" data-testid="file-preview-text">
          {text}
        </pre>
        {cut && (
          <p className="px-3 pb-3 text-[13px] text-muted" data-testid="file-preview-cut">
            {TEXT_CUT_LINE}
          </p>
        )}
      </div>
    )
  }
  return <div className="min-h-0 flex-1 overflow-auto pb-[env(safe-area-inset-bottom)]">{url && <img src={url} alt={file.name} className="mx-auto max-h-full max-w-full object-contain" data-testid="file-preview-image" />}</div>
}

function FilePreview({ first, onClose }: { first: PreviewFile; onClose: () => void }) {
  const nav = first.nav
  const [at, setAt] = useState(nav?.index ?? 0)
  const [file, setFile] = useState<PreviewFile | null>(first)
  const [error, setError] = useState<string | null>(null)
  // The latest step wins: a file that arrives late after another step is dropped.
  const step = useRef(0)
  const go = (to: number) => {
    if (!nav || to < 0 || to >= nav.names.length) return
    const mine = ++step.current
    setAt(to)
    setFile(null)
    setError(null)
    nav.load(to).then(
      (f) => step.current === mine && setFile(f),
      (e: unknown) => step.current === mine && setError(e instanceof Error ? e.message : String(e))
    )
  }
  const name = file?.name ?? nav?.names[at] ?? first.name
  const many = nav && nav.names.length > 1
  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-bg pt-[env(safe-area-inset-top)]" role="dialog" aria-modal="true" aria-label={name} data-testid="file-preview" data-kind={file?.kind ?? 'none'}>
      <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-1.5">
        {many && (
          <button type="button" className="btn shrink-0" disabled={at <= 0} onClick={() => go(at - 1)} aria-label="Poprzedni plik" data-testid="file-preview-prev">
            ‹
          </button>
        )}
        <span className="min-w-0 flex-1 truncate text-[14px]" data-testid="file-preview-name">
          {name}
        </span>
        {many && (
          <>
            <span className="num shrink-0 text-[13px] text-muted" data-testid="file-preview-count">
              {at + 1} / {nav.names.length}
            </span>
            <button type="button" className="btn shrink-0" disabled={at >= nav.names.length - 1} onClick={() => go(at + 1)} aria-label="Następny plik" data-testid="file-preview-next">
              ›
            </button>
          </>
        )}
        <button type="button" className="btn btn-accent shrink-0" onClick={onClose} data-testid="file-preview-close">
          Zamknij
        </button>
      </div>
      {file && <FileBody file={file} />}
      {!file && (
        <p className="p-4 text-[14px] text-muted" data-testid={error ? 'file-preview-error' : 'file-preview-loading'}>
          {error ?? 'Pobieram plik…'}
        </p>
      )}
    </div>
  )
}

/** The file on screen until „Zamknij”; a file shown before it is replaced. */
let current: (() => void) | null = null

export function showFilePreview(file: PreviewFile): void {
  current?.()
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  const close = () => {
    root.unmount()
    host.remove()
    if (current === close) current = null
  }
  current = close
  root.render(<FilePreview first={file} onClose={close} />)
}
