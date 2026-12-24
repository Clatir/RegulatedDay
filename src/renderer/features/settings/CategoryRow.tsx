/**
 * A subcategory in „Kategorie” (D510): the row it always had – name, class, cost, „więcej” (its category, place, colour, calendar, the
 * properties the rules read, „Skopiuj podkategorię” (D1105), „Usuń” = the archive; one whose addition still waits for its date goes whole – `removeSubcategory`, T2353) –
 * and under „więcej” its variants (`VariantRows`). Name, colour, category and archive apply
 * at once (rd.json), class, cost, place and properties are dated settings (`save`).
 */
import { plDate } from '@shared/format'
import type { CategoryRules } from '@shared/model/categories'
import { calendarOfCategory, setCategoryCalendarRaw } from '@shared/model/calendars'
import { groupOfCategory, setCategoryGroupRaw, type CategoryGroup } from '@shared/model/categoryTree'
import { selfRunJson } from '@shared/model/plan'
import type { RdFile } from '@shared/model/rd'
import type { RulesSettings } from '@shared/model/settings'
import { plannedAddition } from '@shared/model/settingsWithdraw'
import { blockFill, categoryStrong } from '@shared/theme'
import { Choice, TextField } from '../../components/fields'
import { Toggle, cx } from '../../components/ui'
import { useBusy } from '../../lib/busy'
import { useData } from '../../store/data'
import { useMachine, useTheme } from '../../store/machine'
import { CLASS_NAMES, blockColor } from '../plan/blockView'
import { saveCalendars } from './calendarEdits'
import { copySubcategory } from './categoryCopy'
import { categoryKey as itemKey } from '@shared/engine/costWizard'
import { OnScaleButton } from '../costWizard/OnScaleButton'
import { ColorSwatches, CostNumbers, DEFAULT_LENGTH_NOTE, DefaultLengthField, FLAGS, PLACE_OPTIONS, setMeta } from './categoryFields'
import { CategoryAutoFields } from '../plan/AutoFields'
import { REGEN_AFTER_NAME, RegenAfterChoice } from '../plan/RegenAfterField'
import { saveSettingsFrom } from './settingsStore'
import { saveTree } from './categoryTreeEdits'
import { categoryKey } from '@shared/model/categoryGroup'
import { removeSubcategory } from './plannedWithdraw'
import type { TreeRowsOf } from './useTreeSelection'
import { VariantRows } from './VariantRows'

export function CategoryRow({
  id,
  rules: c,
  rd,
  settings,
  groups,
  open,
  onToggle,
  save,
  showArchived,
  rows,
  onCopied
}: {
  id: string
  rules: CategoryRules
  rd: RdFile
  settings: RulesSettings
  /** The categories it can be moved to (those shown). */
  groups: readonly CategoryGroup[]
  open: boolean
  onToggle: () => void
  save: (patch: Record<string, unknown>) => Promise<boolean>
  showArchived: boolean
  /** The props of the rows of the selection (D608): the row and its variants; none – no selecting. */
  rows?: TreeRowsOf
  /** D1105: the copy made – the section opens it with its name to type. */
  onCopied?: (id: string) => void
}) {
  const brightness = useMachine((x) => x.prefs.brightness)
  const theme = useTheme()
  const meta = rd.categories[id]
  const color = blockColor(id, { rd, settings })
  const today = useData((x) => x.view?.today ?? '')
  const [removing, run] = useBusy()
  // Its addition still waits for its date (T2353): „Usuń” takes it whole, not to the archive – said on the button.
  const added = open && !meta?.archived && today ? plannedAddition(id, rd.settings, today) : null
  // Its category as rd.json has it, also one in the archive (T1423): without the archive the row stands in „Inne”, but the list says where the
  // file puts it – „Inne” chosen writes the move, so bringing the category back does not take the subcategory with it.
  const groupId = groupOfCategory(rd, id, { archived: true })
  const own = rd.categoryGroups.find((g) => g.id === groupId)
  const choices = own && !groups.some((g) => g.id === groupId) ? [...groups, own] : groups
  return (
    <div
      className={cx('flex flex-col gap-2 rounded-lg border border-line px-2.5 py-1.5 data-[selected=true]:border-lamp data-[selected=true]:bg-lamp-soft', meta?.archived && 'border-dashed')}
      {...rows?.(categoryKey(id))}
      data-testid="category-row"
      data-category={id}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-block h-3 w-3 shrink-0 rounded-sm" style={{ background: blockFill(color, theme, brightness), border: `1px solid ${categoryStrong(color, theme)}` }} />
        <TextField value={meta?.name ?? ''} onCommit={(n) => void setMeta(id, { name: n })} required max={60} shellClassName="w-[200px]" aria-label="Nazwa podkategorii" />
        <Choice value={c.cls} options={(['work', 'life', 'free'] as const).map((v) => ({ value: v, label: CLASS_NAMES[v] }))} onChange={(cls) => save({ categories: { [id]: { cls } } })} className="w-[130px]" aria-label="Klasa" />
        <CostNumbers wheel="gesture" costs={c.costs} named label={(pool) => `${meta?.name}: ${pool}`} onCommit={(p, v) => void save({ categories: { [id]: { costs: { [p]: v } } } })} />
        {/* D735 p. 3: the subcategory on the scale of the others (an archived one is not on the list). */}
        {!meta?.archived && <OnScaleButton open={() => ({ target: { kind: 'item', key: itemKey(id) } })} testId="category-on-scale" />}
        {/* D662 (T3132): from today, as ✎ – whatever the bar says (the engine counts it nowhere; a new block and a change of the choice take it). */}
        <span className="flex items-center gap-1" data-testid="field-default-length" data-hint="Długość domyślna – nowy blok tej podkategorii (i blok, któremu ją wybierzesz) ma tyle minut; puste – brak. Zmiana od dziś.">
          <DefaultLengthField
            value={c.defaultMin}
            label={`${meta?.name ?? ''}: długość domyślna`}
            testId="category-default-length"
            onCommit={(defaultMin) => void (today && saveSettingsFrom({ categories: { [id]: { defaultMin } } }, { from: today, at: Date.now() }))}
          />
          <span className="text-[11px] text-muted" title="Długość nowego bloku tej podkategorii – zmiana od dziś">
            {DEFAULT_LENGTH_NOTE}
          </span>
        </span>
        {/* D711, D712: „Regeneracja po bloku” of its blocks without one of their own – from today, as the default length. */}
        {c.kind !== 'regen' && (
          <span className="flex items-center gap-1 text-[12px] text-muted" data-testid="field-regen-after" title="Domyślnie dla bloków tej podkategorii (blok może mieć swoje) – zmiana od dziś">
            {REGEN_AFTER_NAME}:
            <RegenAfterChoice value={c.regenAfter ?? 'auto'} onChange={(regenAfter) => void (today && saveSettingsFrom({ categories: { [id]: { regenAfter } } }, { from: today, at: Date.now() }))} testId="category-regen-after" />
          </span>
        )}
        {/* D1083: „Zaczyna i kończy się sam” of its blocks without a value of their own (a block's panel may change it) – from today, as the default
            length; written with the mirror an older version reads (T6251). */}
        <CategoryAutoFields rules={c} onChange={(patch) => void (today && saveSettingsFrom({ categories: { [id]: selfRunJson(patch.autoStart) } }, { from: today, at: Date.now() }))} />
        <span className="flex-1" />
        <button type="button" className="text-[12px] text-muted hover:text-fg" onClick={onToggle} data-testid="category-more">
          {open ? 'mniej' : 'więcej'}
        </button>
      </div>
      {open && (
        <div className="flex flex-col gap-2 border-t border-line pt-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] text-muted">Kategoria</span>
            <Choice
              value={groupId}
              options={choices.map((g) => ({ value: g.id, label: g.archived ? `${g.name} (w archiwum)` : g.name }))}
              onChange={(group) => void saveTree((raw) => setCategoryGroupRaw(raw, id, group))}
              className="w-[200px]"
              aria-label="Kategoria podkategorii"
              data-testid="category-group"
            />
            <span className="ml-3 text-[12px] text-muted">Miejsce</span>
            <Choice value={c.place} options={[...PLACE_OPTIONS]} onChange={(place) => save({ categories: { [id]: { place } } })} className="w-[220px]" aria-label="Miejsce" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] text-muted">Kolor</span>
            <ColorSwatches value={meta?.color ?? null} onPick={(col) => void setMeta(id, { color: col })} />
            <span className="ml-3 text-[12px] text-muted">Kalendarz</span>
            <Choice
              value={calendarOfCategory(rd, id)}
              options={rd.calendars.map((cal) => ({ value: cal.id, label: cal.name }))}
              onChange={(cal) => void saveCalendars((raw) => setCategoryCalendarRaw(raw, id, cal))}
              className="w-[200px]"
              aria-label="Kalendarz podkategorii"
              data-testid="category-calendar"
            />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {FLAGS.map(([k, label]) => (
              <Toggle key={k} checked={c[k] === true} onChange={(v) => save({ categories: { [id]: { [k]: v } } })} label={label} />
            ))}
          </div>
          <VariantRows categoryId={id} rules={c} showArchived={showArchived} rows={rows} />
          <div className="flex flex-wrap items-center gap-3">
            {!meta?.archived && (
              <button
                type="button"
                className="btn text-[12px]"
                disabled={removing}
                onClick={() =>
                  void run(async () => {
                    const copy = await copySubcategory(save, id, c, rd)
                    if (copy) onCopied?.(copy)
                  })
                }
                data-testid="category-copy"
              >
                Skopiuj podkategorię
              </button>
            )}
            <button
              type="button"
              className="text-[12px] text-muted hover:text-fg"
              disabled={removing}
              onClick={() => void run(async () => void (meta?.archived ? await setMeta(id, { archived: false }) : await removeSubcategory(id)))}
              data-testid={meta?.archived ? 'category-restore' : 'category-remove'}
            >
              {meta?.archived ? 'Przywróć z archiwum' : added ? `Usuń podkategorię (dodana od ${plDate(added.from)}, jeszcze nie obowiązuje – znika całkiem)` : 'Usuń podkategorię (znika z wyboru, zostaje w historii)'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
