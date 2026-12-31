// The demo's own designs: Gridfinity bins and the case they are planned in,
// saved cabinets, and one tray of each kind so the tray designers open on
// something real.
import { DEFAULT_BASEPLATE, DEFAULT_BIN } from '../../../lib/contracts/gridfinity.ts'
import type {
  GridfinityBaseplateParams, GridfinityBinParams, GridfinityPlacement,
} from '../../../lib/contracts/gridfinity.ts'
import { DEFAULT_CABINET_SETTINGS } from '../../features/cabinet/state/params.ts'
import type { CabinetSettings } from '../../features/cabinet/state/params.ts'
import type { GridfinityRecord, LabelList } from '../../features/gridfinity/model/types.ts'
import { emptyDesign as emptyKeycapTray } from '../../features/keycap-tray/model/presets.ts'
import { pocketWidth } from '../../features/keycap-tray/geometry/shapes.ts'
import type { Pocket, TrayDesign } from '../../features/keycap-tray/model/types.ts'
import type { DesignSummary } from '../../features/keycap-tray/service.ts'
import { emptyDesign as emptySwitchTray } from '../../features/switch-tray/model/defaults.ts'
import type { SwitchTraySummary } from '../../features/switch-tray/service.ts'
import type { SwitchTrayDesign } from '../../features/switch-tray/model/types.ts'
import { DEMO_BIN_ID, DEMO_PLATE_ID } from '../ids.ts'
import { storedAgo } from './dates.ts'

// ── Gridfinity ───────────────────────────────────────────────────────────────

const LISTS = {
  metric: 'demo-list-metric',
  bench: 'demo-list-bench',
} as const

const bin = (
  id: string, name: string, days: number, params: Partial<GridfinityBinParams>, notes?: string,
): GridfinityRecord => ({
  id, name, notes, kind: 'bin', params: { ...DEFAULT_BIN, ...params },
  createdAt: storedAgo(days + 6), updatedAt: storedAgo(days),
})

const CASE_LAYOUT: GridfinityPlacement[] = [
  { col: 0, row: 0, stack: [DEMO_BIN_ID] },
  { col: 1, row: 0, stack: [DEMO_BIN_ID] },
  { col: 2, row: 0, stack: ['demo-bin-driver-bits'] },
  { col: 2, row: 1, stack: ['demo-bin-driver-bits'] },
  { col: 4, row: 0, stack: ['demo-bin-m3-socket', 'demo-bin-m5-nuts'] },
  { col: 5, row: 0, stack: ['demo-bin-m3-socket', 'demo-bin-m5-nuts'] },
  { col: 4, row: 1, stack: ['demo-bin-m5-nuts', 'demo-bin-m3-socket'] },
  { col: 0, row: 2, stack: ['demo-bin-spanners'] },
  { col: 3, row: 2, stack: ['demo-bin-spanners'] },
]

const CASE: GridfinityBaseplateParams = {
  ...DEFAULT_BASEPLATE, container: 'systainer-s76-wide', layout: CASE_LAYOUT,
}

export const gridfinityDesigns = (): GridfinityRecord[] => [
  bin(DEMO_BIN_ID, 'M5 button heads', 1, {
    gridX: 1, gridY: 2, labelText: 'M5 x 12 Button', labelListId: LISTS.metric, labelSeparate: true,
  }, 'Two of these sit at the front of the hardware case.'),
  {
    id: DEMO_PLATE_ID, name: 'Hardware case', notes: 'Everything for the bench, in one Systainer.',
    kind: 'baseplate', params: { ...CASE }, createdAt: storedAgo(12), updatedAt: storedAgo(2),
  },
  bin('demo-bin-driver-bits', 'Driver bits', 4, {
    gridX: 2, gridY: 1, labelText: 'Driver bits', labelListId: LISTS.bench, compartmentsX: 2, labelSeparate: true,
  }),
  bin('demo-bin-m3-socket', 'M3 socket heads', 8, {
    gridX: 1, gridY: 1, heightUnits: 3, labelText: 'M3 x 8 Socket', labelListId: LISTS.metric,
  }),
  bin('demo-bin-m5-nuts', 'M5 hex nuts', 8, {
    gridX: 1, gridY: 1, heightUnits: 3, labelText: 'M5 Hex nuts', labelListId: LISTS.metric,
  }),
  bin('demo-bin-spanners', 'Small spanners', 15, {
    gridX: 3, gridY: 1, labelText: 'Spanners', labelListId: LISTS.bench, scoop: false,
  }),
]

export const labelLists = (): LabelList[] => [
  {
    id: LISTS.metric, name: 'Metric hardware',
    items: [
      'M3 x 8 Socket', 'M3 x 12 Socket', 'M4 x 10 Button', 'M5 x 12 Button', 'M5 x 20 Button',
      'M3 Hex nuts', 'M5 Hex nuts', 'M5 Washers',
    ],
    createdAt: storedAgo(30), updatedAt: storedAgo(9),
  },
  {
    id: LISTS.bench, name: 'Bench drawer',
    items: ['Driver bits', 'Hex keys', 'Spanners', 'Pencils', 'Blades', 'Feeler gauges'],
    createdAt: storedAgo(20), updatedAt: storedAgo(4),
  },
]

// ── Tray cabinets ────────────────────────────────────────────────────────────

const cabinet = (name: string, days: number, settings: Partial<CabinetSettings>) => ({
  name, params: { ...DEFAULT_CABINET_SETTINGS, ...settings, label: name }, updatedAt: storedAgo(days),
})

export const cabinets = () => [
  cabinet('Keycap wall', 3, { trayCount: 12, frenchCleat: true }),
  cabinet('Under-bench case', 21, { trayCount: 6, gapMm: 24 }),
]

// ── Trays ────────────────────────────────────────────────────────────────────

const KEYCAP_TRAY_ID = 'demo-keycap-tray'
const SWITCH_TRAY_ID = 'demo-switch-tray'

/** Key widths, front row first, laid out left to right. */
const KEYCAP_ROWS: readonly (readonly number[])[] = [
  [6.25, 1.25, 1.25, 1.25],
  [2.25, 2.75, 1.75, 1.5, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
]

function keycapTray(): TrayDesign {
  const base = emptyKeycapTray('Workday set, base kit')
  const wall = 2.2
  const pockets: Pocket[] = KEYCAP_ROWS.flatMap((row, r) => {
    let x = 18
    return row.map((units, c) => {
      const pocket: Pocket = {
        id: `demo-pocket-${r}-${c}`, units, x, y: 22 + r * (base.sizing.height + wall), label: `${units}u`,
      }
      x += pocketWidth(units, base.sizing) + wall
      return pocket
    })
  })
  return { ...base, id: KEYCAP_TRAY_ID, projectId: null, pockets }
}

export const keycapTrays = (): Record<string, TrayDesign> => ({ [KEYCAP_TRAY_ID]: keycapTray() })

export const keycapTraySummaries = (): DesignSummary[] => Object.values(keycapTrays()).map(tray => ({
  id: tray.id, projectId: null, projectName: null, name: tray.name, profileKind: tray.profile.kind,
  pocketCount: tray.pockets.length, createdAt: storedAgo(9), updatedAt: storedAgo(0, 3),
}))

export const switchTrays = (): Record<string, SwitchTrayDesign> => ({
  [SWITCH_TRAY_ID]: { ...emptySwitchTray('Switch samples'), id: SWITCH_TRAY_ID },
})

export const switchTraySummaries = (): SwitchTraySummary[] => Object.values(switchTrays()).map(tray => ({
  id: tray.id, name: tray.name, profileKind: tray.profile.kind, switchLabel: tray.switch.label,
  createdAt: storedAgo(18), updatedAt: storedAgo(6),
}))
