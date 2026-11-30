/**
 * The mark of a block that does not count to the energy (D661, D648): a bolt (the energy, the cost) struck through with a slanting stroke – on the label of
 * the tile's cost in „Dziś”, „Tydzień” and „3 dni”; it inherits the text's colour. A picture only: its words are the title of the span that holds it.
 */
export function NoEnergyIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" width="10" height="10" aria-hidden="true" className={className} data-testid="no-energy-icon">
      <path d="M9 1.5 3.5 9H8l-1 5.5L12.5 7H8l1-5.5Z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M2 2 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}
