// pdfjs-dist ships no types for its worker module; the preview only hands it over to pdf.js (`globalThis.pdfjsWorker`, as `main/import`).
declare module 'pdfjs-dist/legacy/build/pdf.worker.mjs' {
  export const WorkerMessageHandler: unknown
}
