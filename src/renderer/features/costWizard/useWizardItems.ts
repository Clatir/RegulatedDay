/**
 * The items of the configurator as the window sees them (D723): the plan's `wizardItems` over the sources of the settings in force from the
 * date of the bar „Zmiana od” (the costs „now”; `wizardSourcesOf`, T3487), the names, groups and archives of rd.json and the routines (none while they are put
 * away, D1130 – what is saved is what was shown, so their costs stay).
 */
import { useMemo } from 'react'
import { usedRoutines } from '@shared/model/features'
import { wizardItems, wizardSourcesOf, type WizardItem } from '@shared/engine/costWizard'
import { useData } from '../../store/data'
import { useShared } from '../settings/SharedSettings'

export function useWizardItems(): WizardItem[] {
  const rd = useData((x) => x.rd)
  const routines = useData((x) => x.routines)
  const { s } = useShared()
  return useMemo(() => wizardItems(wizardSourcesOf(s, rd, usedRoutines(rd, routines) ?? [])), [s, rd, routines])
}
