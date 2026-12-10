import assert from 'node:assert/strict'
import { test } from 'vitest'
import { jobFilamentName, slotFilamentName } from './filamentNames.ts'

test('an AMS slot is named by its product line and exact colour', () => {
  assert.deepEqual(slotFilamentName({ subBrand: 'PLA Matte', color: '7D6556FF' }),
    { label: 'PLA Matte – Dark Brown', detail: '11801 · #7D6556' })
  assert.equal(slotFilamentName({ subBrand: 'PLA Basic', color: '#6F5034FF' })?.label, 'PLA Basic – Cocoa Brown')
})

test('a colour the line does not sell stays unnamed', () => {
  assert.equal(slotFilamentName({ subBrand: 'PLA Matte', color: '#123456FF' }), null)
  assert.equal(slotFilamentName({ subBrand: null, color: '#7D6556FF' }), null)
})

test('a print is named by its filament ID and colour', () => {
  assert.equal(jobFilamentName({ material: 'PLA', filamentId: 'GFA01', color: '#7D6556FF' })?.label,
    'PLA Matte – Dark Brown')
})
