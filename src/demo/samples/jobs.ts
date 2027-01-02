// The demo printer's history: the one list both the filament usage and the
// Library's print log are worked out from, so the two always agree.
import type { ElementJob } from '../../../lib/contracts/elementStatistics.ts'
import { filamentByKey, filamentLineById } from '../../../lib/contracts/bambuFilaments.ts'
import { timeAgo } from './dates.ts'

export const COLORS = {
  jade: 'bambu-lab/pla/basic/jade-white-10100',
  black: 'bambu-lab/pla/basic/black-10101',
  pumpkin: 'bambu-lab/pla/basic/pumpkin-orange-10301',
  gray: 'bambu-lab/pla/basic/gray-10103',
  cobalt: 'bambu-lab/pla/basic/cobalt-blue-10604',
  red: 'bambu-lab/pla/basic/red-10200',
  turquoise: 'bambu-lab/pla/basic/turquoise-10605',
  yellow: 'bambu-lab/pla/basic/sunflower-yellow-10402',
  charcoal: 'bambu-lab/pla/matte/charcoal-11101',
  ivory: 'bambu-lab/pla/matte/ivory-white-11100',
  petg: 'bambu-lab/petg/hf/black-33102',
} as const

export type DemoColor = keyof typeof COLORS

export interface DemoJob {
  daysAgo: number
  title: string
  color: DemoColor
  grams: number
  minutes: number
  /** The Library model it printed, by its number in library.ts. */
  model?: number
  failed?: true
  /** How long a failed one ran; `minutes` is what it was sliced to take. */
  ranMinutes?: number
  /** The name was close but not certain, so the Library asks. */
  suggested?: number
}

export const JOBS: readonly DemoJob[] = [
  { daysAgo: 1, title: 'Drawer bins, assorted - plate 3', color: 'jade', grams: 205, minutes: 391, model: 1 },
  { daysAgo: 2, title: 'AA battery box', color: 'pumpkin', grams: 274, minutes: 498, model: 6 },
  { daysAgo: 4, title: 'Tool rail', color: 'black', grams: 212, minutes: 402 },
  { daysAgo: 6, title: 'Spool holder arm', color: 'jade', grams: 160, minutes: 288 },
  { daysAgo: 8, title: 'hex_rack_v2', color: 'black', grams: 142, minutes: 264, suggested: 5 },
  { daysAgo: 11, title: 'Dust port adapter', color: 'petg', grams: 320, minutes: 566, model: 10 },
  { daysAgo: 12, title: 'Shower hook', color: 'petg', grams: 120, minutes: 214 },
  { daysAgo: 13, title: 'Label strips', color: 'jade', grams: 37, minutes: 74 },
  { daysAgo: 16, title: 'Keycap tray insert', color: 'black', grams: 246, minutes: 455, model: 17 },
  { daysAgo: 19, title: 'Drawer bins, assorted - plate 2', color: 'pumpkin', grams: 214, minutes: 402, model: 1 },
  { daysAgo: 22, title: 'Headphone hook', color: 'jade', grams: 96, minutes: 178, model: 9 },
  { daysAgo: 26, title: 'Desk riser', color: 'charcoal', grams: 210, minutes: 384 },
  { daysAgo: 29, title: 'Caliper wall holder', color: 'black', grams: 118, minutes: 221, model: 4 },
  { daysAgo: 33, title: 'Herringbone planter', color: 'cobalt', grams: 290, minutes: 540, model: 8 },
  { daysAgo: 37, title: 'Systainer baseplate', color: 'black', grams: 268, minutes: 472, model: 2 },
  { daysAgo: 41, title: 'Clamp pads', color: 'pumpkin', grams: 88, minutes: 166 },
  { daysAgo: 45, title: 'Drawer bins, assorted - plate 2', color: 'jade', grams: 198, minutes: 377, model: 1 },
  { daysAgo: 49, title: 'Lamp shade test ring', color: 'ivory', grams: 90, minutes: 171 },
  { daysAgo: 53, title: 'Drill bit holder', color: 'black', grams: 288, minutes: 515, model: 3 },
  { daysAgo: 54, title: 'Drill bit holder', color: 'black', grams: 296, minutes: 528, model: 3, failed: true, ranMinutes: 132 },
  { daysAgo: 60, title: 'Drawer bins, assorted - plate 1', color: 'jade', grams: 214, minutes: 405, model: 1 },
  { daysAgo: 66, title: 'AA battery box', color: 'pumpkin', grams: 276, minutes: 501, model: 6 },
  { daysAgo: 71, title: 'herringbone_pot_tall', color: 'jade', grams: 310, minutes: 571, suggested: 8 },
  { daysAgo: 78, title: 'Camera mount', color: 'black', grams: 118, minutes: 219 },
  { daysAgo: 84, title: 'Cable clips, set of 20', color: 'jade', grams: 62, minutes: 118, model: 7 },
  { daysAgo: 85, title: 'Cable clips, set of 20', color: 'black', grams: 62, minutes: 118, model: 7 },
  { daysAgo: 92, title: 'Systainer baseplate', color: 'jade', grams: 268, minutes: 472, model: 2 },
  { daysAgo: 97, title: 'Shelf rack bracket', color: 'black', grams: 322, minutes: 580 },
  { daysAgo: 101, title: 'Drawer runner', color: 'gray', grams: 216, minutes: 398 },
  { daysAgo: 108, title: 'Keycap tray insert', color: 'jade', grams: 246, minutes: 455, model: 17 },
  { daysAgo: 111, title: 'Vise pad test', color: 'gray', grams: 164, minutes: 301 },
  { daysAgo: 113, title: 'Drill depth stops', color: 'pumpkin', grams: 46, minutes: 88 },
  { daysAgo: 114, title: 'Rocket whistle', color: 'red', grams: 60, minutes: 112 },
  { daysAgo: 115, title: 'Whistle test', color: 'pumpkin', grams: 22, minutes: 47 },
  { daysAgo: 116, title: 'Soap dish', color: 'jade', grams: 84, minutes: 158 },
]

/** The preset ID each line reports. PETG HF's is not one ShapePilot trusts, so it is linked by hand. */
const FILAMENT_IDS: Record<string, string> = {
  'bambu-lab/pla/basic': 'GFA00',
  'bambu-lab/pla/matte': 'GFA01',
  'bambu-lab/petg/hf': 'GFG02',
}

export const sourceOf = (color: DemoColor) => {
  const entry = filamentByKey(COLORS[color])!
  return {
    material: filamentLineById(entry.line)!.material.toUpperCase(),
    filamentId: FILAMENT_IDS[entry.line],
    color: entry.hexes[0].toUpperCase(),
  }
}

export const startOf = (job: DemoJob): string => timeAgo(job.daysAgo, 12)

/** The history as EL-ement Statistics would hold it, for the usage arithmetic. */
export const elementJobs = (): ElementJob[] => JOBS.map((job, index) => ({
  id: `demo-${index + 1}`,
  connectionId: 'demo',
  title: job.title,
  result: job.failed ? 'failed_or_aborted' : 'completed',
  rawStatus: null,
  startedAt: startOf(job),
  endedAt: new Date(Date.parse(startOf(job)) + (job.ranMinutes ?? job.minutes) * 60_000).toISOString(),
  actualDurationSeconds: (job.ranMinutes ?? job.minutes) * 60,
  estimatedDurationSeconds: job.minutes * 60,
  estimatedWeightGrams: job.grams,
  estimatedLength: null,
  lengthUnit: null,
  materials: [{
    ...sourceOf(job.color), estimatedWeightGrams: job.grams, nozzleId: null, amsId: null, slotId: null,
  }],
  warnings: [],
  firstSeenAt: startOf(job),
  lastSeenAt: startOf(job),
}))
