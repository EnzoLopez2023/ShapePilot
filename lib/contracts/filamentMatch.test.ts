// Naming the filaments a 3MF asks for, and finding them -- or the nearest
// thing to them -- on the shelf. The presets and colours are ones real saved
// projects carry; the Yankees chain is #FEFEFE and #0C2342 in PLA Basic.
import assert from 'node:assert/strict'
import { describe, test } from 'vitest'
import { colorDifference, deltaE2000, describeColor } from './colorDifference.ts'
import { checkFilament, holdingsOf, identifyFilament } from './filamentMatch.ts'
import { ledgerOf } from './filamentOrders.ts'
import type { FilamentOrder } from './filamentOrders.ts'
import type { AmsStock, LoadedSlot } from './filamentStock.ts'

const BLACK = 'bambu-lab/pla/basic/black-10101'
const CHARCOAL = 'bambu-lab/pla/matte/charcoal-11101'
const DARK_BLUE = 'bambu-lab/pla/matte/dark-blue-11602'
const JADE = 'bambu-lab/pla/basic/jade-white-10100'

const want = (profile: string | null, color: string | null, type = 'PLA') =>
  identifyFilament({ type, color, profile })

const order = (key: string, quantity = 1, delivered = true): FilamentOrder => ({
  id: `${key}-${delivered}`, createdAt: '', invoice: null, source: 'manual', orderNumber: null,
  orderedAt: '2026-12-01', deliveredAt: delivered ? '2026-12-03' : null, currency: 'USD',
  orderDiscount: 0, credit: 0, shipping: 0, grandTotal: null, note: null,
  lines: [{
    key, variant: 'spool', description: key, sku: null, quantity, gramsPerUnit: 1000,
    unitPrice: 20, discount: 0, tax: 0,
  } as FilamentOrder['lines'][number]],
})

const slot = (slotId: string, key: string | null, extra: Partial<LoadedSlot> = {}): LoadedSlot => ({
  amsId: '0', slotId, key, material: 'PLA', subBrand: null, color: '#000000', remainingPercent: 64, ...extra,
})
const ams = (...slots: LoadedSlot[]): AmsStock => ({ receivedAt: '2026-12-30T12:00:00Z', slots })

const check = (wanted: ReturnType<typeof want>, orders: FilamentOrder[], loaded: AmsStock | null = null) =>
  checkFilament(wanted, holdingsOf(ledgerOf(orders, new Map()), loaded))

describe('colour difference', () => {
  test('matches the published CIEDE2000 reference pairs', () => {
    const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-4, `${a} is not ${b}`)
    close(deltaE2000([50, 2.6772, -79.7751], [50, 0, -82.7485]), 2.0425)
    close(deltaE2000([50, 2.5, 0], [73, 25, -18]), 27.1492)
    close(deltaE2000([2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514]), 0.9082)
    close(deltaE2000([90.8027, -2.0831, 1.441], [91.1528, -1.6435, 0.0447]), 1.4441)
    assert.equal(colorDifference('#123456', '#123456'), 0)
  })

  test('describes a colour in plain words', () => {
    assert.deepEqual(['#FFFFFF', '#161616', '#898989', '#113B75', '#0ACC38', '#7C4B00', '#FFFF00'].map(describeColor),
      ['White', 'Black', 'Gray', 'Dark blue', 'Green', 'Brown', 'Yellow'])
  })
})

describe('naming what a file asks for', () => {
  test('the preset names the product, whatever printer or note follows it', () => {
    for (const [profile, product] of [
      ['Bambu PLA Basic @BBL X2D 0.4 nozzle', 'PLA Basic'],
      ['Bambu PLA Matte (Lüfter aus)', 'PLA Matte'],
      ['++ Bambu PLA Matte Calibrado P1S', 'PLA Matte'],
      ['Bambu PLA Basic Gradient @BBL X1C', 'PLA Basic Gradient'],
      ['Bambu PLA Silk+ @BBL A1', 'PLA Silk+'],
      ['Bambu PETG HF @BBL X1C', 'PETG HF'],
    ]) assert.equal(want(profile, '#000000').product, product)
  })

  test('another product is named as it is, and never taken for a Bambu line', () => {
    for (const [profile, product] of [
      ['SUNLU PLA Matte @BBL X1C', 'SUNLU PLA Matte'],
      ['Bambu PLA Silk @BBL A1', 'Bambu PLA Silk'],
      ['Bambu ABS-GF @BBL X1C', 'Bambu ABS-GF'],
      ['Generic PLA', 'Generic PLA'],
    ]) {
      const wanted = want(profile, '#000000')
      assert.equal(wanted.product, product)
      assert.equal(wanted.line, null)
    }
    assert.equal(want(null, '#FF0000').product, 'PLA')
    assert.equal(want(null, null, '').product, 'Unknown filament')
  })

  test('a colour a shade off is still the colour, and near-black is black', () => {
    assert.equal(want('Bambu PLA Basic', '#FEFEFE').color?.key, JADE)
    assert.equal(want('Bambu PLA Basic', '#161616').color?.key, BLACK)
    assert.equal(want('Bambu PLA Basic', '#0A2989FF').color?.code, '10601')
    // Clear is reported as black at no opacity.
    assert.equal(want('Bambu PETG Translucent', '#00000000', 'PETG').color?.name, 'Clear')
  })

  test('a colour the line does not sell is still named, but matched to nothing', () => {
    const navy = want('Bambu PLA Basic @BBL X2D 0.4 nozzle', '#0C2342')
    assert.equal(navy.color, null)
    assert.equal(navy.colorName, 'Navy Blue')
    assert.equal(navy.hex, '#0C2342')
  })
})

describe('checking it against the shelf', () => {
  const black = want('Bambu PLA Basic', '#000000')

  test('loaded, on the shelf, on order and missing', () => {
    const loaded = check(black, [order(BLACK, 3)], ams(slot('1', BLACK)))
    assert.equal(loaded.availability, 'loaded')
    assert.equal(loaded.holding?.spares, 2)
    assert.equal(check(black, [order(BLACK)]).availability, 'shelf')
    assert.equal(check(black, [order(BLACK, 1, false)]).availability, 'ordered')
    assert.equal(check(black, []).availability, 'missing')
    assert.equal(check(black, []).suggestion, null)
  })

  test('a rolled-over code counts as the same filament', () => {
    const blue = want('Bambu PLA Basic', '#0A2989')
    assert.equal(check(blue, [order('bambu-lab/pla/basic/blue-10600')]).availability, 'shelf')
  })

  test('missing PLA Basic Black suggests the PLA Matte Charcoal that is on hand', () => {
    const { availability, suggestion } = check(black, [order(CHARCOAL), order(DARK_BLUE), order(JADE)])
    assert.equal(availability, 'missing')
    assert.equal(suggestion?.holding.key, CHARCOAL)
    assert.equal(suggestion?.availability, 'shelf')
    assert.equal(suggestion?.closeness, 'same')
  })

  test('a colour nobody sells suggests the nearest on hand', () => {
    const { suggestion } = check(want('Bambu PLA Basic', '#0C2342'), [order(DARK_BLUE), order(CHARCOAL), order(JADE)])
    assert.equal(suggestion?.holding.key, DARK_BLUE)
    assert.equal(suggestion?.closeness, 'close')
  })

  test('only suggests what can be printed now, in the same material, and near enough', () => {
    assert.equal(check(black, [order(CHARCOAL, 1, false)]).suggestion, null)
    assert.equal(check(black, [order('bambu-lab/petg/hf/black-33102')]).suggestion, null)
    assert.equal(check(black, [order(JADE)]).suggestion, null)
    assert.equal(check(black, [order('bambu-lab/pla/silk-multi-color/velvet-eclipse-13905')]).suggestion, null)
    // Nothing to stand in for when the real one is here.
    assert.equal(check(black, [order(BLACK), order(CHARCOAL)]).suggestion, null)
    // On its way is not on hand, so a stand-in is still worth naming.
    assert.equal(check(black, [order(BLACK, 1, false), order(CHARCOAL)]).suggestion?.holding.key, CHARCOAL)
  })

  test('another maker\'s spool in the AMS can be the one suggested', () => {
    const { suggestion } = check(want('Generic ABS @BBL X2D', '#161616', 'ABS'), [],
      ams(slot('2', null, { material: 'ABS', color: '#161616' })))
    assert.equal(suggestion?.holding.product, 'ABS')
    assert.equal(suggestion?.availability, 'loaded')
    assert.equal(suggestion?.closeness, 'same')
  })
})
