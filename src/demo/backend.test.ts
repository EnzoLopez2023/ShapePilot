// The demo's data has to hold together: one invented print history feeds the
// filaments, the library and the maintenance page, and the tour's copy says
// what each of them shows.
import assert from 'node:assert/strict'
import { describe, test } from 'vitest'
import { filamentByKey } from '../../lib/contracts/bambuFilaments.ts'
import { checkFilament, holdingsOf, identifyFilament } from '../../lib/contracts/filamentMatch.ts'
import { ledgerOf } from '../../lib/contracts/filamentOrders.ts'
import type { FilamentOrder } from '../../lib/contracts/filamentOrders.ts'
import { stockOf } from '../../lib/contracts/filamentStock.ts'
import type { FilamentUsageReport } from '../../lib/contracts/filamentUsage.ts'
import type { GridfinityBaseplateParams } from '../../lib/contracts/gridfinity.ts'
import type { LibraryModelDetail, LibraryModelPage, LibraryOverview } from '../../lib/contracts/library.ts'
import { planBaseplate } from '../features/gridfinity/geometry/baseplate.ts'
import { resolveLayout } from '../features/gridfinity/model/layout.ts'
import type { LayoutBin } from '../features/gridfinity/model/layout.ts'
import type { GridfinityRecord } from '../features/gridfinity/model/types.ts'
import { attentionOf, scheduleFor, todayLocal } from '../features/maintenance/model/schedule.ts'
import type { MaintenanceRecord } from '../features/maintenance/service.ts'
import { ApiRequestError } from '../services/errors.ts'
import { answerDemo } from './backend.ts'
import { COLORS } from './samples/jobs.ts'
import { DEMO_BIN_ID, DEMO_MODEL_ID, DEMO_PLATE_ID } from './ids.ts'

const get = <T>(path: string) => answerDemo(path) as T

describe('filaments', () => {
  const book = get<{ orders: FilamentOrder[]; adjustments: [] }>('/filaments/orders')
  const usage = get<FilamentUsageReport>('/filaments/usage')
  const ledgers = ledgerOf(book.orders, new Map(usage.colors.map(c => [c.key, c.grams])), book.adjustments)
  const stock = new Map(stockOf(usage.ams ?? null, key => ledgers.get(key)?.rollsOnHand ?? 0,
    key => ledgers.get(key), key => ledgers.get(key)?.onOrder.length ?? 0).map(s => [s.key, s]))

  test('every colour is in the catalogue', () => {
    for (const key of Object.values(COLORS)) assert.ok(filamentByKey(key), key)
  })

  test('one colour to reorder, one on its way, one with a spare', () => {
    assert.equal(stock.get(COLORS.jade)?.status, 'reorder')
    assert.equal(stock.get(COLORS.pumpkin)?.status, 'ordered')
    assert.equal(stock.get(COLORS.black)?.status, 'covered')
    assert.deepEqual([...stock.values()].filter(s => s.status === 'reorder').map(s => s.key), [COLORS.jade])
  })

  test('what was printed agrees with what the AMS says is left', () => {
    for (const { key, lowestPercent } of stock.values()) {
      const used = usage.colors.find(c => c.key === key)?.grams ?? 0
      assert.ok(Math.abs((1000 - (used % 1000)) / 10 - (lowestPercent ?? 0)) <= 1, `${key}: ${used} g used, ${lowestPercent}% left`)
    }
  })

  test('no print is left without a colour', () => {
    const used = usage.colors.reduce((sum, c) => sum + c.grams, 0)
    assert.ok(used > 0)
    assert.equal(usage.colors.some(c => !filamentByKey(c.key)), false)
  })

  test('the model the tour opens has a loaded, an ordered and a missing filament', () => {
    const model = get<LibraryModelDetail>(`/library/models/${DEMO_MODEL_ID}`)
    const holdings = holdingsOf(ledgers, usage.ams ?? null)
    const checks = model.files.flatMap(f => f.filaments ?? []).map(f => checkFilament(identifyFilament(f), holdings))
    const found = checks.map(c => c.availability)
    assert.ok(found.includes('loaded') && found.includes('ordered') && found.includes('missing'), found.join())
    assert.ok(checks.find(c => c.availability === 'missing')?.suggestion)
  })
})

describe('gridfinity', () => {
  const designs = get<GridfinityRecord[]>('/gridfinity/designs')

  test('the planned case has nothing wrong with it', () => {
    const plate = designs.find(d => d.id === DEMO_PLATE_ID)
    assert.ok(plate)
    const params = plate.params as unknown as GridfinityBaseplateParams
    const plan = planBaseplate(params)
    assert.ok(!plan.problem, String(plan.problem))
    const bins = new Map(designs.filter(d => d.kind === 'bin').map(d => [d.id, d as unknown as LayoutBin]))
    const stacks = resolveLayout(params, plan, bins)
    assert.ok(stacks.length > 0)
    assert.deepEqual(stacks.flatMap(s => s.problems), [])
  })

  test('the tour can open its two designs', () => {
    assert.equal(get<GridfinityRecord>(`/gridfinity/designs/${DEMO_BIN_ID}`).kind, 'bin')
    assert.equal(get<GridfinityRecord>(`/gridfinity/designs/${DEMO_PLATE_ID}`).kind, 'baseplate')
  })
})

describe('library', () => {
  const all = get<LibraryModelPage>('/library/models')

  test('lists, counts and filters agree', () => {
    const overview = get<LibraryOverview>('/library/overview')
    assert.equal(Object.values(overview.byStatus).reduce((a, b) => a + (b ?? 0), 0), all.total)
    assert.equal(get<LibraryModelPage>('/library/models?status=inbox').total, overview.byStatus.inbox)
    assert.ok(get<LibraryModelPage>('/library/models?q=drill').total >= 2)
    assert.equal(get<{ ids: string[] }>('/library/model-ids').ids.length, all.total)
    assert.equal(overview.suggestions, 2)
    assert.equal(overview.duplicateGroups, 1)
  })

  test('every model opens and has a drawn thumbnail', async () => {
    for (const { id, title, thumbHash } of all.items) {
      assert.equal(get<LibraryModelDetail>(`/library/models/${id}`).title, title)
      const svg = await get<Blob>(`/library/thumbs/${thumbHash}`).text()
      assert.match(svg, /^<svg /)
      assert.doesNotMatch(svg, /NaN|undefined/)
    }
  })

  test('a model marked printed has a print, and one that is not has none', () => {
    for (const row of all.items) assert.equal(row.printedCount > 0, row.status === 'printed', row.title)
  })
})

test('maintenance has something overdue and something coming up', () => {
  const { profile, events } = get<MaintenanceRecord>('/maintenance')
  const due = attentionOf(scheduleFor(profile!, events, todayLocal())).map(s => s.daysUntilDue ?? 0)
  assert.ok(due.some(days => days < 0), due.join())
  assert.ok(due.some(days => days >= 0), due.join())
  assert.ok(due.length <= 6, `${due.length} jobs at once is a neglected printer, not a demo`)
})

test('anything else is a 404, and an answer is a fresh copy', () => {
  assert.throws(() => answerDemo('/admin/users'), (e: unknown) => e instanceof ApiRequestError && e.status === 404)
  assert.throws(() => answerDemo('/keycap-trays/constructor'), ApiRequestError)
  const first = get<GridfinityRecord[]>('/gridfinity/designs')
  first[0].name = 'changed'
  assert.notEqual(get<GridfinityRecord[]>('/gridfinity/designs')[0].name, 'changed')
})
