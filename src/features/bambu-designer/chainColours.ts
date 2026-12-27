// Recolouring a painted Cuban link chain, without touching anything else in it.
//
// The chain is somebody else's model, so it is not in this repository: the
// template opens the user's own copy of the 3MF and hands back the same file
// with other colours. Every mesh, build transform and print setting is passed
// through as it came, which is what keeps the plate exactly as it was laid out.
//
// The file is painted, not coloured by layer changes: each triangle carries a
// `paint_color`, a tree that splits the triangle and names a filament at every
// leaf. The paint follows height, in five flat bands mirrored about the middle
// (outer, shoulder, core, shoulder, outer), so three filaments cover five
// bands. Telling the two halves apart by height is all four or five colours
// take: the splits stay where they are and only the filament at a leaf changes.
import { strFromU8, strToU8, unzipSync } from 'fflate'
import { zipBuffer } from '../../export/zip.ts'

export type ChainColourCount = 3 | 4 | 5
export const CHAIN_COLOUR_COUNTS: readonly ChainColourCount[] = [3, 4, 5]

/** Which colour each band takes, listed from the top of the chain down. */
export const CHAIN_BANDS: Record<ChainColourCount, readonly number[]> = {
  3: [0, 1, 2, 1, 0],
  4: [0, 1, 2, 3, 3],
  5: [0, 1, 2, 3, 4],
}

export const CHAIN_COLOUR_LABELS: Record<ChainColourCount, readonly string[]> = {
  3: ['Top and underside', 'Upper and lower bands', 'Middle'],
  4: ['Top', 'Upper band', 'Middle', 'Lower band and underside'],
  5: ['Top', 'Upper band', 'Middle', 'Lower band', 'Underside'],
}

export interface ChainFile {
  files: Record<string, Uint8Array>
  /** Filament numbers of the outer, shoulder and core paint. */
  filaments: readonly [number, number, number]
  /** The file's own colours, in that same order. */
  colours: readonly [string, string, string]
  /** Height of the mirror plane, in plate coordinates. */
  midZ: number
  /** Thickness of the five bands from the top down, as painted, in mm. */
  bandsMm: readonly number[]
}

export const NOT_A_CHAIN = 'This 3MF is not a chain painted in three mirrored colour bands.'

type Settings = Record<string, unknown>
type ZRow = readonly [number, number, number, number]

const PROJECT = 'Metadata/project_settings.config'
const MODEL_SETTINGS = 'Metadata/model_settings.config'
const ROOT = '3D/3dmodel.model'
const BASE_FILAMENTS = 3

const attr = (tag: string, name: string): string | undefined =>
  new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag)?.[1]

/** The part of a 3MF transform that decides height. */
const zRow = (transform: string | undefined): ZRow => {
  const m = transform?.trim().split(/\s+/).map(Number)
  return m?.length === 12 ? [m[2], m[5], m[8], m[11]] : [0, 0, 1, 0]
}

/** Height on the plate of every mesh the build places, by file and object id. */
function placements(root: string): Map<string, ZRow> {
  const items = new Map<string, ZRow>()
  for (const [tag] of root.matchAll(/<item\s[^>]*>/g)) {
    items.set(attr(tag, 'objectid') ?? '', zRow(attr(tag, 'transform')))
  }
  const placed = new Map<string, ZRow>()
  for (const [, id] of root.matchAll(/<object id="(\d+)"/g)) {
    const item = items.get(id)
    if (item) placed.set(`${ROOT}#${id}`, item)
  }
  for (const [body, id] of root.matchAll(/<object id="(\d+)"[\s\S]*?<\/object>/g)) {
    const item = items.get(id)
    if (!item) continue
    for (const [tag] of body.matchAll(/<component\s[^>]*>/g)) {
      const m = attr(tag, 'transform')?.trim().split(/\s+/).map(Number)
        ?? [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]
      const through = (i: number) => m[i] * item[0] + m[i + 1] * item[1] + m[i + 2] * item[2]
      const path = (attr(tag, 'p:path') ?? ROOT).replace(/^\//, '')
      placed.set(`${path}#${attr(tag, 'objectid')}`,
        [through(0), through(3), through(6), through(9) + item[3]])
    }
  }
  return placed
}

type Corner = readonly [number, number, number]
type Leaf = (filament: number, corners: readonly [Corner, Corner, Corner]) => number

const middle = (a: Corner, b: Corner): Corner =>
  [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]

/**
 * Walk one paint code, letting `leaf` rename the filament at each leaf.
 *
 * Bambu Studio's TriangleSelector format, read from the last hex digit back:
 * the low two bits count the split edges, the high two name the odd edge out,
 * or at a leaf the filament. Filament 3 and up spill into further digits.
 * Children are stored last first.
 */
export function repaint(code: string, corners: readonly [Corner, Corner, Corner], leaf: Leaf): string {
  let at = code.length
  const read = (): number => {
    const digit = at > 0 ? Number.parseInt(code[--at], 16) : NaN
    if (Number.isNaN(digit)) throw new Error('This 3MF has colour painting ShapePilot cannot read.')
    return digit
  }
  const out: number[] = []
  const walk = (v: readonly [Corner, Corner, Corner]): void => {
    const digit = read()
    const split = digit & 3
    if (split === 0) {
      let filament = digit >> 2
      if (filament === 3) {
        for (let more = read(); ; more = read()) { filament += more; if (more !== 15) break }
      }
      const next = leaf(filament, v)
      if (next < 3) { out.push(next << 2); return }
      out.push(12)
      let rest = next - 3
      for (; rest >= 15; rest -= 15) out.push(15)
      out.push(rest)
      return
    }
    out.push(digit)
    const side = split === 3 ? 0 : digit >> 2
    const [a, b, c] = [v[side % 3], v[(side + 1) % 3], v[(side + 2) % 3]]
    if (split === 1) {
      const bc = middle(b, c)
      walk([bc, c, a]); walk([a, b, bc])
    } else if (split === 2) {
      const ab = middle(a, b)
      const ca = middle(c, a)
      walk([b, c, ca]); walk([ab, b, ca]); walk([a, ab, ca])
    } else {
      const ab = middle(a, b)
      const bc = middle(b, c)
      const ca = middle(c, a)
      walk([ab, bc, ca]); walk([bc, c, ca]); walk([ab, b, bc]); walk([a, ab, ca])
    }
  }
  walk(corners)
  if (at !== 0) throw new Error('This 3MF has colour painting ShapePilot cannot read.')
  return out.reverse().map(d => d.toString(16).toUpperCase()).join('')
}

/** Rewrite the paint in one .model file; `leaf` sees corners in plate coordinates (z only matters). */
function repaintModel(text: string, path: string, placed: Map<string, ZRow>, leaf: Leaf): string {
  return text.replace(/<object id="(\d+)"[\s\S]*?<\/object>/g, (body, id: string) => {
    const row = placed.get(`${path}#${id}`)
    if (!row || !body.includes('paint_color="')) return body
    const points: Corner[] = []
    for (const [, x, y, z] of body.matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"/g)) {
      const [px, py, pz] = [Number(x), Number(y), Number(z)]
      points.push([px, py, px * row[0] + py * row[1] + pz * row[2] + row[3]])
    }
    return body.replace(
      /(<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"[^>]*?paint_color=")([0-9A-Fa-f]+)"/g,
      (_all, head: string, a: string, b: string, c: string, code: string) =>
        `${head}${repaint(code, [points[Number(a)], points[Number(b)], points[Number(c)]], leaf)}"`)
  })
}

const modelPaths = (files: Record<string, Uint8Array>) =>
  Object.keys(files).filter(name => name.startsWith('3D/') && name.endsWith('.model'))

const leafHeight = (v: readonly [Corner, Corner, Corner]) => (v[0][2] + v[1][2] + v[2][2]) / 3

const settingsOf = (files: Record<string, Uint8Array>): Settings =>
  JSON.parse(strFromU8(files[PROJECT])) as Settings

/** Open a chain 3MF and find its bands. Throws, in words for the user, when it is not one. */
export function readChain(bytes: Uint8Array): ChainFile {
  let files: Record<string, Uint8Array>
  try { files = unzipSync(bytes) } catch { throw new Error('That file is not a 3MF.') }
  if (!files[ROOT] || !files[PROJECT]) throw new Error(NOT_A_CHAIN)
  const fileColours = settingsOf(files).filament_colour
  if (!Array.isArray(fileColours) || fileColours.length !== BASE_FILAMENTS) throw new Error(NOT_A_CHAIN)

  const placed = placements(strFromU8(files[ROOT]))
  const heights = new Map<number, number[]>()
  let low = Infinity
  let high = -Infinity
  for (const path of modelPaths(files)) {
    repaintModel(strFromU8(files[path]), path, placed, (filament, v) => {
      for (const corner of v) { low = Math.min(low, corner[2]); high = Math.max(high, corner[2]) }
      const seen = heights.get(filament)
      if (seen) seen.push(leafHeight(v)); else heights.set(filament, [leafHeight(v)])
      return filament
    })
  }
  heights.delete(0) // unpainted: prints in the part's own filament, whatever it is
  if (heights.size !== BASE_FILAMENTS || [...heights.keys()].some(f => f > BASE_FILAMENTS)) {
    throw new Error(NOT_A_CHAIN)
  }

  const midZ = (low + high) / 2
  const bands = [...heights].map(([filament, zs]) => {
    const away = zs.map(z => Math.abs(z - midZ)).sort((a, b) => a - b)
    const at = (share: number) => away[Math.floor((away.length - 1) * share)]
    return {
      filament, from: at(0.02), to: at(0.98),
      above: zs.some(z => z > midZ), below: zs.some(z => z < midZ),
    }
  }).sort((a, b) => b.from - a.from)
  const [outer, shoulder, core] = bands
  // Bands, not just any three colours: each starts where the one inside it
  // ends, give or take a painted facet, and all of them are mirrored.
  const slack = (high - low) * 0.06
  if (shoulder.to > outer.from + slack || core.to > shoulder.from + slack
    || bands.some(band => !band.above || !band.below)) throw new Error(NOT_A_CHAIN)

  const half = (high - low) / 2
  const colour = (filament: number) => String(fileColours[filament - 1]).slice(0, 7).toUpperCase()
  return {
    files, midZ,
    filaments: [outer.filament, shoulder.filament, core.filament],
    colours: [colour(outer.filament), colour(shoulder.filament), colour(core.filament)],
    bandsMm: [
      half - outer.from, outer.from - shoulder.from, 2 * shoulder.from,
      outer.from - shoulder.from, half - outer.from,
    ],
  }
}

/** The file's own colours, spread over `count` so nothing changes until one is picked. */
export function chainDefaults(chain: Pick<ChainFile, 'colours'>, count: ChainColourCount): string[] {
  const [outer, shoulder, core] = chain.colours
  return [outer, shoulder, core, shoulder, outer].slice(0, count)
}

const rgb = (hex: string) => [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16) / 255)

/**
 * Purge volume for a colour change, in mm³, by Bambu Studio's own estimate
 * (FlushVolCalc): how much lighter or darker, and how far round the hue circle.
 */
export function flushVolume(from: string, to: string): number {
  const [a, b] = [rgb(from), rgb(to)].map(([r, g, bl]) => {
    const max = Math.max(r, g, bl)
    const chroma = max - Math.min(r, g, bl)
    const hue = chroma === 0 ? 0
      : max === r ? (g - bl) / chroma
        : max === g ? (bl - r) / chroma + 2 : (r - g) / chroma + 4
    const angle = hue * Math.PI / 3
    // Saturation × value is the chroma, so this is the point on Studio's hue disc.
    return { light: 0.3 * r + 0.59 * g + 0.11 * bl, x: Math.cos(angle) * chroma, y: Math.sin(angle) * chroma }
  })
  const lift = b.light - a.light
  const light = lift >= 0 ? lift ** 0.7 * 560 : -lift * 80
  const hue = Math.min(1.2, Math.hypot(a.x - b.x, a.y - b.y)) * 230
  return Math.trunc(Math.max(60, Math.sqrt(light ** 2 + hue ** 2 + light * hue)) + 48)
}

// Every per-filament list whose name does not already say so. Lists that belong
// to the printer or the process must keep their length.
const PER_FILAMENT = new Set((
  'activate_air_filtration additional_cooling_fan_speed additional_fan_full_speed_layer chamber_temperatures '
  + 'circle_compensation_speed close_additional_fan_first_x_layers close_fan_the_first_x_layers '
  + 'complete_print_exhaust_fan_speed cool_plate_temp cool_plate_temp_initial_layer '
  + 'cooling_perimeter_transition_distance cooling_slowdown_logic counter_coef_1 counter_coef_2 counter_coef_3 '
  + 'counter_limit_max counter_limit_min default_filament_colour diameter_limit during_print_exhaust_fan_speed '
  + 'enable_overhang_bridge_fan enable_pressure_advance eng_plate_temp eng_plate_temp_initial_layer '
  + 'fan_cooling_layer_time fan_max_speed fan_min_speed first_x_layer_fan_speed full_fan_speed_layer '
  + 'hole_coef_1 hole_coef_2 hole_coef_3 hole_limit_max hole_limit_min hot_plate_temp hot_plate_temp_initial_layer '
  + 'impact_strength_z long_retractions_when_ec no_slow_down_for_cooling_on_outwalls nozzle_temperature '
  + 'nozzle_temperature_initial_layer nozzle_temperature_range_high nozzle_temperature_range_low overhang_fan_speed '
  + 'overhang_fan_threshold overhang_threshold_participating_cooling override_process_overhang_speed '
  + 'pre_start_fan_time pressure_advance reduce_fan_stop_start_freq required_nozzle_HRC retraction_distances_when_ec '
  + 'slow_down_for_layer_cooling slow_down_layer_time slow_down_min_speed supertack_plate_temp '
  + 'supertack_plate_temp_initial_layer temperature_vitrification textured_plate_temp '
  + 'textured_plate_temp_initial_layer upward_compatible_machine volumetric_speed_coefficients'
).split(' '))

/** Project settings for the new filaments; an added one prints like the filament it was split from. */
function recolourSettings(settings: Settings, colours: readonly string[], sources: readonly number[]): Settings {
  const next: Settings = { ...settings }
  for (const [key, value] of Object.entries(settings)) {
    if (!Array.isArray(value) || value.length === 0) continue
    if (key === 'different_settings_to_system' || key === 'inherits_group') {
      // The process first, then the filaments, then the printer.
      if (value.length === BASE_FILAMENTS + 2) {
        next[key] = [value[0], ...sources.map(s => value[s] as unknown), value[BASE_FILAMENTS + 1]]
      }
    } else if ((key.startsWith('filament_') || PER_FILAMENT.has(key)) && value.length % BASE_FILAMENTS === 0) {
      const each = value.length / BASE_FILAMENTS // more than one on a printer with nozzle variants
      next[key] = sources.flatMap((source, i) => key === 'filament_self_index'
        ? Array.from({ length: each }, () => String(i + 1))
        : value.slice((source - 1) * each, source * each) as unknown[])
    }
  }
  next.filament_colour = [...colours]
  if (Array.isArray(settings.filament_multi_colour)) next.filament_multi_colour = [...colours]
  if (Array.isArray(settings.filament_colour_type)) next.filament_colour_type = colours.map(() => '1')

  const matrix = settings.flush_volumes_matrix
  if (Array.isArray(matrix)) {
    const nozzles = Math.max(1, Math.round(matrix.length / BASE_FILAMENTS ** 2))
    const one = colours.flatMap((from, i) => colours.map((to, j) => i === j ? '0' : String(flushVolume(from, to))))
    next.flush_volumes_matrix = Array.from({ length: nozzles }, () => one).flat()
  }
  const vector = settings.flush_volumes_vector
  if (Array.isArray(vector)) {
    next.flush_volumes_vector = sources.flatMap(s => vector.slice((s - 1) * 2, s * 2) as unknown[])
  }
  return next
}

/** The same 3MF in `colours`: 3, 4 or 5 of them, in the order CHAIN_COLOUR_LABELS names. */
export function recolourChain(chain: ChainFile, colours: readonly string[]): ArrayBuffer {
  const bands = CHAIN_BANDS[colours.length as ChainColourCount] as readonly number[] | undefined
  if (!bands || colours.some(c => !/^#[0-9A-F]{6}$/i.test(c))) {
    throw new Error('A chain takes 3, 4 or 5 colours.')
  }
  const [outer, shoulder, core] = chain.filaments
  // The file's three filaments keep their numbers, so parts it left unpainted
  // still print in the filament they did; a fourth and fifth go on the end.
  const numbers = [outer, shoulder, core, 4, 5].slice(0, colours.length)
  const byNumber: string[] = []
  numbers.forEach((number, i) => { byNumber[number - 1] = colours[i].toUpperCase() })
  const sources = [1, 2, 3, shoulder, outer].slice(0, colours.length)

  const files = { ...chain.files }
  const placed = placements(strFromU8(files[ROOT]))
  if (colours.length > BASE_FILAMENTS) {
    for (const path of modelPaths(files)) {
      const text = strFromU8(files[path])
      if (!text.includes('paint_color="')) continue
      files[path] = strToU8(repaintModel(text, path, placed, (filament, v) => {
        if (leafHeight(v) >= chain.midZ) return filament
        if (filament === shoulder) return numbers[bands[3]]
        if (filament === outer) return numbers[bands[4]]
        return filament
      }))
    }
  }
  files[PROJECT] = strToU8(JSON.stringify(recolourSettings(settingsOf(files), byNumber, sources), null, 4))
  if (files[MODEL_SETTINGS]) {
    files[MODEL_SETTINGS] = strToU8(strFromU8(files[MODEL_SETTINGS]).replace(
      /(key="filament_maps" value=")([^"]*)"/g, (all, head: string, value: string) => {
        const maps = value.trim().split(/\s+/)
        return maps.length === BASE_FILAMENTS ? `${head}${sources.map(s => maps[s - 1]).join(' ')}"` : all
      }))
  }
  return zipBuffer(files)
}
