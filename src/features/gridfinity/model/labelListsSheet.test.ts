import { describe, expect, it } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import { labelListRows, labelListsWorkbook } from './labelListsSheet.ts'

const lists = [
  { name: 'M3 bolts, nuts', items: ['M3 × 6', 'M3 × 8'] },
  { name: 'M4', items: ['M4 "nyloc" nut'] },
]

describe('label lists sheet', () => {
  it('puts every list in one sheet, a row per label with its list name', () => {
    expect(labelListRows(lists)).toEqual([
      ['List', 'Label'],
      ['M3 bolts, nuts', 'M3 × 6'],
      ['M3 bolts, nuts', 'M3 × 8'],
      ['M4', 'M4 "nyloc" nut'],
    ])
  })

  it('still writes the header when there are no labels', () => {
    expect(labelListRows([])).toEqual([['List', 'Label']])
  })

  it('is a workbook whose sheet holds the labels', () => {
    const parts = unzipSync(new Uint8Array(labelListsWorkbook(lists)))
    expect(strFromU8(parts['xl/workbook.xml']!)).toContain('name="Label lists"')
    const sheet = strFromU8(parts['xl/worksheets/sheet1.xml']!)
    expect(sheet).toContain('M3 bolts, nuts')
    expect(sheet).toContain('M4 &quot;nyloc&quot; nut')
  })
})
