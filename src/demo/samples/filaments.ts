// The demo shelf: three delivered orders, one on its way, and an AMS that has
// been printing from them. Order numbers, prices and dates are invented.
//
// The amounts are chosen so the page has one of each thing to show: a colour to
// reorder (Jade White), a low one with a spare behind it (Black), and a low one
// already on order (Pumpkin Orange). demoBackend.test.ts holds them to it.
import { filamentByKey, filamentLineById } from '../../../lib/contracts/bambuFilaments.ts'
import type { FilamentVariant } from '../../../lib/contracts/bambuFilaments.ts'
import type { FilamentOrder, FilamentOrderLine } from '../../../lib/contracts/filamentOrders.ts'
import type { AmsStock, LoadedSlot } from '../../../lib/contracts/filamentStock.ts'
import { computeFilamentUsage, filamentPrintsOf } from '../../../lib/contracts/filamentUsage.ts'
import type { FilamentUsageMapping, FilamentUsageReport } from '../../../lib/contracts/filamentUsage.ts'
import { COLORS, elementJobs, sourceOf } from './jobs.ts'
import type { DemoColor } from './jobs.ts'
import { dayAgo, timeAgo } from './dates.ts'

const TAX_RATE = 0.07

const labelOf = (color: DemoColor): { line: string; name: string } => {
  const entry = filamentByKey(COLORS[color])!
  return { line: filamentLineById(entry.line)!.label, name: entry.name }
}

const cents = (amount: number) => Math.round(amount * 100) / 100

const roll = (
  color: DemoColor, quantity: number, unitPrice: number | null, variant: FilamentVariant = 'spool',
): FilamentOrderLine => {
  const { line, name } = labelOf(color)
  return {
    key: COLORS[color],
    description: `${line} · ${name} · ${variant === 'refill' ? 'Refill' : 'Filament with spool'} · 1 kg`,
    sku: null,
    variant,
    gramsPerUnit: 1000,
    quantity,
    unitPrice,
    discount: 0,
    tax: unitPrice === null ? 0 : cents(unitPrice * quantity * TAX_RATE),
  }
}

const part = (description: string, quantity: number, unitPrice: number): FilamentOrderLine => ({
  key: null, description, sku: null, variant: null, gramsPerUnit: 0, quantity, unitPrice,
  discount: 0, tax: cents(unitPrice * quantity * TAX_RATE),
})

const order = (
  id: string, orderedDaysAgo: number, deliveredDaysAgo: number | null, lines: FilamentOrderLine[],
  extra: Partial<FilamentOrder> = {},
): FilamentOrder => ({
  id,
  createdAt: timeAgo(orderedDaysAgo),
  invoice: null,
  source: 'bambu-us-invoice',
  orderNumber: id.toUpperCase(),
  orderedAt: dayAgo(orderedDaysAgo),
  deliveredAt: deliveredDaysAgo === null ? null : dayAgo(deliveredDaysAgo),
  currency: 'USD',
  orderDiscount: 0,
  credit: 0,
  shipping: 0,
  grandTotal: null,
  note: null,
  lines,
  ...extra,
})

export const orderBook = () => ({
  orders: [
    order('demo-1004', 3, null, [
      roll('pumpkin', 1, 15.99, 'refill'),
      roll('turquoise', 2, 19.99),
    ]),
    order('demo-1003', 40, 34, [
      roll('black', 1, 15.99, 'refill'),
      roll('petg', 1, 19.99),
      roll('yellow', 1, 19.99),
      part('Hardened steel nozzle, 0.4 mm', 1, 14.99),
    ], { orderDiscount: 8 }),
    order('demo-1002', 74, null, [roll('red', 1, null)], {
      source: 'manual', orderNumber: null, note: 'Swapped with a friend', deliveredAt: dayAgo(74),
    }),
    order('demo-1001', 124, 119, [
      roll('jade', 2, 17.99),
      roll('black', 2, 19.99),
      roll('pumpkin', 1, 19.99),
      roll('gray', 1, 19.99),
      roll('cobalt', 1, 19.99),
      roll('charcoal', 1, 21.99),
      roll('ivory', 1, 21.99),
    ], { shipping: 6.99 }),
  ],
  adjustments: [],
})

const slot = (index: number, color: DemoColor, remainingPercent: number): LoadedSlot => ({
  amsId: String(Math.floor(index / 4)),
  slotId: String(index % 4),
  key: COLORS[color],
  material: sourceOf(color).material,
  subBrand: labelOf(color).line,
  color: sourceOf(color).color,
  remainingPercent,
})

const ams = (): AmsStock => ({
  receivedAt: timeAgo(0, 0.2),
  units: ['0', '1'],
  slots: [
    slot(0, 'jade', 12), slot(1, 'black', 15), slot(2, 'pumpkin', 8), slot(3, 'gray', 62),
    slot(4, 'cobalt', 71), slot(5, 'charcoal', 79), slot(6, 'ivory', 91), slot(7, 'petg', 56),
  ],
})

const mappings = (): FilamentUsageMapping[] => [{ source: sourceOf('petg'), key: COLORS.petg }]

export const usageReport = (): FilamentUsageReport => ({
  ...computeFilamentUsage(elementJobs(), mappings()),
  ams: ams(),
})

export const printHistory = () => ({ prints: filamentPrintsOf(elementJobs(), mappings()) })
