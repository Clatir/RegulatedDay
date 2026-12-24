/**
 * Ustawienia → „Co nowego” (D1099): the full notes of every release, always there (also on the phone). CHANGELOG.md is loaded apart,
 * when the section shows; the newest releases are listed, the older ones behind one button.
 */
import { useEffect, useState } from 'react'
import { releases } from '@shared/changelogNotes'
import { ReleaseText } from '../../components/ReleaseText'
import { Section } from '../../components/ui'

const NEWEST = 5

export function ReleasesSection() {
  const [list, setList] = useState<Array<{ version: string; text: string }> | null>(null)
  const [older, setOlder] = useState(false)
  // The newest release open; a click opens or closes any.
  const [toggled, setToggled] = useState<string[]>([])
  useEffect(() => {
    let alive = true
    void import('../../../../CHANGELOG.md?raw').then((m) => alive && setList(releases(m.default)))
    return () => {
      alive = false
    }
  }, [])
  const shown = older ? list : list?.slice(0, NEWEST)
  return (
    <Section title="Co nowego" data-testid="settings-releases">
      {shown?.map((r, i) => {
        const open = toggled.includes(r.version) !== (i === 0)
        return (
          <div key={r.version} className="flex flex-col gap-1 text-[12.5px]" data-testid="release" data-version={r.version}>
            <button type="button" className="self-start py-0.5 font-medium text-fg hover:text-lamp phone:min-h-[36px]" aria-expanded={open} onClick={() => setToggled(toggled.includes(r.version) ? toggled.filter((v) => v !== r.version) : [...toggled, r.version])}>
              Wersja {r.version} {open ? '▾' : '▸'}
            </button>
            {open && <ReleaseText text={r.text} />}
          </div>
        )
      })}
      {list && !older && list.length > NEWEST && (
        <button type="button" className="btn self-start" onClick={() => setOlder(true)} data-testid="releases-older">
          Starsze wydania ({list.length - NEWEST})
        </button>
      )}
    </Section>
  )
}
