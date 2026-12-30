// @vitest-environment jsdom
//
// The Filaments card on a Library model: the names come from the file, the
// rest from the shelf as it is now, and Refresh reads the shelf again.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ModelFilaments } from '../../src/features/library/components/ModelFilaments.tsx'
import type { FilamentOrder } from '../../lib/contracts/filamentOrders.ts'

const CHAIN = [
  { type: 'PLA', color: '#FEFEFE', profile: 'Bambu PLA Basic @BBL X2D 0.4 nozzle' },
  { type: 'PLA', color: '#000000', profile: 'Bambu PLA Basic @BBL X2D 0.4 nozzle' },
]

const order = (key: string): FilamentOrder => ({
  id: key, createdAt: '', invoice: null, source: 'manual', orderNumber: null,
  orderedAt: '2026-12-01', deliveredAt: '2026-12-03', currency: 'USD',
  orderDiscount: 0, credit: 0, shipping: 0, grandTotal: null, note: null,
  lines: [{
    key, variant: 'spool', description: key, sku: null, quantity: 1, gramsPerUnit: 1000,
    unitPrice: 20, discount: 0, tax: 0,
  } as FilamentOrder['lines'][number]],
})

let orders: FilamentOrder[] = []
let ordersFail = false
let usageStatus = 200
let methods: string[] = []

beforeEach(() => {
  orders = [order('bambu-lab/pla/matte/charcoal-11101')]
  ordersFail = false
  usageStatus = 200
  methods = []
  vi.stubGlobal('fetch', vi.fn(async (url: unknown, init?: RequestInit) => {
    methods.push(init?.method ?? 'GET')
    if (String(url).endsWith('/filaments/orders')) {
      return ordersFail
        ? Response.json({ error: { code: 'internal', message: 'Down' } }, { status: 500 })
        : Response.json({ orders, adjustments: [] })
    }
    if (usageStatus !== 200) return Response.json({ error: { code: 'x', message: 'x' } }, { status: usageStatus })
    return Response.json({
      colors: [], unmatched: [], untracked: [], mappings: [],
      coverage: { prints: 0, since: null, grams: 0, unweighedEntries: 0 },
      ams: {
        receivedAt: '2026-12-30T12:00:00Z',
        slots: [{
          amsId: '0', slotId: '1', key: 'bambu-lab/pla/basic/jade-white-10100', material: 'PLA',
          subBrand: 'PLA Basic', color: '#FFFFFF', remainingPercent: 64,
        }],
      },
    })
  }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

test('names each filament in full, says where it is, and suggests a stand-in for a missing one', async () => {
  render(<ModelFilaments filaments={CHAIN} />)
  expect(screen.getByText('PLA Basic · Jade White')).toBeTruthy()
  expect(screen.getByText('PLA Basic · Black')).toBeTruthy()
  expect(await screen.findByText('In the AMS · A2 · 64%')).toBeTruthy()
  expect(screen.getByText('Missing')).toBeTruthy()
  expect(screen.getByText('PLA Matte Charcoal')).toBeTruthy()
})

test('Refresh reads the shelf again, and only reads', async () => {
  const user = userEvent.setup()
  render(<ModelFilaments filaments={CHAIN} />)
  await screen.findByText('Missing')
  orders = [...orders, order('bambu-lab/pla/basic/black-10101')]
  await user.click(screen.getByRole('button', { name: 'Refresh' }))
  expect(await screen.findByText('On the shelf · 1 roll')).toBeTruthy()
  expect(screen.queryByText('Missing')).toBeNull()
  expect(screen.queryByText('PLA Matte Charcoal')).toBeNull()
  expect(new Set(methods)).toEqual(new Set(['GET']))
})

test('a failed refresh keeps the last answer and says so', async () => {
  const user = userEvent.setup()
  render(<ModelFilaments filaments={CHAIN} />)
  await screen.findByText('Missing')
  ordersFail = true
  await user.click(screen.getByRole('button', { name: 'Refresh' }))
  expect((await screen.findByRole('alert')).textContent).toContain('from the last check')
  expect(screen.getByText('Missing')).toBeTruthy()
})

test('says when the AMS could not be read rather than calling a spool missing in silence', async () => {
  usageStatus = 500
  render(<ModelFilaments filaments={CHAIN} />)
  expect((await screen.findByRole('alert')).textContent).toContain('AMS')
})
