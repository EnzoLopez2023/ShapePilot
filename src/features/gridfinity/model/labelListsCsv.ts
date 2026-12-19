import { writeCsv } from '../../../export/xlsx.ts'
import type { LabelList } from './types.ts'

/** Every list's labels as one CSV: a row per label, the list it belongs to in the first column. */
export function labelListsCsv(lists: readonly Pick<LabelList, 'name' | 'items'>[]): string {
  return writeCsv([
    ['List', 'Label'],
    ...lists.flatMap(list => list.items.map(label => [list.name, label])),
  ])
}
