import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'vitest'
import { placeCard } from './placeCard.ts'
import { TOUR_IDS, TOURS, stepsFor, toursFor } from './tours.ts'

const sources = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter(path => path.endsWith('.tsx') && !path.startsWith('tour/Tour.'))
  .map(path => readFileSync(join('src', path), 'utf8'))
  .join('\n')

describe('tours', () => {
  test('every mark and label a step points at is still in a page', () => {
    for (const { target, title } of TOUR_IDS.flatMap(id => TOURS[id].steps)) {
      for (const [, name, value] of (target ?? '').matchAll(/\[(data-tour|aria-label|aria-labelledby)="([^"]+)"\]/g)) {
        assert.ok(new RegExp(`${name}\\W{1,3}[^\\n]*${value}`).test(sources), `"${title}" points at ${name}="${value}", which no page has`)
      }
    }
  })

  test('the full tour covers all five sections, and the short ones start on their own page', () => {
    for (const id of TOUR_IDS.filter(id => id !== 'app')) {
      assert.ok(TOURS[id].steps[0].route, id)
      for (const step of TOURS[id].steps) assert.ok(TOURS.app.steps.includes(step), step.title)
    }
  })

  test('outside the demo, nothing about sample data is left', () => {
    assert.ok(toursFor(false).includes('app'))
    for (const id of toursFor(false)) {
      assert.equal(stepsFor(id, false).some(step => step.demoOnly || step.route?.includes('demo-')), false)
    }
  })
})

describe('placeCard', () => {
  const view = { vw: 1200, vh: 800 }
  const size = { w: 380, h: 220 }
  test.each([
    ['below', { left: 300, top: 40, right: 500, bottom: 90 }],
    ['above', { left: 300, top: 600, right: 500, bottom: 790 }],
    ['right', { left: 0, top: 0, right: 240, bottom: 800 }],
    ['left', { left: 900, top: 0, right: 1200, bottom: 800 }],
    ['over a target that fills the screen', { left: 0, top: 0, right: 1200, bottom: 800 }],
  ])('stays on screen: %s', (_where, rect) => {
    const { left, top } = placeCard(rect, size, view, false) as { left: number; top: number }
    assert.ok(left >= 0 && left + size.w <= view.vw && top >= 0 && top + size.h <= view.vh)
  })
})
