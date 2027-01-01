import { describe, expect, test } from 'vitest'
import { createJobMatcher, titleSimilarity } from './library.ts'
import type { MatchModel } from './library.ts'

const model = (id: string, title: string, filename = `${title}.3mf`): MatchModel => ({
  id, title, files: [{ filename, grams: null, plates: [], profileTitle: null, mtime: null }],
})

describe('createJobMatcher', () => {
  const models = [
    model('a', 'Systainer divider'), model('b', 'Filament holder for Skadis'),
    model('c', 'TPU送料助力模块'), model('d', 'banana banana', '___.stl'),
  ]

  test('scores a title exactly as titleSimilarity does', () => {
    const match = createJobMatcher(models)
    for (const title of ['Systainer dividers', 'skadis filament holder', 'TPU送料', 'banana', 'qqq', '', null]) {
      const best = Math.max(...models.flatMap(m => [m.title, m.files[0].filename]).map(name => titleSimilarity(title, name)))
      expect(match({ title, grams: null, startedAt: null })?.score).toBe(best)
    }
  })

  test('keeps nothing from one job to the next', () => {
    const match = createJobMatcher(models)
    const job = { title: 'Systainer divider', grams: null, startedAt: null }
    const first = match(job)
    match({ title: 'Filament holder', grams: null, startedAt: null })
    expect(match(job)).toEqual(first)
    expect(first).toEqual({ modelId: 'a', score: 1, ambiguous: false })
  })

  test('has no answer without models', () => {
    expect(createJobMatcher([])({ title: 'x', grams: null, startedAt: null })).toBeNull()
  })
})
