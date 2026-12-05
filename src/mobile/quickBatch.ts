/**
 * D975: the id of the „Cofnij” of the phone's last quick entry (`QuickAddResult.batch`, `hub.quickAdd(…, { undo: true })`). The host puts it here when the
 * entry is saved, the sheet of the quick entry (`app/Shell.tsx`) takes it once to say „Dodano do Skrzynki: X · Cofnij” – the computers' `QuickApp` is
 * shared and stays as it is.
 */
let last: string | null = null

/** The host: the batch the entry just saved can be taken back by (none – nothing to take back). */
export function rememberQuickBatch(batch: string | undefined): void {
  last = batch ?? null
}

/** The sheet: the batch of the entry it just heard saved – once. */
export function takeQuickBatch(): string | null {
  const b = last
  last = null
  return b
}
