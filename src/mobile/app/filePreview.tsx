/**
 * An attachment's file shown in the app (TEL5, T4265): a layer over the whole screen with the image, the PDF or the text, and
 * „Zamknij”. The file is a blob of the web view – no plugin, no file of the app's folder; mounted when asked and gone when closed
 * (its own root, over the window – the window knows nothing of it).
 */
import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import type { PreviewFile } from '../host/preview'

/** A text longer than this is cut (a log of megabytes would hang the screen). */
const TEXT_MAX = 1_000_000

function FilePreview({ file, onClose }: { file: PreviewFile; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const u = URL.createObjectURL(new Blob([file.bytes as BlobPart], { type: file.type }))
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])
  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-bg pt-[env(safe-area-inset-top)]" role="dialog" aria-modal="true" aria-label={file.name} data-testid="file-preview" data-kind={file.kind}>
      <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-1.5">
        <span className="min-w-0 flex-1 truncate text-[14px]" data-testid="file-preview-name">
          {file.name}
        </span>
        <button type="button" className="btn btn-accent shrink-0" onClick={onClose} data-testid="file-preview-close">
          Zamknij
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto pb-[env(safe-area-inset-bottom)]">
        {url && file.kind === 'image' && <img src={url} alt={file.name} className="mx-auto max-h-full max-w-full object-contain" data-testid="file-preview-image" />}
        {url && file.kind === 'pdf' && <iframe src={url} title={file.name} className="h-full w-full border-0 bg-white" data-testid="file-preview-frame" />}
        {file.kind === 'text' && (
          <pre className="select-text whitespace-pre-wrap break-words p-3 text-[14px] leading-relaxed" data-testid="file-preview-text">
            {new TextDecoder('utf-8').decode(file.bytes.subarray(0, TEXT_MAX))}
          </pre>
        )}
      </div>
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
  root.render(<FilePreview file={file} onClose={close} />)
}
