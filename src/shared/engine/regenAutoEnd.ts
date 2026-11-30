/**
 * D693 (T3250): the end by itself of a regeneration at the computer (D667, D686, D687, D692 – `regenPlan`, `auto.ts`) is off in 1.39.0 – a
 * regeneration asks „Dalej?” as before 1.39.0, and the chain at the computer treats it as any block at the computer (D570). The rule's code
 * and tests stay behind this switch for the new mechanism of 1.40.0 (the tests turn it on by `vi.mock` of this module, file by file).
 */
export const REGEN_AUTO_END: boolean = false
