// What filament a saved 3MF asks for, and whether it is on hand.
//
// A project file says it three ways: a material ("PLA"), the slicer preset it
// was set up with ("Bambu PLA Basic @BBL X2D 0.4 nozzle") and a colour. The
// preset names the product line. The colour is whatever its designer picked in
// the slicer -- a real Bambu hex, one a shade off (#FEFEFE for Jade White), or
// one nobody sells -- so it is compared by eye-distance and not by equality.
//
// Nothing here is ever stored: it is worked out again from the current orders
// and AMS each time, which is why a model saved months ago can be right today.
// A suggestion is only that. It changes neither the model nor the inventory.
import {
  FILAMENT_CATALOG, FILAMENT_LINES, filamentByKey, filamentLineById, filamentsOfLine,
} from './bambuFilaments.ts'
import type { FilamentColor } from './bambuFilaments.ts'
import { colorDifference, describeColor } from './colorDifference.ts'
import type { ColorLedger } from './filamentOrders.ts'
import { stockOf } from './filamentStock.ts'
import type { AmsStock, LoadedSlot } from './filamentStock.ts'
import { normalizeColor, reportedHex } from './filamentUsage.ts'

/** Below this two colours are the same one, as far as anybody can see. */
export const SAME_COLOR = 2.5
/**
 * The same, for a near-black. Designers reach for #161616 so a preview shows its
 * edges, and nobody means anything but black by it.
 */
export const SAME_BLACK = 6
/** Below this a stand-in is a close one. */
export const CLOSE_COLOR = 10
/** Past this a colour is not a stand-in at all, and none is suggested. */
export const FURTHEST_COLOR = 20

export interface WantedFilament {
  /** The product: "PLA Basic", "Generic PLA", or just "PLA" when no preset says. */
  product: string
  /** The catalogue line it is, or null when the catalogue has no such product. */
  line: string | null
  /** Upper-case, e.g. "PLA". Empty if unknown. */
  material: string
  /** The catalogue colour it is, or null if its line sells nothing that looks like it. */
  color: FilamentColor | null
  /** The catalogue's name for it, or a description when there is none. */
  colorName: string
  /** `#RRGGBB` as the file has it. Empty if it has none. */
  hex: string
}

/** Longest first, so "PLA Basic Gradient" is not read as "PLA Basic". */
const LINES_BY_LENGTH = FILAMENT_LINES
  .map(line => ({ id: `${line.brand}/${line.material}/${line.type}`, label: line.label }))
  .sort((a, b) => b.label.length - a.label.length)

/**
 * The catalogue line a preset name is for. It has to say Bambu -- "SUNLU PLA
 * Matte" is not Bambu's -- and the label has to end where it ends: "PLA Silk" is
 * not Silk+, nor "ABS-GF" ABS. What follows (a printer, a note someone added)
 * is ignored.
 */
function lineOfProfile(profile: string): string | null {
  const said = /\bbambu\s+(?:lab\s+)?(.*)$/i.exec(profile)?.[1].toUpperCase()
  if (!said) return null
  return LINES_BY_LENGTH.find(({ label }) =>
    said.startsWith(label.toUpperCase()) && !/^[\w+-]/.test(said.slice(label.length)))?.id ?? null
}

/** How far a file's colour is from a catalogue one, by either colour it goes by. */
const distanceTo = (hex: string, color: FilamentColor): number =>
  Math.min(colorDifference(hex, reportedHex(color)), colorDifference(hex, color.hexes[0]))

const nearest = (hex: string, pool: readonly FilamentColor[]): FilamentColor | null => {
  let best: { color: FilamentColor; d: number } | null = null
  const limit = describeColor(hex) === 'Black' ? SAME_BLACK : SAME_COLOR
  for (const color of pool) {
    const d = distanceTo(hex, color)
    // On a tie the one still sold wins: Bambu lists a retired code beside its twin.
    if (d <= limit && (!best || d < best.d || (d === best.d && best.color.discontinued && !color.discontinued))) {
      best = { color, d }
    }
  }
  return best?.color ?? null
}

/** Names worth borrowing for a colour outside its own line. */
const NAMED = FILAMENT_CATALOG.filter(color => color.hexes.length === 1
  && !color.line.endsWith('/translucent') && !color.name.startsWith('Bambu '))

/** What to call a hex: greys in plain words, others by a catalogue name if one looks the same. */
export function colorNameOf(hex: string): string {
  if (!hex) return 'Colour not recorded'
  const words = describeColor(hex)
  return /white|gray|black/i.test(words) ? words : nearest(hex, NAMED)?.name ?? words
}

export function identifyFilament(filament: {
  type?: string | null; color?: string | null; profile?: string | null
}): WantedFilament {
  const hex = normalizeColor(filament.color)
  const type = (filament.type ?? '').trim()
  const profile = (filament.profile ?? '').trim()
  const line = lineOfProfile(profile)
  const known = line ? filamentLineById(line) : undefined
  const color = line && hex ? nearest(hex, filamentsOfLine(line)) : null
  return {
    product: known?.label ?? (profile.replace(/\s*@.*$/, '').trim() || type || 'Unknown filament'),
    line,
    material: (known?.material ?? type).toUpperCase(),
    color,
    colorName: color?.name ?? colorNameOf(hex),
    hex,
  }
}

/** One filament on hand, or on its way: a catalogue colour, or a loaded spool that is none. */
export interface Holding {
  /** Null for a loaded spool the catalogue does not have. */
  key: string | null
  product: string
  colorName: string
  material: string
  hexes: readonly string[]
  loaded: LoadedSlot[]
  /** Rolls on the shelf, not counting the ones loaded. */
  spares: number
  onOrder: number
}

/** Everything that could be printed with, or soon will be. */
export function holdingsOf(ledgers: ReadonlyMap<string, ColorLedger>, ams: AmsStock | null): Holding[] {
  const stock = new Map(stockOf(ams, key => ledgers.get(key)?.rollsOnHand ?? 0,
    key => ledgers.get(key), key => ledgers.get(key)?.onOrder.length ?? 0)
    .map(entry => [entry.key, entry]))
  const holdings: Holding[] = []
  for (const key of new Set([...stock.keys(), ...ledgers.keys()])) {
    const color = filamentByKey(key)
    const line = color && filamentLineById(color.line)
    if (!color || !line) continue
    const ledger = ledgers.get(key)
    const loaded = stock.get(key)
    const holding: Holding = {
      key,
      product: line.label,
      colorName: color.name,
      material: line.material.toUpperCase(),
      hexes: color.hexes,
      loaded: loaded?.loaded ?? [],
      spares: loaded ? loaded.spares : ledger?.rollsOnHand ?? 0,
      onOrder: ledger?.onOrder.length ?? 0,
    }
    if (holding.loaded.length || holding.spares || holding.onOrder) holdings.push(holding)
  }
  // Another maker's spool is in no order and no catalogue, but it is in the printer.
  for (const slot of ams?.slots ?? []) {
    if (slot.key || !slot.color) continue
    holdings.push({
      key: null,
      product: slot.subBrand || slot.material || 'Unknown filament',
      colorName: colorNameOf(slot.color),
      material: (slot.material ?? '').trim().toUpperCase(),
      hexes: [slot.color],
      loaded: [slot],
      spares: 0,
      onOrder: 0,
    })
  }
  return holdings
}

export type FilamentAvailability = 'loaded' | 'shelf' | 'ordered' | 'missing'

const availabilityOf = (holding: Holding): FilamentAvailability =>
  (holding.loaded.length ? 'loaded' : holding.spares ? 'shelf' : holding.onOrder ? 'ordered' : 'missing')

export interface FilamentSuggestion {
  holding: Holding
  availability: 'loaded' | 'shelf'
  closeness: 'same' | 'close' | 'different'
}

export interface FilamentCheck {
  availability: FilamentAvailability
  /** What is held of the very colour asked for, or null. */
  holding: Holding | null
  /** The nearest thing that can be printed with now. Only when the real one cannot. */
  suggestion: FilamentSuggestion | null
}

/** How a line looks printed. Swapping within a group is hard to see; across is not. */
const finishOf = (line: string | null | undefined): string => {
  const type = line?.split('/')[2] ?? 'basic'
  return type.startsWith('silk') ? 'silk' : type === 'translucent' || type === 'wood' ? type : 'solid'
}

function suggest(wanted: WantedFilament, holdings: readonly Holding[]): FilamentSuggestion | null {
  if (!wanted.hex || !wanted.material) return null
  let best: { holding: Holding; d: number; score: number } | null = null
  for (const holding of holdings) {
    const availability = availabilityOf(holding)
    // A gradient is no stand-in for one colour, nor PETG for PLA.
    if ((availability !== 'loaded' && availability !== 'shelf')
      || holding.material !== wanted.material || holding.hexes.length > 1) continue
    const color = holding.key ? filamentByKey(holding.key) : undefined
    const d = color ? distanceTo(wanted.hex, color) : colorDifference(wanted.hex, holding.hexes[0])
    if (d > FURTHEST_COLOR) continue
    const finish = color?.line === wanted.line ? 0 : finishOf(color?.line) === finishOf(wanted.line) ? 1 : 12
    // Half a point for being in the printer already: a tie-break, not a preference.
    const score = d + finish - (availability === 'loaded' ? 0.5 : 0)
    if (!best || score < best.score) best = { holding, d, score }
  }
  const wantsBlack = describeColor(wanted.hex) === 'Black'
  return best && {
    holding: best.holding,
    availability: best.holding.loaded.length ? 'loaded' : 'shelf',
    closeness: best.d <= (wantsBlack ? SAME_BLACK : SAME_COLOR) ? 'same' : best.d <= CLOSE_COLOR ? 'close' : 'different',
  }
}

const RANK: Record<FilamentAvailability, number> = { loaded: 0, shelf: 1, ordered: 2, missing: 3 }

export function checkFilament(wanted: WantedFilament, holdings: readonly Holding[]): FilamentCheck {
  const { color } = wanted
  // A retired code and its replacement are one filament; either will do.
  const same = color
    ? holdings
      .filter(holding => {
        const held = holding.key ? filamentByKey(holding.key) : undefined
        return held?.line === color.line && held.hexes.join() === color.hexes.join()
      })
      .sort((a, b) => RANK[availabilityOf(a)] - RANK[availabilityOf(b)])
    : []
  const holding = same[0] ?? null
  const availability = holding ? availabilityOf(holding) : 'missing'
  return {
    availability,
    holding,
    suggestion: availability === 'loaded' || availability === 'shelf' ? null : suggest(wanted, holdings),
  }
}
