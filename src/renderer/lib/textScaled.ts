/**
 * The phone's „Rozmiar tekstu” at 115 / 130 % (D863, D1005): `textSize.ts` of the phone puts `data-text-scaled` on <html> – the screens that must make room
 * (the tiles of the axis, the day's heading) behave tighter then, and only then. A computer never has it.
 */
export const TEXT_SCALED_ATTR = 'data-text-scaled'

export const textScaled = (doc: Document = document): boolean => doc.documentElement.hasAttribute(TEXT_SCALED_ATTR)
