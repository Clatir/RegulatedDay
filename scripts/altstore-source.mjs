#!/usr/bin/env node
// adapted from FI scripts/altstore-source.mjs @ e2cd030
// The AltStore source of the phone's app (T4340, T4345): `altstore.json` kept in the release with the fixed tag `altstore` (a
// prerelease: the PC's update never reads it, and the address does not depend on "latest") – AltStore (or SideStore) added once with
// https://github.com/<repo>/releases/download/altstore/altstore.json shows each new version and installs its .ipa from the release v<version>.
// node scripts/altstore-source.mjs <version> <ipa> <owner/repo> [notes.md] > altstore.json
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const [version, ipa, repo, notesFile] = process.argv.slice(2)
if (!version || !ipa || !repo) {
  console.error('użycie: altstore-source.mjs <wersja> <plik .ipa> <właściciel/repozytorium> [notatki.md]')
  process.exit(1)
}
/** A line that starts a new one in Markdown: a list item or a heading (anything else continues the paragraph). */
const opens = (line) => /^([-*]|\d+\.)\s/.test(line) || line.startsWith('#')

/**
 * The notes as plain text (AltStore shows no Markdown): a paragraph's and a list item's wrapped lines joined (Markdown
 * reads a single line break as a space), the empty lines between paragraphs and each list item on its line kept.
 */
const plain = (md) => {
  const out = []
  for (const raw of md.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trim()
    const prev = out.at(-1)
    if (line && prev && !opens(line) && !prev.startsWith('#')) out[out.length - 1] = `${prev} ${line}`
    else out.push(line)
  }
  return out
    .join('\n')
    .replace(/^#+\s*/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim()
}
const fallback = `Regulated Day ${version}`
const notes = (notesFile ? plain(readFileSync(notesFile, 'utf8')) : '') || fallback
const bytes = readFileSync(ipa)
const source = {
  name: 'Regulated Day',
  identifier: 'app.regulatedday.source',
  subtitle: 'Planowanie dnia z energią i regeneracją – na telefonie',
  website: `https://github.com/${repo}`,
  apps: [
    {
      name: 'Regulated Day',
      bundleIdentifier: 'app.regulatedday.ios',
      developerName: 'Regulated Day',
      subtitle: 'Ten sam dzień co na komputerze (OneDrive)',
      localizedDescription:
        'Plan dnia z modelem energii i regeneracji: Dziś, Tydzień, Sprawy, „Do Skrzynki”, timer i powiadomienia. Czyta i zapisuje ten sam folder danych na OneDrive co aplikacja na Windows.',
      iconURL: `https://raw.githubusercontent.com/${repo}/main/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png`,
      tintColor: 'f2b66d',
      category: 'utilities',
      versions: [
        {
          version,
          date: new Date().toISOString().slice(0, 10),
          localizedDescription: notes,
          downloadURL: `https://github.com/${repo}/releases/download/v${version}/Regulated-Day.ipa`,
          size: bytes.length,
          sha256: createHash('sha256').update(bytes).digest('hex'),
          minOSVersion: '16.0'
        }
      ],
      appPermissions: { entitlements: [], privacy: {} }
    }
  ],
  news: []
}
process.stdout.write(`${JSON.stringify(source, null, 2)}\n`)
