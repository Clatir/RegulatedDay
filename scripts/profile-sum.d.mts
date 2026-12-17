// Types of scripts/profile-sum.mjs (the checksum of the shared decision-profile skill).
export const PROFILE_SKILL: string
export const PROFILE_SUM: string
/** SHA-256 (lower-case hex) of the text with every CRLF turned into LF. */
export function profileSum(text: string): string
/** Compares SKILL.md with the sum saved next to it; `rootUrl` ends in `/`. */
export function checkProfileCopy(rootUrl: URL): { ok: true; line: string } | { ok: false; line: string; hint: string }
