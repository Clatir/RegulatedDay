// Types of scripts/phone-web-lib.mjs (the phone's web app for its own update, D833).
import type { KeyObject } from 'node:crypto'

export const PACKAGE_NAME: string
export const MANIFEST_NAME: string
export const VERSION_FILE: string
export const SWIFT_KEY_FILE: string
export const PLACEHOLDER_KEY: string
export const MAX_ZIP_BYTES: number
export const MAX_UNPACKED_BYTES: number
export const MAX_ENTRIES: number
export const MAX_NAME_BYTES: number

export interface ZipInput {
  name: string
  data: Uint8Array | string
  /** Written as it is (the tests' unsafe names). */
  rawName?: string
}
export interface ZipEntry {
  name: string
  data: Buffer
}
export interface WebManifest {
  format: 1
  version: string
  minNative: string
  url: string
  size: number
  sha256: string
  signature: string
}

export function isVersion(v: unknown): v is string
export function compareVersions(a: string, b: string): -1 | 0 | 1 | null
export function unsafeName(name: string): string | null
export function listFiles(dir: string): string[]
export function zipFiles(files: ZipInput[]): Buffer
export function packDir(dir: string): Buffer
export class ZipError extends Error {}
export function readZip(zip: Uint8Array): ZipEntry[]
export function sha256(data: Uint8Array | string): string
export function signedMessage(m: Pick<WebManifest, 'version' | 'minNative' | 'url' | 'size' | 'sha256'>): Buffer
export function packageUrl(repo: string, version: string): string
export function privateKeyFrom(text: string): KeyObject
export function rawPublicKey(key: KeyObject): string
export function publicKeyFrom(raw: string): KeyObject
export function makeManifest(input: { version: string; minNative: string; url: string; zip: Uint8Array }, privateKey: KeyObject): WebManifest
export function verifyManifest(m: Partial<WebManifest>, publicRaw: string): boolean
export function checkPackage(manifest: unknown, zip: Uint8Array, publicRaw: string): ZipEntry[]
export function publicKeyInSwift(source: string): string | null
export function withPublicKey(source: string, raw: string): string
export const SIGNAL_EXIT: Record<'SIGINT' | 'SIGHUP' | 'SIGTERM' | 'SIGBREAK', number>
export function restoringOnExit(
  file: string,
  before: string,
  step: (interrupted: () => string | null) => Promise<boolean> | boolean
): Promise<{ kept: boolean; signal: string | null }>
export function secretOutcome(r: { status: number | null; signal: string | null; error: Error | null }, interrupted: boolean): 'set' | 'failed' | 'unknown'
export function unknownSecretText(o: { secret: string; file: string; signal: string | null; privateOut?: string }): string
export function nativeFingerprint(cwd: string, rev: string): string
export function minNative(cwd: string, version: string): string
