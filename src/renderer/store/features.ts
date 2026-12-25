/**
 * What of „Czego nie używasz?” (D1130) the window shows – the readers of `rd.general.features` for the screens and the views. A screen put away leaves
 * the menu, „Więcej” and the search; the others keep their digits (`DIGIT_PAGES`, R16), its own digit does nothing. The map is known only with the data
 * folder open: until then everything is shown, so `App` leaves a screen that turns out to be put away.
 */
import { featureOn, usedRoutines, type FeatureId, type Features } from '@shared/model/features'
import type { Routine } from '@shared/model/routines'
import { useData } from './data'
import type { Page } from './ui'

/** The screens that are a function of the list. */
const PAGE_FEATURE: Partial<Record<Page, FeatureId>> = { stats: 'stats', routines: 'routines', room: 'room' }

export const pageShown = (page: Page, on: Features): boolean => {
  const id = PAGE_FEATURE[page]
  return id === undefined || on[id]
}

export const useFeatures = (): Features => useData((s) => s.rd.general.features)
export const useFeature = (id: FeatureId): boolean => useData((s) => featureOn(s.rd, id))
/** The same outside a render: an action, a hotkey. */
export const featuresNow = (): Features => useData.getState().rd.general.features
export const featureNow = (id: FeatureId): boolean => featuresNow()[id]

const NO_ROUTINES: readonly Routine[] = []
/** The routines the cards and the lines wait for: none while „Rutyny” are put away. */
export const useDueRoutines = (): readonly Routine[] => useData((s) => usedRoutines(s.rd, s.routines) ?? NO_ROUTINES)
