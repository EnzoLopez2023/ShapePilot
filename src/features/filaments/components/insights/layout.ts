/** Two blocks side by side at a desk, one above the other on a phone. */
export const twoColumns = {
  display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' },
} as const
