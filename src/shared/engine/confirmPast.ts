/**
 * D655 „Potwierdź minione wg planu”: today's blocks of the plan the drawing assumes before now (D641, D643, D644, D647 – `pastPlanBlocksOf`, the
 * one rule of `supposedOf`; those left out of the energy, D648, too) whose planned end passed and whose place no fact in front took (their whole
 * place is assumed – a piece cut by a run, a request or „Odcinam się” is not offered: a start there would stand on the fact), taken as done by
 * their plan – „odbył się” as the ritual writes it (`happenedDrafts`: a start „według planu” at the plan's place, a done end at its end; no
 * sample of time, no note of accuracy). In front or behind as the drawing has them. „Cofnij” – `templateDoneUndo` (the same pairs of facts).
 */
// One rule with today's drawing (D665: it counts the day as if these were confirmed – `computeEnergy` with `assumePlan`), so it lives with it.
// D670, D674: „Odbył się wg planu” of a block – also one whose place another block took as planned (`pastHappened`).
export { confirmPastDrafts, pastHappened, pastToConfirm, type PastToConfirm } from './energy'
