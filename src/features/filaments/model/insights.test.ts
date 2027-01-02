import assert from 'node:assert/strict'
import { describe, test } from 'vitest'
import { ledgerOf, priceBookOf } from '../../../../lib/contracts/filamentOrders.ts'
import type { FilamentOrder } from '../../../../lib/contracts/filamentOrders.ts'
import type { FilamentPrint } from '../../../../lib/contracts/filamentUsage.ts'
import {
  bucketsOf, colorUseOf, costOfPrints, costliestPrints, moneyFlowOf, printsBeforeRange, printsInRange, purchasesOf,
  runwayOf, shelfValueOf, soleCurrency, typeUseOf,
} from './insights.ts'

const JADE = 'bambu-lab/pla/basic/jade-white-10100'
const BLACK = 'bambu-lab/pla/basic/black-10101'
const IVORY = 'bambu-lab/pla/matte/ivory-white-11100'

// Local noon throughout, so no case depends on the machine's time zone.
const NOW = new Date(2026, 11, 31, 12)
const ago = (days: number) => new Date(2026, 11, 31 - days, 12).toISOString()
const dayOf = (days: number) => {
  const at = new Date(2026, 11, 31 - days)
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`
}

const print = (days: number | null, parts: [string | null, number][], result: FilamentPrint['result'] = 'completed'): FilamentPrint => ({
  title: `print ${days}`, startedAt: days === null ? null : ago(days), result,
  parts: parts.map(([key, grams]) => ({ key, grams, material: 'PLA', color: '#123456' })),
})

let nextId = 0
const order = (days: number, lines: [string, number, number | null][], extra: Partial<FilamentOrder> = {}): FilamentOrder => ({
  id: `o${++nextId}`, createdAt: '', invoice: null, source: 'manual', orderNumber: null, orderedAt: dayOf(days),
  deliveredAt: dayOf(days), currency: 'USD', orderDiscount: 0, credit: 0, shipping: 0, grandTotal: null, note: null,
  lines: lines.map(([key, quantity, unitPrice]) => ({
    key, description: key, sku: null, variant: 'spool', gramsPerUnit: 1000, quantity, unitPrice, discount: 0, tax: 0,
  })),
  ...extra,
})

describe('the shelf', () => {
  const orders = [order(60, [[JADE, 2, 20], [IVORY, 1, 30]]), order(50, [[BLACK, 1, null]])]
  const ledgers = ledgerOf(orders, new Map([[JADE, 500]]))

  test('is worth the grams left, at what each colour cost', () => {
    const shelf = shelfValueOf(ledgers, priceBookOf(orders))
    // Jade 1,500 g at 20, Ivory 1,000 g at 30, and the gift Black at its line's 20.
    assert.equal(shelf.value, 80)
    assert.equal(shelf.grams, 3500)
    assert.equal(shelf.rolls, 4)
    assert.equal(shelf.colors, 3)
    assert.deepEqual(shelf.lines.map(line => [line.label, line.value, line.rolls]), [['PLA Basic', 50, 3], ['PLA Matte', 30, 1]])
  })

  test('grams nothing can price are counted apart', () => {
    const gift = [order(50, [[BLACK, 1, null]])]
    const shelf = shelfValueOf(ledgerOf(gift, new Map()), priceBookOf(gift))
    assert.equal(shelf.value, 0)
    assert.equal(shelf.unpricedGrams, 1000)
  })

  test('what is on the way is money spent, and not yet filament bought', () => {
    const bought = purchasesOf([...orders, order(1, [[JADE, 1, 18]], { deliveredAt: null })])
    assert.deepEqual(bought, { delivered: 70, onTheWay: 18, rolls: 4, perKg: (70 / 3000) * 1000 })
  })

  test('two currencies make no total', () => {
    assert.deepEqual(soleCurrency(orders), { currency: 'USD', mixed: false })
    assert.deepEqual(soleCurrency([...orders, order(1, [[JADE, 1, 18]], { currency: 'EUR' })]), { currency: null, mixed: true })
    assert.deepEqual(soleCurrency([]), { currency: null, mixed: false })
  })
})

describe('what prints used', () => {
  const priceOf = priceBookOf([order(90, [[JADE, 1, 20], [IVORY, 1, 30]])])
  const prints = [
    print(1, [[JADE, 100], [IVORY, 100]]),
    print(2, [[JADE, 50], [JADE, 50]]),
    print(3, [[null, 400]]),
  ]

  test('unpriced grams are in the weight and out of the cost', () => {
    assert.deepEqual(costOfPrints(prints, priceOf), { cost: 7, grams: 700, pricedGrams: 300 })
  })

  test('a print counts once for a colour, however many slots it used', () => {
    const uses = colorUseOf(prints, priceOf)
    assert.deepEqual(uses.map(use => [use.key, use.grams, use.cost, use.prints]), [
      [null, 400, null, 1], [JADE, 200, 4, 2], [IVORY, 100, 3, 1],
    ])
    assert.deepEqual(typeUseOf(uses).map(type => [type.label, type.grams]),
      [['Other PLA', 400], ['PLA Basic', 200], ['PLA Matte', 100]])
  })

  test('the costliest come first, and the unpriced last', () => {
    assert.deepEqual(costliestPrints(prints, priceOf).map(entry => entry.cost), [5, 2, null])
  })
})

describe('ranges and columns', () => {
  const prints = [print(0, [[JADE, 1]]), print(29, [[JADE, 2]]), print(30, [[JADE, 4]]), print(59, [[JADE, 8]]), print(null, [[JADE, 16]])]
  const grams = (from: readonly FilamentPrint[]) => costOfPrints(from, () => null).grams

  test('30 days is today and the 29 before it', () => {
    assert.equal(grams(printsInRange(prints, 30, NOW)), 3)
    assert.equal(grams(printsInRange(prints, 'all', NOW)), 31)
  })

  test('compares only with a period the history covers', () => {
    assert.equal(grams(printsBeforeRange(prints, 30, NOW)!), 12)
    assert.equal(printsBeforeRange(prints, 90, NOW), null)
    assert.equal(printsBeforeRange(prints, 'all', NOW), null)
  })

  test('columns cover the whole range, empty days included, and lose no dated gram', () => {
    for (const [range, unit, count, total] of [[30, 'day', 30, 3], [90, 'week', 13, 15], ['all', 'week', 9, 15]] as const) {
      const made = bucketsOf(prints, range, () => null, NOW)
      assert.equal(made.unit, unit)
      assert.equal(made.buckets.length, count)
      assert.equal(made.buckets.flatMap(bucket => bucket.uses).reduce((sum, use) => sum + use.grams, 0), total)
    }
    assert.equal(bucketsOf([print(400, [[JADE, 1]])], 'all', () => null, NOW).unit, 'month')
    assert.deepEqual(bucketsOf([], 'all', () => null, NOW).buckets, [])
  })
})

test('bought and printed each add up to their totals by today', () => {
  const orders = [order(40, [[JADE, 2, 20]]), order(10, [[IVORY, 1, 30]]), order(1, [[IVORY, 1, 30]], { deliveredAt: null })]
  const flow = moneyFlowOf(orders, [print(45, [[JADE, 100]]), print(5, [[IVORY, 500]])], priceBookOf(orders), NOW)
  assert.deepEqual([flow[0].bought, flow[0].printed], [0, 2])
  assert.deepEqual([flow.at(-1)!.bought, flow.at(-1)!.printed], [70, 17])
  const long = moneyFlowOf([order(900, [[JADE, 1, 20]])], [], () => null, NOW)
  assert.ok(long.length <= 181)
  assert.equal(long.at(-1)!.bought, 20, 'a thinned line still ends on today')
})

describe('running out', () => {
  const orders = [order(100, [[JADE, 1, 20], [BLACK, 3, 20], [IVORY, 1, 30]])]
  const prints = [
    print(50, [[JADE, 300]]), print(5, [[JADE, 300]], 'failed_or_aborted'),
    print(40, [[BLACK, 300]]), print(3, [[BLACK, 300]]),
    print(8, [[IVORY, 900]]), print(90, [[IVORY, 1]]),
  ]
  const ledgers = ledgerOf(orders, new Map([[JADE, 600], [BLACK, 600], [IVORY, 901]]))

  test('shortest first, and one print is no pace', () => {
    const runway = runwayOf(ledgers, prints, NOW)
    assert.deepEqual(runway.map(entry => entry.key), [JADE, BLACK])
    // 600 g over 60 days is 70 g a week, and 400 g are left.
    assert.equal(Math.round(runway[0].gramsPerWeek), 70)
    assert.equal(runway[0].weeks.toFixed(2), (400 / 70).toFixed(2))
  })

  test('a fortnight of history is the least that makes a pace', () => {
    assert.deepEqual(runwayOf(ledgers, [print(3, [[BLACK, 300]]), print(2, [[BLACK, 300]])], NOW), [])
  })
})
