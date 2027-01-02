// The demo's model library. Every model, designer and folder is invented; the
// thumbnails are drawn (thumbs.ts) and the print log is the demo printer's own
// history (jobs.ts).
//
// Models are described the way the organizer reports them and run through the
// same cleaning and totals the server uses, so a card here adds up like a real
// one.
import { filamentByKey, filamentLineById } from '../../../lib/contracts/bambuFilaments.ts'
import { ApiRequestError } from '../../services/errors.ts'
import { aggregateFiles, cleanSyncedModel, matchesQuery } from '../../../lib/contracts/library.ts'
import type {
  Bbox, LibraryCollection, LibraryDuplicateGroup, LibraryFilament, LibraryModel, LibraryModelDetail,
  LibraryModelPage, LibraryModelQuery, LibraryOverview, LibraryPrint, LibraryQuery, LibraryStatus,
} from '../../../lib/contracts/library.ts'
import { COLORS, JOBS, startOf } from './jobs.ts'
import { timeAgo } from './dates.ts'
import { isoSvg, openBox } from './thumbs.ts'
import type { IsoBox } from './thumbs.ts'

const modelId = (n: number): string => `de${String(n).padStart(6, '0')}`

/** A stand-in for a SHA-256: right shape, and unique per kind and number. */
const hash = (kind: 'a' | 'b' | 'c', n: number): string => `${kind}${n.toString(16)}`.padStart(64, '0')

interface DemoModel {
  n: number
  title: string
  category: string
  status: LibraryStatus
  tags: string[]
  addedDaysAgo: number
  size: Bbox
  triangles: number
  color: string
  drawing: readonly IsoBox[]
  favorite?: true
  notes?: string
  designer?: string
  /** Set when the folder also holds a sliced project. */
  sliced?: { grams: number; minutes: number; plates: number; filaments: LibraryFilament[] }
  /** Models sharing a number have the same mesh in them. */
  geometry?: number
}

const wants = (key: string, grams: number): LibraryFilament => {
  const entry = filamentByKey(key)!
  const line = filamentLineById(entry.line)!
  return {
    type: line.material.toUpperCase(), color: entry.hexes[0],
    profile: `Bambu ${line.label} @BBL X2D`, grams,
  }
}

const GRID: readonly IsoBox[] = Array.from({ length: 18 }, (_, i): IsoBox =>
  [(i % 6) * 14 + 1.5, Math.floor(i / 6) * 14 + 1.5, 3, 11, 11, 2])

const PEGS = (columns: number, rows: number, pitch: number, height: number): IsoBox[] =>
  Array.from({ length: columns * rows }, (_, i): IsoBox =>
    [(i % columns) * pitch + 4, Math.floor(i / columns) * pitch + 4, 8, pitch - 7, pitch - 7, height - Math.floor(i / columns) * 5])

const DRILL_HOLDER: readonly IsoBox[] = [[0, 0, 0, 84, 36, 8], ...PEGS(7, 3, 11.5, 34)]

const MODELS: readonly DemoModel[] = [
  // The one the tour opens (ids.ts): a filament in the AMS, one on order, one missing.
  {
    n: 1, title: 'Drawer bins, assorted', category: 'Gridfinity', status: 'printed', favorite: true,
    tags: ['gridfinity', 'drawer', 'hardware'], addedDaysAgo: 88, size: [126, 84, 42], triangles: 48_212,
    color: '#F2F0EA', designer: 'Bench Notes',
    notes: 'Plate 1 is the 1×2 bins, plate 2 the 2×1s, plate 3 the long ones. 0.2 mm layers, no supports.',
    drawing: [
      ...openBox(0, 0, 42, 40, 26), ...openBox(44, 0, 42, 40, 26, [], '#FF9016'),
      ...openBox(0, 42, 86, 40, 26),
    ],
    sliced: {
      grams: 617, minutes: 1173, plates: 3,
      filaments: [
        wants(COLORS.jade, 403), wants(COLORS.pumpkin, 164), wants(COLORS.turquoise, 38),
        wants('bambu-lab/pla/matte/ash-gray-11102', 12),
      ],
    },
  },
  {
    n: 2, title: 'Systainer baseplate, 6 × 3', category: 'Gridfinity', status: 'printed',
    tags: ['gridfinity', 'systainer'], addedDaysAgo: 95, size: [255, 166, 5], triangles: 21_904,
    color: '#8E9089', drawing: [[0, 0, 0, 84, 42, 3], ...GRID],
    sliced: { grams: 268, minutes: 472, plates: 1, filaments: [wants(COLORS.black, 268)] },
  },
  {
    n: 3, title: 'Drill bit holder, 21 bits', category: 'Workshop', status: 'printed', favorite: true,
    tags: ['drill', 'bench'], addedDaysAgo: 57, size: [168, 72, 48], triangles: 33_480, color: '#0056B8',
    notes: 'The first one lifted at a corner. Printed again with a brim and it stayed flat.',
    drawing: DRILL_HOLDER, geometry: 1,
    sliced: { grams: 288, minutes: 515, plates: 1, filaments: [wants(COLORS.black, 288)] },
  },
  {
    n: 4, title: 'Caliper wall holder', category: 'Workshop', status: 'printed',
    tags: ['caliper', 'wall'], addedDaysAgo: 31, size: [242, 60, 28], triangles: 9_016, color: '#545454',
    drawing: [[0, 0, 0, 90, 5, 34], [6, 5, 4, 12, 16, 6], [36, 5, 4, 12, 16, 6], [70, 5, 4, 12, 16, 6]],
    sliced: { grams: 118, minutes: 221, plates: 1, filaments: [wants(COLORS.black, 118)] },
  },
  {
    n: 5, title: 'Hex key rack', category: 'Workshop', status: 'queued',
    tags: ['hex', 'wall'], addedDaysAgo: 10, size: [160, 40, 52], triangles: 12_734, color: '#C12E1F',
    drawing: [[0, 0, 0, 80, 26, 8], ...Array.from({ length: 6 }, (_, i): IsoBox => [i * 13 + 3, 9, 8, 7, 7, 38 - i * 5, '#A6A9AA'])],
    sliced: { grams: 140, minutes: 260, plates: 1, filaments: [wants(COLORS.red, 140)] },
  },
  {
    n: 6, title: 'AA battery box', category: 'Household', status: 'printed',
    tags: ['battery', 'box'], addedDaysAgo: 69, size: [118, 78, 60], triangles: 18_552, color: '#FF9016',
    drawing: openBox(0, 0, 66, 46, 30, PEGS(4, 3, 14, 26).map(([x, y, , w, d]): IsoBox => [x, y, 1, w, d, 24, '#D1D3D5'])),
    sliced: { grams: 276, minutes: 501, plates: 1, filaments: [wants(COLORS.pumpkin, 276)] },
  },
  {
    n: 7, title: 'Cable clips, set of 20', category: 'Household', status: 'printed',
    tags: ['cable', 'desk'], addedDaysAgo: 87, size: [96, 80, 12], triangles: 15_240, color: '#00B1B7',
    drawing: Array.from({ length: 12 }, (_, i) => {
      const [x, y] = [(i % 4) * 20, Math.floor(i / 4) * 20]
      return [[x, y, 0, 13, 13, 3], [x, y, 3, 3, 13, 8], [x + 10, y, 3, 3, 13, 8]] as IsoBox[]
    }).flat(),
    sliced: { grams: 62, minutes: 118, plates: 1, filaments: [wants(COLORS.turquoise, 62)] },
  },
  {
    n: 8, title: 'Herringbone planter', category: 'Decor', status: 'printed', favorite: true,
    tags: ['planter', 'vase'], addedDaysAgo: 73, size: [120, 120, 138], triangles: 96_440, color: '#0056B8',
    designer: 'Paper Lantern',
    drawing: [0, 1, 2, 3, 4].map((i): IsoBox => [12 - i * 2.4, 12 - i * 2.4, i * 13, 26 + i * 4.8, 26 + i * 4.8, 12.4, i % 2 ? '#3578CB' : '#0056B8']),
    sliced: { grams: 290, minutes: 540, plates: 1, filaments: [wants(COLORS.cobalt, 290)] },
  },
  {
    n: 9, title: 'Headphone hook', category: 'Household', status: 'printed',
    tags: ['desk', 'audio'], addedDaysAgo: 24, size: [64, 88, 40], triangles: 7_810, color: '#F2F0EA',
    drawing: [[0, 0, 0, 30, 8, 56], [6, 8, 22, 18, 34, 8], [6, 42, 22, 18, 6, 18]],
    sliced: { grams: 96, minutes: 178, plates: 1, filaments: [wants(COLORS.jade, 96)] },
  },
  {
    n: 10, title: 'Dust port adapter, 50 to 63 mm', category: 'Workshop', status: 'printed',
    tags: ['dust', 'saw'], addedDaysAgo: 14, size: [70, 70, 92], triangles: 26_118, color: '#545454',
    drawing: [[0, 0, 0, 40, 40, 26], [3, 3, 26, 34, 34, 6], [6, 6, 32, 28, 28, 30]],
    sliced: { grams: 320, minutes: 566, plates: 1, filaments: [wants(COLORS.petg, 320)] },
  },
  {
    n: 11, title: 'Monitor stand feet', category: 'Household', status: 'queued',
    tags: ['desk'], addedDaysAgo: 5, size: [84, 84, 30], triangles: 4_902, color: '#5B6579',
    drawing: [[0, 0, 0, 30, 30, 14], [5, 5, 14, 20, 20, 5], [44, 0, 0, 30, 30, 14], [49, 5, 14, 20, 20, 5]],
    sliced: { grams: 104, minutes: 190, plates: 1, filaments: [wants(COLORS.charcoal, 104)] },
  },
  {
    n: 12, title: 'Lattice lamp shade', category: 'Decor', status: 'want',
    tags: ['lamp', 'lattice'], addedDaysAgo: 39, size: [180, 180, 210], triangles: 184_320, color: '#CBC6B8',
    designer: 'Paper Lantern',
    drawing: [0, 1, 2, 3, 4, 5].flatMap((i): IsoBox[] => (i % 2
      ? [[4, 4, i * 9, 5, 5, 9], [35, 4, i * 9, 5, 5, 9], [4, 35, i * 9, 5, 5, 9], [35, 35, i * 9, 5, 5, 9]]
      : [[0, 0, i * 9, 44, 44, 9]])),
  },
  {
    n: 13, title: 'Vise soft jaws', category: 'Workshop', status: 'want',
    tags: ['vise', 'bench'], addedDaysAgo: 18, size: [130, 34, 44], triangles: 3_244, color: '#C12E1F',
    drawing: [[0, 0, 0, 78, 6, 28], [0, 6, 22, 78, 10, 6], [0, 30, 0, 78, 6, 28], [0, 20, 22, 78, 10, 6]],
  },
  {
    n: 14, title: 'Rocket whistle', category: '_Inbox', status: 'inbox',
    tags: ['toy'], addedDaysAgo: 2, size: [32, 32, 96], triangles: 41_090, color: '#C12E1F',
    drawing: [[0, 0, 0, 8, 30, 14, '#F2F0EA'], [11, 0, 0, 8, 30, 14, '#F2F0EA'], [2, 6, 0, 18, 18, 42], [5, 9, 42, 12, 12, 10, '#F2F0EA'], [8, 12, 52, 6, 6, 8]],
  },
  {
    n: 15, title: 'Marble run, starter set', category: '_Inbox', status: 'inbox',
    tags: ['toy', 'marble'], addedDaysAgo: 1, size: [220, 160, 74], triangles: 72_600, color: '#FEC600',
    drawing: [[0, 0, 0, 16, 16, 52], [16, 4, 38, 40, 8, 6, '#0086D6'], [56, 0, 0, 16, 16, 38], [60, 16, 24, 8, 34, 6, '#0086D6'], [56, 50, 0, 16, 16, 24]],
  },
  {
    n: 16, title: 'Drill bit holder (copy)', category: '_Archive', status: 'skip',
    tags: ['drill'], addedDaysAgo: 56, size: [168, 72, 48], triangles: 33_480, color: '#A6A9AA',
    drawing: DRILL_HOLDER, geometry: 1,
  },
  {
    n: 17, title: 'Keycap tray insert, 60 pockets', category: 'Trays', status: 'printed',
    tags: ['keycaps', 'systainer'], addedDaysAgo: 110, size: [249, 166, 12], triangles: 14_880, color: '#F2F0EA',
    notes: 'Laid out in the keycap tray designer.',
    drawing: [[0, 0, 0, 96, 60, 5], ...Array.from({ length: 28 }, (_, i): IsoBox =>
      [(i % 7) * 13 + 4, Math.floor(i / 7) * 14 + 4, 5, 10, 10, 0.6, '#5B6579'])],
    sliced: { grams: 246, minutes: 455, plates: 1, filaments: [wants(COLORS.jade, 246)] },
  },
]

const GROUNDS = ['#E6EBF1', '#EEE9E0', '#E4ECE7', '#ECE7EE']

export function thumbnail(wanted: string): Blob {
  const model = MODELS.find(m => hash('a', m.n) === wanted)
  if (!model) throw new ApiRequestError(404, 'not_found', 'The demo has no such thumbnail.')
  return new Blob([isoSvg(model.drawing, model.color, GROUNDS[model.n % GROUNDS.length])], { type: 'image/svg+xml' })
}

// ── Prints ───────────────────────────────────────────────────────────────────

const PRINTS: readonly LibraryPrint[] = JOBS.map((job, index) => {
  const linked = job.model ?? job.suggested
  const suggested = MODELS.find(m => m.n === job.suggested)
  const startedAt = startOf(job)
  return {
    id: index + 1,
    modelId: linked === undefined ? null : modelId(linked),
    source: 'bambu',
    title: job.title,
    result: job.failed ? 'failed' : 'completed',
    startedAt,
    endedAt: new Date(Date.parse(startedAt) + (job.ranMinutes ?? job.minutes) * 60_000).toISOString(),
    seconds: (job.ranMinutes ?? job.minutes) * 60,
    grams: job.grams,
    notes: '',
    matchState: job.model !== undefined ? 'auto' : suggested ? 'suggested' : 'unmatched',
    matchScore: job.model !== undefined ? 1 : suggested ? 0.72 : null,
    ...(suggested ? { modelTitle: suggested.title, modelThumb: hash('a', suggested.n) } : {}),
  }
})

const printsOf = (id: string): LibraryPrint[] =>
  PRINTS.filter(print => print.modelId === id && print.matchState !== 'suggested')

// ── Models ───────────────────────────────────────────────────────────────────

function build(model: DemoModel): LibraryModelDetail {
  const id = modelId(model.n)
  const added = timeAgo(model.addedDaysAgo)
  const stem = model.title.replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '')
  const folder = `${model.category}/${model.title}`
  const { sliced } = model
  const synced = cleanSyncedModel({
    id, title: model.title, status: model.status, tags: model.tags, notes: model.notes ?? '',
    designer: model.designer, category: model.category, folder, thumb: hash('a', model.n),
    files: [
      {
        relPath: `${stem}.stl`, filename: `${stem}.stl`, kind: 'stl', size: model.triangles * 50 + 84,
        sha256: hash('b', model.n), geomHash: hash('c', model.geometry ?? model.n + 100),
        triangles: model.triangles, bbox: model.size, mtimeMs: Date.parse(added),
      },
      ...(sliced ? [{
        relPath: `${stem}.gcode.3mf`, filename: `${stem}.gcode.3mf`, kind: '3mf',
        size: model.triangles * 31, sha256: hash('b', model.n + 100), mtimeMs: Date.parse(added),
        isSliced: true, printer: 'Bambu Lab X2D', seconds: sliced.minutes * 60, grams: sliced.grams,
        plates: Array.from({ length: sliced.plates }, (_, i) => ({ index: i + 1, name: `Plate ${i + 1}` })),
        filaments: sliced.filaments,
      }] : []),
    ],
  })
  const prints = printsOf(id)
  const { files, diskVersion: _version, diskCreatedAt: _created, mergedFrom: _merged, ...fields } = synced
  return {
    ...fields,
    ...aggregateFiles(files),
    favorite: model.favorite ?? false,
    bambuHubUrl: null,
    state: 'present',
    firstSeenAt: added,
    lastSeenAt: timeAgo(0, 3),
    updatedAt: prints[0]?.startedAt ?? added,
    printedCount: prints.filter(print => print.result === 'completed').length,
    failedCount: prints.filter(print => print.result === 'failed').length,
    lastPrintedAt: prints[0]?.startedAt ?? null,
    files: files.map(({ profileTitle: _title, ...file }, index) => ({ ...file, id: model.n * 10 + index })),
    prints,
    collectionIds: COLLECTIONS.filter(c => c.members?.includes(model.n)).map(c => c.id),
  }
}

/** A list row: the model without what only its own page shows. */
function rowOf(detail: LibraryModelDetail): LibraryModel {
  const { files: _files, prints: _prints, collectionIds: _collections, ...row } = detail
  return row
}

const details = (): LibraryModelDetail[] => MODELS.map(build)

export function model(id: string): LibraryModelDetail {
  const found = MODELS.find(m => modelId(m.n) === id)
  if (!found) throw new ApiRequestError(404, 'not_found', 'The demo has no such model.')
  return build(found)
}

// ── Lists ────────────────────────────────────────────────────────────────────

interface DemoCollection { id: number; name: string; members?: readonly number[]; query?: LibraryQuery }

const COLLECTIONS: readonly DemoCollection[] = [
  { id: 1, name: 'Shop wall', members: [3, 4, 5] },
  { id: 2, name: 'Gifts', members: [8, 9, 12] },
  { id: 3, name: 'Queue for the weekend', query: { status: 'queued' } },
]

const matching = (rows: LibraryModel[], query: LibraryQuery): LibraryModel[] =>
  rows.filter(row => matchesQuery(row, query))

function inCollection(rows: LibraryModel[], id: number): LibraryModel[] {
  const collection = COLLECTIONS.find(c => c.id === id)
  if (collection?.query) return matching(rows, collection.query)
  return rows.filter(row => collection?.members?.some(n => modelId(n) === row.id))
}

const SORTERS: Record<string, (a: LibraryModel, b: LibraryModel) => number> = {
  recent: (a, b) => b.firstSeenAt.localeCompare(a.firstSeenAt),
  title: (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }),
  updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
  printed: (a, b) => (b.lastPrintedAt ?? '').localeCompare(a.lastPrintedAt ?? ''),
  size: (a, b) => b.totalBytes - a.totalBytes,
}

/** The hub's query string, answered the way the server answers it. */
function select(params: URLSearchParams): LibraryModel[] {
  if (params.get('state') === 'missing') return []
  const query: LibraryModelQuery = {
    q: params.get('q') ?? '',
    status: (params.get('status') ?? '') as LibraryStatus | '',
    category: params.get('category') ?? '',
    format: params.get('format') ?? '',
    tag: params.get('tag') ?? '',
    favorite: params.get('favorite') === '1',
  }
  let rows = matching(details().map(rowOf), query)
  const collection = params.get('collection')
  if (collection) rows = inCollection(rows, Number(collection))
  return rows.sort(SORTERS[params.get('sort') ?? 'recent'] ?? SORTERS.recent)
}

export function modelPage(params: URLSearchParams): LibraryModelPage {
  const rows = select(params)
  const offset = Number(params.get('offset') ?? 0)
  return { total: rows.length, items: rows.slice(offset, offset + Number(params.get('limit') ?? 60)) }
}

export const modelIds = (params: URLSearchParams): { ids: string[] } => ({ ids: select(params).map(row => row.id) })

export function collections(): LibraryCollection[] {
  const rows = details().map(rowOf)
  return COLLECTIONS.map(({ id, name, query }) => ({
    id, name, kind: query ? 'smart' : 'manual', query: query ?? null,
    count: inCollection(rows, id).length, createdAt: timeAgo(60), updatedAt: timeAgo(10),
  }))
}

export const matches = (): LibraryPrint[] => PRINTS.filter(print => print.matchState === 'suggested')

export function duplicates(): LibraryDuplicateGroup[] {
  const groups = new Map<string, LibraryDuplicateGroup>()
  for (const detail of details()) {
    for (const file of detail.files) {
      if (!file.geomHash) continue
      const group = groups.get(file.geomHash) ?? { geomHash: file.geomHash, files: [] }
      group.files.push({
        id: file.id, modelId: detail.id, relPath: file.relPath, filename: file.filename, kind: file.kind,
        size: file.size, thumbHash: file.thumbHash, title: detail.title, category: detail.category,
        status: detail.status, modelThumb: detail.thumbHash,
      })
      groups.set(file.geomHash, group)
    }
  }
  return [...groups.values()].filter(group => group.files.length > 1)
}

export function overview(): LibraryOverview {
  const rows = details()
  const tally = <K extends string>(keys: K[]) => keys.reduce<Partial<Record<K, number>>>(
    (counts, key) => ({ ...counts, [key]: (counts[key] ?? 0) + 1 }), {})
  return {
    byStatus: tally(rows.map(row => row.status)),
    byCategory: Object.entries(tally(rows.map(row => row.category)))
      .map(([category, count]) => ({ category, count: count ?? 0 }))
      .sort((a, b) => a.category.localeCompare(b.category)),
    missing: 0,
    suggestions: matches().length,
    duplicateGroups: duplicates().length,
    lastSync: {
      at: timeAgo(0, 3), device: 'Workshop Mac',
      stats: { models: rows.length, files: rows.reduce((n, row) => n + row.fileCount, 0) },
    },
    planSummary: null,
    batches: [],
    devices: [],
    printHistory: { available: true, lastSync: timeAgo(0, 2) },
  }
}
