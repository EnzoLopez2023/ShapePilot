// Names for the colours EL-ement reports as bare hex codes ("#7D6556FF").
//
// Reuses the Filaments page's matching rules so the two pages never disagree:
// an AMS slot is matched by its product name (sub-brand) and exact colour, a
// print's material by its known filament ID or material and exact colour.
// Anything that does not match exactly stays a hex code -- a guessed name
// would be worse than none.
import { filamentByKey, filamentLineById } from '../../../../lib/contracts/bambuFilaments.ts'
import type { FilamentColor } from '../../../../lib/contracts/bambuFilaments.ts'
import { matchAmsSlot } from '../../../../lib/contracts/filamentStock.ts'
import { matchSource, normalizeColor, normalizeSource } from '../../../../lib/contracts/filamentUsage.ts'

export interface FilamentName {
  /** "PLA Matte – Dark Brown": what a person calls the spool. */
  label: string
  /** "11801 · #7D6556": the maker's code and the reported colour. */
  detail: string
}

function nameOf(color: FilamentColor | null | undefined, reported: string | null | undefined): FilamentName | null {
  if (!color) return null
  const line = filamentLineById(color.line)
  const hex = normalizeColor(reported) || color.hexes[0]
  return {
    label: `${line?.label ?? color.line} – ${color.name}`,
    detail: color.code ? `${color.code} · ${hex}` : hex,
  }
}

/** The catalogue name of an AMS slot's filament, or null when it is not an exact match. */
export const slotFilamentName = (slot: { subBrand: string | null; color: string | null }): FilamentName | null => {
  const key = matchAmsSlot(slot)
  return key ? nameOf(filamentByKey(key), slot.color) : null
}

/** The catalogue name of a filament a print reported, or null when it is not an exact match. */
export const jobFilamentName = (material: {
  material?: string | null; filamentId?: string | null; color?: string | null
}): FilamentName | null => nameOf(matchSource(normalizeSource(material)), material.color)
