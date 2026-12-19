import { describe, expect, it } from 'vitest'
import { labelListsCsv } from './labelListsCsv.ts'

describe('label lists CSV', () => {
  it('puts every list in one file, a row per label with its list name', () => {
    const csv = labelListsCsv([
      { name: 'M3 bolts, nuts', items: ['M3 × 6', 'M3 × 8'] },
      { name: 'M4', items: ['M4 "nyloc" nut'] },
    ])
    expect(csv).toBe(
      '﻿List,Label\r\n'
      + '"M3 bolts, nuts",M3 × 6\r\n'
      + '"M3 bolts, nuts",M3 × 8\r\n'
      + 'M4,"M4 ""nyloc"" nut"\r\n',
    )
  })

  it('still writes the header when there are no labels', () => {
    expect(labelListsCsv([])).toBe('﻿List,Label\r\n')
  })
})
