// The demo's stand-in for the API: every read the app makes, answered from the
// invented data in ./samples. Loaded only once somebody opens the demo.
//
// A path this does not know is a 404, exactly as the server would say, and the
// pages that treat one as "nothing to show" do.
import { ApiRequestError } from '../services/errors.ts'
import { SHIPPED_DESIGNER_DEFAULTS } from '../features/settings/preferences.ts'
import type { SettingsResponse, ThemePreference } from '../features/settings/preferences.ts'
import { DEFAULT_THEME_PALETTE, isThemePaletteId } from '../../lib/contracts/themePalettes.ts'
import { ledgerOf, ownedOf } from '../../lib/contracts/filamentOrders.ts'
import { orderBook, printHistory, usageReport } from './samples/filaments.ts'
import * as library from './samples/library.ts'
import { maintenanceRecord } from './samples/maintenance.ts'
import * as workbench from './samples/workbench.ts'

const stored = (key: string): string | null => {
  try { return localStorage.getItem(key) } catch { return null }
}

/** The theme is this browser's own, so Settings has to report it rather than reset it. */
function settings(): SettingsResponse {
  const mode = stored('shapepilot:appearance')
  const palette = stored('shapepilot:palette')
  return {
    preferences: {
      themeMode: (['light', 'dark', 'system'] as const).find(m => m === mode) ?? 'light' satisfies ThemePreference,
      themePalette: isThemePaletteId(palette) ? palette : DEFAULT_THEME_PALETTE,
      units: 'mm',
      reducedMotion: 'system',
      designerDefaults: SHIPPED_DESIGNER_DEFAULTS,
    },
    profile: {
      tenantId: 'demo', oid: 'demo', displayName: 'Demo workspace', email: null, role: 'user', authSource: 'entra',
    },
  }
}

function byId<T>(records: Record<string, T>, id: string): T {
  const found = Object.hasOwn(records, id) ? records[id] : undefined
  if (found === undefined) throw new ApiRequestError(404, 'not_found', 'The demo has no such design.')
  return found
}

type Route = [pattern: RegExp, answer: (id: string, params: URLSearchParams) => unknown]

const ROUTES: readonly Route[] = [
  [/^\/settings$/, settings],

  [/^\/gridfinity\/designs$/, workbench.gridfinityDesigns],
  [/^\/gridfinity\/designs\/([^/]+)$/, id =>
    byId(Object.fromEntries(workbench.gridfinityDesigns().map(d => [d.id, d])), id)],
  [/^\/gridfinity\/label-lists$/, workbench.labelLists],
  [/^\/cabinets$/, workbench.cabinets],

  [/^\/library\/overview$/, library.overview],
  [/^\/library\/models$/, (_id, params) => library.modelPage(params)],
  [/^\/library\/model-ids$/, (_id, params) => library.modelIds(params)],
  [/^\/library\/models\/([^/]+)$/, library.model],
  [/^\/library\/matches$/, library.matches],
  [/^\/library\/collections$/, library.collections],
  [/^\/library\/duplicates$/, library.duplicates],
  [/^\/library\/plan$/, () => null],
  [/^\/library\/devices$/, () => []],
  [/^\/library\/thumbs\/([0-9a-f]{64})$/, library.thumbnail],

  [/^\/filaments$/, () => {
    const { orders, adjustments } = orderBook()
    const used = new Map(usageReport().colors.map(color => [color.key, color.grams]))
    return { owned: ownedOf(ledgerOf(orders, used, adjustments)) }
  }],
  [/^\/filaments\/orders$/, orderBook],
  [/^\/filaments\/usage$/, usageReport],
  [/^\/filaments\/usage\/prints$/, printHistory],
  [/^\/maintenance$/, maintenanceRecord],
  [/^\/notifications\/push$/, () => ({ enabled: false, publicKey: null, eligible: false })],

  [/^\/keycap-trays$/, workbench.keycapTraySummaries],
  [/^\/keycap-trays\/library\/pockets$/, () => []],
  [/^\/keycap-trays\/([^/]+)$/, id => byId(workbench.keycapTrays(), id)],
  [/^\/switch-trays$/, workbench.switchTraySummaries],
  [/^\/switch-trays\/([^/]+)$/, id => byId(workbench.switchTrays(), id)],
  [/^\/(?:tool-trays|keycap-projects|design-documents)$/, () => []],
]

/** The answer to `GET /api<path>`. Built fresh each time, so no page can edit another's copy. */
export function answerDemo(path: string): unknown {
  const url = new URL(path, 'http://demo.invalid')
  for (const [pattern, answer] of ROUTES) {
    const match = pattern.exec(url.pathname)
    if (match) return answer(decodeURIComponent(match[1] ?? ''), url.searchParams)
  }
  throw new ApiRequestError(404, 'not_found', 'The demo does not include this.')
}
