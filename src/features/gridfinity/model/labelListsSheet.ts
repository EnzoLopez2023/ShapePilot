import { writeXlsx } from '../../../export/xlsx.ts'
import type { LabelList } from './types.ts'

type Lists = readonly Pick<LabelList, 'name' | 'items'>[]

/** A header row, then a row per label with the list it belongs to in the first column. */
export const labelListRows = (lists: Lists): string[][] => [
  ['List', 'Label'],
  ...lists.flatMap(list => list.items.map(label => [list.name, label])),
]

/** Every list's labels as one Excel workbook. */
export const labelListsWorkbook = (lists: Lists) => writeXlsx(labelListRows(lists), 'Label lists')
