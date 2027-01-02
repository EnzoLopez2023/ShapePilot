// What the recorded prints and the orders say together: what the shelf is
// worth, what printing has cost, and which colours are going fastest.
//
// Money rests on three rules, so that every figure on the page can be checked
// against another:
//
//   1. A gram costs what its colour cost on average, landed (see
//      priceBookOf). Nothing is priced from a shop listing.
//   2. Cost is for prints that completed. What a stopped print used is an
//      estimate from its run time, and it is given in grams, never in money.
//   3. Grams with no price are counted beside the total, not left out quietly.
//
// What is on the shelf is the one figure that does count stopped prints: the
// filament they used is gone either way.
//
// Pure. Days and weeks are the reader's own, so the clock is passed in.
import { FILAMENT_LINES, filamentByKey } from '../../../../lib/contracts/bambuFilaments.ts'
import { isDelivered, orderSummary, rollsOf } from '../../../../lib/contracts/filamentOrders.ts'
import type { ColorLedger, FilamentOrder, KilogramPrice } from '../../../../lib/contracts/filamentOrders.ts'
import type { FilamentPrint } from '../../../../lib/contracts/filamentUsage.ts'
import { lineOfKey } from './cost.ts'

export type PriceOf = (key: string) => KilogramPrice | null

const DAY = 86_400_000

/** The one currency every priced roll was bought in, or null if none or several. */
export function soleCurrency(orders: readonly FilamentOrder[]): { currency: string | null; mixed: boolean } {
  const currencies = new Set(rollsOf(orders).filter(roll => roll.cost !== null).map(roll => roll.currency))
  return { currency: currencies.size === 1 ? [...currencies][0] : null, mixed: currencies.size > 1 }
}

const costOfGrams = (key: string | null, grams: number, priceOf: PriceOf): number | null => {
  const price = key === null ? null : priceOf(key)
  return price ? (grams / 1000) * price.pricePerKg : null
}

/* ── The shelf ─────────────────────────────────────────────────────────── */

export interface ShelfColor { key: string; grams: number; rolls: number; value: number | null }

export interface ShelfLine {
  id: string
  label: string
  colors: ShelfColor[]
  grams: number
  rolls: number
  value: number
}

export interface ShelfValue {
  lines: ShelfLine[]
  grams: number
  rolls: number
  colors: number
  value: number
  /** Grams on the shelf that nothing bought can price. */
  unpricedGrams: number
}

const LINE_LABEL = new Map(FILAMENT_LINES.map(line => [`${line.brand}/${line.material}/${line.type}`, line.label]))

export const lineLabel = (id: string): string => LINE_LABEL.get(id) ?? id

/** What is on hand, by line, worth most first. */
export function shelfValueOf(ledgers: ReadonlyMap<string, ColorLedger>, priceOf: PriceOf): ShelfValue {
  const lines = new Map<string, ShelfLine>()
  const total: ShelfValue = { lines: [], grams: 0, rolls: 0, colors: 0, value: 0, unpricedGrams: 0 }
  for (const ledger of ledgers.values()) {
    if (ledger.rollsOnHand === 0) continue
    const color: ShelfColor = {
      key: ledger.key, grams: ledger.gramsAvailable, rolls: ledger.rollsOnHand,
      value: costOfGrams(ledger.key, ledger.gramsAvailable, priceOf),
    }
    const id = lineOfKey(ledger.key)
    const line = lines.get(id) ?? { id, label: lineLabel(id), colors: [], grams: 0, rolls: 0, value: 0 }
    line.colors.push(color)
    for (const into of [line, total]) {
      into.grams += color.grams
      into.rolls += color.rolls
      into.value += color.value ?? 0
    }
    total.colors += 1
    if (color.value === null) total.unpricedGrams += color.grams
    lines.set(id, line)
  }
  total.lines = [...lines.values()].sort((a, b) => b.value - a.value || b.grams - a.grams)
  for (const line of total.lines) line.colors.sort((a, b) => b.grams - a.grams)
  return total
}

export interface Purchases {
  /** Landed cost of filament delivered, and of filament still on its way. */
  delivered: number
  onTheWay: number
  rolls: number
  /** Average over the rolls that have a price. */
  perKg: number | null
}

export function purchasesOf(orders: readonly FilamentOrder[]): Purchases {
  const arrived = orders.filter(isDelivered)
  const sum = (from: readonly FilamentOrder[]) => from.reduce((total, order) => total + orderSummary(order).filament, 0)
  const rolls = rollsOf(arrived)
  const pricedGrams = rolls.reduce((total, roll) => total + (roll.cost === null ? 0 : roll.grams), 0)
  const delivered = sum(arrived)
  return {
    delivered,
    onTheWay: sum(orders.filter(order => !isDelivered(order))),
    rolls: rolls.length,
    perKg: pricedGrams > 0 ? (delivered / pricedGrams) * 1000 : null,
  }
}

/* ── Prints ────────────────────────────────────────────────────────────── */

export const isCompleted = (print: FilamentPrint): boolean => print.result === 'completed'

export interface Cost { cost: number; grams: number; pricedGrams: number }

export function costOfPrints(prints: readonly FilamentPrint[], priceOf: PriceOf): Cost {
  const total: Cost = { cost: 0, grams: 0, pricedGrams: 0 }
  for (const part of prints.flatMap(print => print.parts)) {
    const cost = costOfGrams(part.key, part.grams, priceOf)
    total.grams += part.grams
    if (cost !== null) {
      total.cost += cost
      total.pricedGrams += part.grams
    }
  }
  return total
}

/** One filament a print reported: a catalogue colour, or the source as it came. */
export interface Ink { id: string; key: string | null; material: string; color: string }

const inkOf = (part: FilamentPrint['parts'][number]): Ink => part.key
  ? { id: part.key, key: part.key, material: part.material, color: part.color }
  : { id: `${part.material} ${part.color}`, key: null, material: part.material, color: part.color }

/** What to paint for an ink: the catalogue's colours, else what was reported. */
export const hexesOfInk = (ink: Ink): readonly string[] =>
  (ink.key && filamentByKey(ink.key)?.hexes) || [ink.color || '#9E9E9E']

export interface ColorUse extends Ink { grams: number; cost: number | null; prints: number }

/** Use per colour across some prints, heaviest first. */
export function colorUseOf(prints: readonly FilamentPrint[], priceOf: PriceOf): ColorUse[] {
  const uses = new Map<string, ColorUse>()
  for (const print of prints) {
    const seen = new Set<string>()
    for (const part of print.parts) {
      if (part.grams <= 0) continue
      const ink = inkOf(part)
      const use = uses.get(ink.id) ?? { ...ink, grams: 0, cost: null, prints: 0 }
      const cost = costOfGrams(part.key, part.grams, priceOf)
      use.grams += part.grams
      if (cost !== null) use.cost = (use.cost ?? 0) + cost
      if (!seen.has(ink.id)) use.prints += 1
      seen.add(ink.id)
      uses.set(ink.id, use)
    }
  }
  return [...uses.values()].sort((a, b) => b.grams - a.grams || a.id.localeCompare(b.id))
}

export interface TypeUse { id: string; label: string; grams: number; cost: number | null; colors: ColorUse[] }

/** The same use by product line; filament in no line goes by its material. */
export function typeUseOf(uses: readonly ColorUse[]): TypeUse[] {
  const types = new Map<string, TypeUse>()
  for (const use of uses) {
    const id = use.key ? lineOfKey(use.key) : `other ${use.material}`
    const type = types.get(id) ?? {
      id, label: use.key ? lineLabel(id) : `Other ${use.material || 'filament'}`, grams: 0, cost: null, colors: [],
    }
    type.grams += use.grams
    if (use.cost !== null) type.cost = (type.cost ?? 0) + use.cost
    type.colors.push(use)
    types.set(id, type)
  }
  return [...types.values()].sort((a, b) => b.grams - a.grams)
}

export interface PricedPrint { print: FilamentPrint; cost: number | null; grams: number; inks: Ink[] }

/** The prints that cost most; by weight when nothing is priced. */
export function costliestPrints(prints: readonly FilamentPrint[], priceOf: PriceOf, limit = 5): PricedPrint[] {
  return prints
    .map(print => {
      const total = costOfPrints([print], priceOf)
      return {
        print, grams: total.grams, cost: total.pricedGrams > 0 ? total.cost : null,
        inks: colorUseOf([print], priceOf),
      }
    })
    .filter(entry => entry.grams > 0)
    .sort((a, b) => (b.cost ?? 0) - (a.cost ?? 0) || b.grams - a.grams)
    .slice(0, limit)
}

/* ── Time ──────────────────────────────────────────────────────────────── */

export type UsageRange = 30 | 90 | 'all'

const startOfDay = (at: Date): Date => new Date(at.getFullYear(), at.getMonth(), at.getDate())
/** Calendar arithmetic, so a day is a day across a clock change. */
const plusDays = (at: Date, days: number): Date => new Date(at.getFullYear(), at.getMonth(), at.getDate() + days)
const startedMs = (print: FilamentPrint): number => (print.startedAt ? Date.parse(print.startedAt) : NaN)

const firstStart = (prints: readonly FilamentPrint[]): number | null => {
  let first = Infinity
  for (const print of prints) {
    const at = startedMs(print)
    if (at < first) first = at
  }
  return Number.isFinite(first) ? first : null
}

const between = (prints: readonly FilamentPrint[], from: Date, to: Date): FilamentPrint[] =>
  prints.filter(print => {
    const at = startedMs(print)
    return at >= from.getTime() && at < to.getTime()
  })

/** Prints started in the range, today included. An undated print is only ever in `all`. */
export function printsInRange(prints: readonly FilamentPrint[], range: UsageRange, now: Date): FilamentPrint[] {
  return range === 'all' ? [...prints] : between(prints, plusDays(now, 1 - range), plusDays(now, 1))
}

/** The range before this one, or null when the history does not reach back over all of it. */
export function printsBeforeRange(
  prints: readonly FilamentPrint[], range: UsageRange, now: Date,
): FilamentPrint[] | null {
  if (range === 'all') return null
  const from = plusDays(now, 1 - 2 * range)
  const first = firstStart(prints)
  if (first === null || first >= plusDays(from, 1).getTime()) return null
  return between(prints, from, plusDays(now, 1 - range))
}

export type BucketUnit = 'day' | 'week' | 'month'
export interface UsageBucket { from: Date; to: Date; uses: ColorUse[] }

/**
 * The range cut into days, weeks or months, whichever draws a readable number
 * of columns. Empty ones are kept: a week with no printing is part of the story.
 */
export function bucketsOf(
  prints: readonly FilamentPrint[], range: UsageRange, priceOf: PriceOf, now: Date,
): { unit: BucketUnit; buckets: UsageBucket[] } {
  const end = plusDays(now, 1)
  const first = range === 'all' ? firstStart(prints) : plusDays(now, 1 - range).getTime()
  if (first === null) return { unit: 'week', buckets: [] }
  const days = Math.round((end.getTime() - startOfDay(new Date(first)).getTime()) / DAY)
  const unit: BucketUnit = days <= 31 ? 'day' : days <= 210 ? 'week' : 'month'
  const edges: Date[] = []
  if (unit === 'month') {
    const start = new Date(first)
    for (let at = new Date(start.getFullYear(), start.getMonth(), 1); at < end;
      at = new Date(at.getFullYear(), at.getMonth() + 1, 1)) edges.push(at)
  } else {
    // Counted back from today, so the last column is a whole week and not
    // whatever part of one has passed.
    const step = unit === 'day' ? 1 : 7
    for (let n = Math.ceil(days / step); n > 0; n--) edges.push(plusDays(end, -n * step))
  }
  return {
    unit,
    buckets: edges.map((from, index) => {
      const to = edges[index + 1] ?? end
      return { from, to, uses: colorUseOf(between(prints, from, to), priceOf) }
    }),
  }
}

export interface FlowPoint { day: Date; bought: number; printed: number }

/** Money bought and money printed, each added up over time. */
export function moneyFlowOf(
  orders: readonly FilamentOrder[], prints: readonly FilamentPrint[], priceOf: PriceOf, now: Date,
): FlowPoint[] {
  const localDay = (iso: string) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)))
  const bought = orders.filter(isDelivered)
    .map(order => ({ at: localDay(order.deliveredAt!).getTime(), amount: orderSummary(order).filament }))
    .filter(entry => entry.amount > 0)
  const printed = prints.filter(print => Number.isFinite(startedMs(print)))
    .map(print => ({ at: startedMs(print), amount: costOfPrints([print], priceOf).cost }))
  if (bought.length === 0) return []
  const all = [...bought, ...printed].map(entry => entry.at)
  const start = startOfDay(new Date(all.reduce((a, b) => Math.min(a, b))))
  const days = Math.max(1, Math.round((startOfDay(now).getTime() - start.getTime()) / DAY))
  const step = Math.ceil(days / 180)
  const byTime = (a: { at: number }, b: { at: number }) => a.at - b.at
  bought.sort(byTime)
  printed.sort(byTime)

  const points: FlowPoint[] = []
  let b = 0, p = 0, boughtSum = 0, printedSum = 0
  for (let n = days % step; n <= days; n += step) {
    const day = plusDays(start, n)
    const until = plusDays(day, 1).getTime()
    for (; b < bought.length && bought[b].at < until; b++) boughtSum += bought[b].amount
    for (; p < printed.length && printed[p].at < until; p++) printedSum += printed[p].amount
    points.push({ day, bought: boughtSum, printed: printedSum })
  }
  return points
}

/** How far back the pace of use is measured. */
export const PACE_DAYS = 60
/** Less history than this is no pace at all. */
const MIN_PACE_DAYS = 14

export interface Runway { key: string; gramsLeft: number; gramsPerWeek: number; weeks: number; onOrder: number }

/**
 * How long each colour lasts at the pace of the last 60 days, shortest first.
 * Every print counts, stopped ones for what they used. One print is an event
 * rather than a pace, so a colour needs two.
 */
export function runwayOf(
  ledgers: ReadonlyMap<string, ColorLedger>, prints: readonly FilamentPrint[], now: Date,
): Runway[] {
  const first = firstStart(prints)
  if (first === null) return []
  const end = plusDays(now, 1)
  const from = new Date(Math.max(plusDays(now, 1 - PACE_DAYS).getTime(), startOfDay(new Date(first)).getTime()))
  const days = Math.round((end.getTime() - from.getTime()) / DAY)
  if (days < MIN_PACE_DAYS) return []
  return colorUseOf(between(prints, from, end), () => null).flatMap(use => {
    const ledger = use.key ? ledgers.get(use.key) : undefined
    if (!ledger || ledger.gramsAvailable <= 0 || use.prints < 2) return []
    const gramsPerWeek = (use.grams / days) * 7
    return [{
      key: ledger.key, gramsLeft: ledger.gramsAvailable, gramsPerWeek,
      weeks: ledger.gramsAvailable / gramsPerWeek, onOrder: ledger.onOrder.length,
    }]
  }).sort((a, b) => a.weeks - b.weeks)
}
