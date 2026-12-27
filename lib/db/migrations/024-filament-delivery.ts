import { FILAMENT_DELIVERY_STATEMENTS } from '../schema.ts'
import type { Migration } from '../migrate.ts'

/**
 * `delivered_at` on `filament_orders` -- ordered is not yet on the shelf.
 *
 * One nullable column. Orders already logged are marked delivered, so no
 * account's shelf changes when this runs.
 */
export const migration024: Migration = {
  id: '024-filament-delivery',
  name: 'filament order delivery',
  statements: FILAMENT_DELIVERY_STATEMENTS,
}
