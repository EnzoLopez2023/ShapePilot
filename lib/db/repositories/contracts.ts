// Typed async repository contracts.
//
// Everything above lib/db talks to these. better-sqlite3 is synchronous, but
// the contracts are async so the storage engine can change without a rewrite of
// every route, and so nothing above this line can accidentally depend on
// synchronous statement execution.
import type { FilamentUsageMapping } from '../../contracts/filamentUsage.ts'
import type {
  FilamentOrder, FilamentOrderInput, FilamentOrderInvoice, FilamentRollAdjustment,
} from '../../contracts/filamentOrders.ts'
import type { ThemePaletteId } from '../../contracts/themePalettes.ts'
import type { ElementStatisticsRepository } from './elementStatisticsContract.ts'
import type { ElementDisplayRepository } from './elementDisplays.ts'
import type { LibraryRepository } from './library.ts'

export type { ElementStatisticsRepository } from './elementStatisticsContract.ts'

/** The only authorization key in the app. */
export interface Owner {
  readonly tenantId: string
  readonly oid: string
}

export type AppRole = 'user' | 'admin'

export interface Membership {
  tenantId: string
  oid: string
  role: AppRole
  displayName: string | null
  email: string | null
  createdAt: string
  updatedAt: string
}

export interface MembershipUpsert {
  owner: Owner
  displayName?: string | null
  email?: string | null
  /** Applied only when the membership row is created. */
  initialRole?: AppRole
}

export interface MembershipRepository {
  ensure(input: MembershipUpsert): Promise<Membership>
  find(owner: Owner): Promise<Membership | null>
  list(): Promise<Membership[]>
  setRole(owner: Owner, role: AppRole): Promise<Membership | null>
}

/**
 * How a designer opens before anyone touches it.
 *
 * One shape per designer rather than one shared shape, because the settings
 * are not the same question: a keycap tray has a build plate and a buffer
 * guide, the Bambu designer has a gizmo and a solid/hole mode, and offering
 * either one the other's controls would be offering a setting that does
 * nothing.
 */
export interface KeycapTrayDefaults {
  view: '2d' | '3d'
  snapMm: number
  gridMm: number
  showLabels: boolean
  showPlate: boolean
  showBuffer: boolean
  bufferMm: number
  imperial: boolean
  target: 'print' | 'cnc'
}

export interface ShaperDefaults {
  imperial: boolean
  snapMm: number
  gridMm: number
}

export interface BambuDefaults {
  imperial: boolean
  snapMm: number
  gizmo: 'translate' | 'rotate' | 'scale'
  addMode: 'solid' | 'hole'
}

export interface DesignerDefaults {
  keycapTray: KeycapTrayDefaults
  shaper: ShaperDefaults
  bambu: BambuDefaults
}

export interface AppPreferences {
  themeMode: 'light' | 'dark' | 'system'
  themePalette: ThemePaletteId
  units: 'mm' | 'in'
  reducedMotion: 'system' | 'reduce' | 'no-preference'
  designerDefaults: DesignerDefaults
}

export interface SettingsRepository {
  get(owner: Owner): Promise<AppPreferences | null>
  put(owner: Owner, preferences: AppPreferences): Promise<AppPreferences>
}

export interface AuditEventInput {
  owner: Owner | null
  category: string
  action: string
  outcome: 'success' | 'failure'
  httpMethod?: string | null
  httpPath?: string | null
  httpStatus?: number | null
  requestId?: string | null
  subject?: string | null
  detail?: unknown
}

export interface AuditEvent {
  id: string
  occurredAt: string
  actorTenantId: string | null
  actorOid: string | null
  category: string
  action: string
  outcome: string
  httpMethod: string | null
  httpPath: string | null
  httpStatus: number | null
  requestId: string | null
  subject: string | null
  detail: string | null
}

export interface AuditQuery {
  category?: string
  actor?: Owner
  limit?: number
  before?: string
}

export interface AuditRepository {
  record(event: AuditEventInput): Promise<void>
  list(query?: AuditQuery): Promise<AuditEvent[]>
}

// -- Keycap tray -------------------------------------------------------------
// Field names and value semantics are the pinned Hearth API contract.

export type TrayProfileKind = 'rect' | 'preset' | 'custom'

export interface PocketRecord {
  id: string
  units: number
  heightUnits: number
  x: number
  y: number
  rotationDeg: number
  mirrorX?: boolean
  flipY?: boolean
  isThrough: boolean
  shape?: 'rect' | 'iso-enter'
  label?: string
  labelMode: string
  depthMm?: number
  widthMm?: number
  heightMm?: number
  cornerRadiusMm?: number
  /** One post per 1u slot along this pocket, or absent when it has none. */
  locatingPosts?: { heightMm: number; outerDiameterMm: number; boreDiameterMm: number }
}

export interface TrayDesignRecord {
  id: string
  /** The keycap project this tray is cut for, or null when it stands alone. */
  projectId: string | null
  name: string
  notes?: string
  profile: { kind: TrayProfileKind } & Record<string, unknown>
  sizing: Record<string, unknown>
  floorThicknessMm: number
  pocketDepthMm: number
  engraveDepthMm: number
  /** Stacking posts, or absent when the tray has none. */
  cornerSpacers?: { heightMm: number; sizeMm: number; separate?: boolean }
  /** Raised tray-name text, or absent when the tray has none. */
  nameplate?: { heightMm: number; fontSizeMm: number; x: number; y: number }
  pockets: PocketRecord[]
  createdAt: string
  updatedAt: string
  revision: number
}

export interface TrayDesignSummary {
  id: string
  projectId: string | null
  /** Denormalised for the picker, which shows the project beside the tray. */
  projectName: string | null
  name: string
  notes?: string
  profileKind: TrayProfileKind
  pocketCount: number
  /** When the owner marked this tray printed by hand; absent if never. */
  printedAt?: string
  createdAt: string
  updatedAt: string
}

/** The write payload; matches what the client sends. */
export interface TrayDesignInput {
  name: string
  /** Null unassigns; undefined on update leaves the current link alone. */
  projectId?: string | null
  notes?: string | null
  profile: { kind?: unknown } & Record<string, unknown>
  sizing?: unknown
  floorThicknessMm?: number
  pocketDepthMm?: number
  engraveDepthMm?: number
  /** Null or absent clears the spacers; an object sets them. */
  cornerSpacers?: unknown
  /** Null or absent clears the nameplate; an object sets it. */
  nameplate?: unknown
  pockets?: PocketInput[]
}

export interface PocketInput {
  units: number
  heightUnits?: number
  x: number
  y: number
  rotationDeg?: number
  mirrorX?: boolean | null
  flipY?: boolean | null
  isThrough?: boolean
  shape?: 'rect' | 'iso-enter' | null
  label?: string | null
  labelMode?: string
  depthMm?: number | null
  widthMm?: number | null
  heightMm?: number | null
  cornerRadiusMm?: number | null
  /** Null or absent clears the posts; an object sets them. */
  locatingPosts?: unknown
}

export interface LibraryPocketRecord {
  id: string
  name: string
  units: number
  widthMm?: number
  heightMm?: number
  cornerRadiusMm?: number
  notes?: string
}

export interface LibraryPocketInput {
  name: string
  units?: number
  widthMm?: number | null
  heightMm?: number | null
  cornerRadiusMm?: number | null
  notes?: string | null
}

export interface KeycapTrayRepository {
  /**
   * `projectId` filters: a string selects one project, `null` selects the
   * unassigned trays, and omitting it returns everything.
   */
  listDesigns(owner: Owner, projectId?: string | null): Promise<TrayDesignSummary[]>
  getDesign(owner: Owner, id: string): Promise<TrayDesignRecord | null>
  createDesign(owner: Owner, input: TrayDesignInput): Promise<{ id: string }>
  updateDesign(owner: Owner, id: string, input: TrayDesignInput): Promise<boolean>
  /**
   * `projectId` retargets the copy: omitting it keeps the source's project,
   * `null` leaves the copy unassigned, and a string moves it to that project
   * (the route has already proved the caller owns it).
   */
  cloneDesign(
    owner: Owner, id: string, name?: string, projectId?: string | null,
  ): Promise<{ id: string } | null>
  deleteDesign(owner: Owner, id: string): Promise<boolean>
  /** Sets or (null) clears the manual printed mark. False when the tray is not the caller's. */
  setPrinted(owner: Owner, id: string, printedAt: string | null): Promise<boolean>
  listLibraryPockets(owner: Owner): Promise<LibraryPocketRecord[]>
  createLibraryPocket(owner: Owner, input: LibraryPocketInput): Promise<{ id: string }>
  deleteLibraryPocket(owner: Owner, id: string): Promise<boolean>
}

// -- switch trays -------------------------------------------------------------

/**
 * A switch tray, as stored. Unlike a keycap tray there is no cell list: every
 * cell is the same square, generated from `fill` against `profile`, so what
 * persists is what generates them.
 */
export interface SwitchTrayRecord {
  id: string
  name: string
  notes?: string
  profile: { kind: TrayProfileKind } & Record<string, unknown>
  /** Stored whole, not by id -- the user may have measured their own switches. */
  switch: Record<string, unknown>
  plate: Record<string, unknown>
  fill: Record<string, unknown>
  /** Posts under the plate, or absent when the tray does not stack. */
  feet?: Record<string, unknown>
  nameplate?: { heightMm: number; fontSizeMm: number; x: number; y: number }
  /** `"col,row"` of cells clicked out of the generated grid. */
  skippedCells?: string[]
  /** Override for the profile preset's own clear height, mm. */
  caseClearHeightMm?: number
  createdAt: string
  updatedAt: string
  revision: number
}

export interface SwitchTraySummary {
  id: string
  name: string
  notes?: string
  profileKind: TrayProfileKind
  /** Denormalised for the picker and the home page. */
  switchLabel: string
  createdAt: string
  updatedAt: string
}

/** The write payload; matches what the client sends. */
export interface SwitchTrayInput {
  name: string
  notes?: string | null
  profile: { kind?: unknown } & Record<string, unknown>
  switch: unknown
  plate: unknown
  fill: unknown
  /** Null or absent clears the feet; an object sets them. */
  feet?: unknown
  /** Null or absent clears the nameplate; an object sets it. */
  nameplate?: unknown
  skippedCells?: unknown
  caseClearHeightMm?: number | null
}

export interface SwitchTrayRepository {
  listDesigns(owner: Owner): Promise<SwitchTraySummary[]>
  getDesign(owner: Owner, id: string): Promise<SwitchTrayRecord | null>
  createDesign(owner: Owner, input: SwitchTrayInput): Promise<{ id: string }>
  updateDesign(owner: Owner, id: string, input: SwitchTrayInput): Promise<boolean>
  cloneDesign(owner: Owner, id: string, name?: string): Promise<{ id: string } | null>
  deleteDesign(owner: Owner, id: string): Promise<boolean>
}

export type GridfinityKind = 'bin' | 'baseplate'

export interface GridfinityDesignRecord {
  id: string
  name: string
  notes?: string
  kind: GridfinityKind
  /** Bin or baseplate parameters, by `kind`; validated on the way in. */
  params: Record<string, unknown>
  createdAt: string
  updatedAt: string
  revision: number
}

export interface GridfinityDesignSummary {
  id: string
  name: string
  notes?: string
  kind: GridfinityKind
  params: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

export interface GridfinityDesignInput {
  name: string
  notes?: string | null
  kind: GridfinityKind
  params: Record<string, unknown>
}

export interface GridfinityLabelList {
  id: string
  name: string
  items: string[]
  createdAt: string
  updatedAt: string
}

export interface GridfinityLabelListInput {
  name: string
  items: string[]
}

export interface GridfinityRepository {
  listDesigns(owner: Owner): Promise<GridfinityDesignSummary[]>
  getDesign(owner: Owner, id: string): Promise<GridfinityDesignRecord | null>
  createDesign(owner: Owner, input: GridfinityDesignInput): Promise<{ id: string }>
  updateDesign(owner: Owner, id: string, input: GridfinityDesignInput): Promise<boolean>
  cloneDesign(owner: Owner, id: string, name?: string): Promise<{ id: string } | null>
  deleteDesign(owner: Owner, id: string): Promise<boolean>
  /** Every list the owner has, giving them the built-in starter lists once. */
  listLabelLists(owner: Owner): Promise<GridfinityLabelList[]>
  getLabelList(owner: Owner, id: string): Promise<GridfinityLabelList | null>
  createLabelList(owner: Owner, input: GridfinityLabelListInput): Promise<{ id: string }>
  updateLabelList(owner: Owner, id: string, input: GridfinityLabelListInput): Promise<boolean>
  deleteLabelList(owner: Owner, id: string): Promise<boolean>
}

export interface CabinetDesign {
  name: string
  /** Cabinet parameters; the client rebuilds them field by field on load. */
  params: Record<string, unknown>
  updatedAt: string
}

export interface CabinetRepository {
  list(owner: Owner): Promise<CabinetDesign[]>
  /** Save under `name`, replacing any cabinet the owner already has by that name. */
  put(owner: Owner, name: string, params: Record<string, unknown>): Promise<void>
  remove(owner: Owner, name: string): Promise<boolean>
}

export interface ToolTrayRecord {
  id: string
  name: string
  notes?: string
  profile: { kind: TrayProfileKind } & Record<string, unknown>
  /** Underside to rim. Every pocket depth is measured DOWN from this. */
  heightMm: number
  layerHeightMm: number
  minFloorMm: number
  /**
   * The pockets, whole. Each carries its own ordered steps, so this is nested
   * rather than flat -- which is why it is one blob and not a row table.
   */
  pockets: Record<string, unknown>[]
  feet?: Record<string, unknown>
  /** What to do about the case's own underside lift recesses. */
  undersideReliefs?: string
  /** Override for the profile preset's own base-cavity height, mm. */
  caseClearHeightMm?: number
  createdAt: string
  updatedAt: string
  revision: number
}

export interface ToolTraySummary {
  id: string
  name: string
  notes?: string
  profileKind: TrayProfileKind
  /** Denormalised, so the list never parses the pockets blob to count them. */
  pocketCount: number
  createdAt: string
  updatedAt: string
}

/** The write payload; matches what the client sends. */
export interface ToolTrayInput {
  name: string
  notes?: string | null
  profile: { kind?: unknown } & Record<string, unknown>
  heightMm: unknown
  layerHeightMm: unknown
  minFloorMm: unknown
  pockets: unknown
  /** Null or absent clears the feet; an object sets them. */
  feet?: unknown
  undersideReliefs?: string | null
  caseClearHeightMm?: number | null
}

export interface ToolTrayRepository {
  listDesigns(owner: Owner): Promise<ToolTraySummary[]>
  getDesign(owner: Owner, id: string): Promise<ToolTrayRecord | null>
  createDesign(owner: Owner, input: ToolTrayInput): Promise<{ id: string }>
  updateDesign(owner: Owner, id: string, input: ToolTrayInput): Promise<boolean>
  cloneDesign(owner: Owner, id: string, name?: string): Promise<{ id: string } | null>
  deleteDesign(owner: Owner, id: string): Promise<boolean>
}

export class DuplicateLibraryPocketError extends Error {
  readonly pocketName: string
  constructor(pocketName: string) {
    super(`a pocket named "${pocketName}" already exists`)
    this.name = 'DuplicateLibraryPocketError'
    this.pocketName = pocketName
  }
}

export class InvalidProfileError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidProfileError'
  }
}



// -- Keycap projects ----------------------------------------------------------
// A project is one keycap set: what it holds, photographs of it, and the trays
// cut for it. The set is stored as line items rather than a size histogram, so
// the 1u(35) / 1.25u(5) breakdown is an aggregate the client derives and the
// legends -- the part a photo actually shows -- survive.

export type SetItemSource = 'manual' | 'photo'

export const SET_ITEM_SOURCES: readonly SetItemSource[] = ['manual', 'photo']

export interface SetItemRecord {
  id: string
  /** The cap's printed legend, when it has one. Blanks and modifiers may not. */
  legend?: string
  /** Cap width in u, the same vocabulary as a pocket. */
  units: number
  heightUnits: number
  shape?: 'rect' | 'iso-enter'
  /** How many identical caps this row stands for. */
  count: number
  /** 'Function keys', 'Numpad', 'Modifiers' -- free text, grouped in the UI. */
  group?: string
  color?: string
  source: SetItemSource
}

export interface SetItemInput {
  legend?: string | null
  units: number
  heightUnits?: number
  shape?: 'rect' | 'iso-enter' | null
  count?: number
  group?: string | null
  color?: string | null
  source?: SetItemSource
}

export interface ProjectPhotoRecord {
  hash: string
  caption?: string
  createdAt: string
}

export interface ProjectPhotoInput {
  hash: string
  caption?: string | null
}

/**
 * How many pockets of each size the project's trays already hold. Computed in
 * SQL rather than by reading every tray, and joined against the set items by
 * the same `(units, heightUnits, shape)` key the client groups on.
 */
export interface CoverageRow {
  units: number
  heightUnits: number
  shape: 'rect' | 'iso-enter' | null
  /** A quarter turn swaps a pocket's sides, so it is part of its footprint. */
  rotationDeg: number
  pockets: number
}

export interface KeycapProjectRecord {
  id: string
  name: string
  notes?: string
  setName?: string
  manufacturer?: string
  /** Cherry, SA, DSA -- the cap sculpt, not the tray outline. */
  capProfile?: string
  colorway?: string
  items: SetItemRecord[]
  photos: ProjectPhotoRecord[]
  coverage: CoverageRow[]
  createdAt: string
  updatedAt: string
}

export interface KeycapProjectSummary {
  id: string
  name: string
  setName?: string
  capProfile?: string
  colorway?: string
  /** Sum of `count` across the set items, not the number of rows. */
  capCount: number
  trayCount: number
  photoCount: number
  createdAt: string
  updatedAt: string
}

export interface KeycapProjectInput {
  name: string
  notes?: string | null
  setName?: string | null
  manufacturer?: string | null
  capProfile?: string | null
  colorway?: string | null
  /** Replaces the whole set on update, the way pockets replace on a tray. */
  items?: SetItemInput[]
}

export interface KeycapProjectRepository {
  list(owner: Owner): Promise<KeycapProjectSummary[]>
  /**
   * `excludeTrayId` leaves one tray out of `coverage`. The designer holds that
   * tray's pockets in memory, unsaved edits and all, and counting the stale
   * saved copy as well would double them.
   */
  get(owner: Owner, id: string, excludeTrayId?: string): Promise<KeycapProjectRecord | null>
  create(owner: Owner, input: KeycapProjectInput): Promise<{ id: string }>
  update(owner: Owner, id: string, input: KeycapProjectInput): Promise<boolean>
  /** Cascades items and photos; the project's trays survive, unassigned. */
  remove(owner: Owner, id: string): Promise<boolean>
  addPhoto(owner: Owner, id: string, photo: ProjectPhotoInput): Promise<boolean>
  removePhoto(owner: Owner, id: string, hash: string): Promise<boolean>
}

export class TooManyPhotosError extends Error {
  constructor(limit: number) {
    super(`a project holds at most ${limit} photos`)
    this.name = 'TooManyPhotosError'
  }
}

// -- Design documents ---------------------------------------------------------
// Shared by the Shaper, Bambu and Playground sub-apps. The scene tree crosses
// this boundary as already-validated JSON: server/validation/designDocument.ts
// rebuilds it before anything reaches a transaction, so the repository stores a
// string and never inspects it.

export type DesignDocumentKind = 'shaper' | 'bambu' | 'playground'

export const DESIGN_DOCUMENT_KINDS: readonly DesignDocumentKind[] =
  ['shaper', 'bambu', 'playground']

export interface DesignDocumentRecord {
  id: string
  kind: DesignDocumentKind
  name: string
  notes: string | null
  /** The serialised scene. Opaque here by design. */
  docJson: string
  createdAt: string
  updatedAt: string
}

export interface DesignDocumentSummary {
  id: string
  kind: DesignDocumentKind
  name: string
  notes: string | null
  /** Cheap enough to compute on write and worth having in a picker. */
  objectCount: number
  createdAt: string
  updatedAt: string
}

export interface DesignDocumentInput {
  kind: DesignDocumentKind
  name: string
  notes?: string | null
  docJson: string
  objectCount: number
}

export interface DesignDocumentRepository {
  list(owner: Owner, kind?: DesignDocumentKind): Promise<DesignDocumentSummary[]>
  get(owner: Owner, id: string): Promise<DesignDocumentRecord | null>
  create(owner: Owner, input: DesignDocumentInput): Promise<{ id: string }>
  update(owner: Owner, id: string, input: DesignDocumentInput): Promise<boolean>
  /** `kind` retargets the copy, which is how "continue in Bambu Designer" works. */
  clone(owner: Owner, id: string, name?: string, kind?: DesignDocumentKind): Promise<{ id: string } | null>
  remove(owner: Owner, id: string): Promise<boolean>
}


// -- Design assets ------------------------------------------------------------
// Metadata only. The bytes live behind the artifact store; this records which
// owner has which content hash, so a lookup can be scoped by owner rather than
// letting a hash act as a bearer token for anyone who guesses it.

export type DesignAssetFormat =
  | 'stl' | 'obj' | 'svg' | 'dxf' | '3mf'
  | 'png' | 'jpeg' | 'webp'

export const DESIGN_ASSET_FORMATS: readonly DesignAssetFormat[] =
  ['stl', 'obj', 'svg', 'dxf', '3mf', 'png', 'jpeg', 'webp']

/**
 * Reference photographs rather than geometry -- a picture of a keycap set,
 * read by the assistant to propose that set's inventory. They live here rather
 * than in a table of their own because everything that makes the asset store
 * the right home for imported bytes is true of them too: content-addressed,
 * owner-scoped, out of the backup manifest, and safe to lose. `importFile` in
 * src/import/index.ts still refuses them; only the photo uploader offers them.
 */
export const IMAGE_ASSET_FORMATS: readonly DesignAssetFormat[] =
  ['png', 'jpeg', 'webp']

export const isImageAssetFormat = (format: string): format is DesignAssetFormat =>
  (IMAGE_ASSET_FORMATS as readonly string[]).includes(format)

export interface DesignAssetRecord {
  hash: string
  filename: string
  format: DesignAssetFormat
  byteLength: number
  createdAt: string
}

export interface DesignAssetInput {
  hash: string
  filename: string
  format: DesignAssetFormat
  byteLength: number
}

export interface DesignAssetRepository {
  list(owner: Owner): Promise<DesignAssetRecord[]>
  find(owner: Owner, hash: string): Promise<DesignAssetRecord | null>
  /** Idempotent: re-uploading identical content is a no-op by construction. */
  record(owner: Owner, input: DesignAssetInput): Promise<DesignAssetRecord>
}

/**
 * One filament the account owns, in one of the forms it is sold in. `key` names
 * a row in the committed catalogue (lib/contracts/bambuFilaments.ts); the
 * database holds it as an opaque string and the route is what proves it real.
 */
export interface FilamentInventoryEntry {
  key: string
  variant: 'spool' | 'refill'
  /** How many are on the shelf. At least 1: owning none is an absent entry. */
  quantity: number
}

/** What a kilogram of one catalogue line costs this account. */
export interface FilamentPrice {
  /** `<brand>/<material>/<type>`, naming a line in the committed catalogue. */
  line: string
  pricePerKg: number
  /** ISO 4217, upper case. Nothing converts between currencies. */
  currency: string
}

export interface FilamentPriceRepository {
  list(owner: Owner): Promise<FilamentPrice[]>
  /** Replace every price, as the inventory beside it is replaced. */
  replace(owner: Owner, prices: readonly FilamentPrice[]): Promise<FilamentPrice[]>
}

/**
 * What an account bought. Orders are the inventory: rolls on hand, grams left
 * and cost per kilogram are derived from them (lib/contracts/filamentOrders.ts).
 */
export interface FilamentOrderRepository {
  /** Every order, oldest first, each with its lines in invoice order. */
  list(owner: Owner): Promise<FilamentOrder[]>
  /**
   * Store one order. Resolves null when the account already has an order with
   * this order number -- the same invoice uploaded twice.
   */
  create(owner: Owner, order: FilamentOrderInput): Promise<FilamentOrder | null>
  /** False when there was no such order for this account. */
  delete(owner: Owner, id: string): Promise<boolean>
  /** Set the day an order arrived, or null for not yet. Null when there was no such order. */
  setDelivered(owner: Owner, id: string, deliveredAt: string | null): Promise<FilamentOrder | null>
  /** Name the stored file kept with an order; replaces any before it. False when no such order. */
  attachInvoice(owner: Owner, id: string, invoice: FilamentOrderInvoice & { hash: string }): Promise<boolean>
  /** Where an order's kept file is, or null when it has none (or is not this account's). */
  findInvoice(owner: Owner, id: string): Promise<
    { hash: string; filename: string; contentType: FilamentOrderInvoice['contentType'] } | null>
  listAdjustments(owner: Owner): Promise<FilamentRollAdjustment[]>
  /** Set how many rolls of a colour are marked used up; 0 clears the mark. */
  setAdjustment(owner: Owner, key: string, finished: number): Promise<FilamentRollAdjustment[]>
}

export interface FilamentInventoryRepository {
  list(owner: Owner): Promise<FilamentInventoryEntry[]>
  /**
   * Replace the whole inventory, exactly as a project's set items are replaced:
   * the client edits a list and sends the list, and a half-applied inventory is
   * never a state the database can be in.
   */
  replace(
    owner: Owner, entries: readonly FilamentInventoryEntry[],
  ): Promise<FilamentInventoryEntry[]>
}

/**
 * How the account works its X2D. Owner-scoped singleton: absent until the
 * account says when the printer entered service, because every due date on the
 * calendar is counted from that day and there is nothing sensible to guess.
 */
export interface MaintenanceProfile {
  /** `YYYY-MM-DD`, the day the printer entered service. */
  commissionedOn: string
  usageTier: 'high' | 'regular' | 'low'
  filamentWear: 'standard' | 'abrasive'
  /** Rolls through the filament cutter since the blade was last checked. */
  rollsUsed: number
}

/** One logged service. `taskKey` names a row in lib/contracts/x2dMaintenance.ts. */
export interface MaintenanceEvent {
  id: number
  taskKey: string
  /** `YYYY-MM-DD`. The day the work was done, which is not always today. */
  performedOn: string
  note: string | null
  createdAt: string
}

export interface MaintenanceEventInput {
  taskKey: string
  performedOn: string
  note?: string | null
}

export interface MaintenanceRepository {
  /** Null until the account has told us when the printer entered service. */
  readProfile(owner: Owner): Promise<MaintenanceProfile | null>
  /** Create or replace the profile wholesale; it is four fields and one row. */
  writeProfile(owner: Owner, profile: MaintenanceProfile): Promise<MaintenanceProfile>
  /** Newest first, so the log reads as a log and the due dates are at the top. */
  listEvents(owner: Owner): Promise<MaintenanceEvent[]>
  logEvent(owner: Owner, input: MaintenanceEventInput): Promise<MaintenanceEvent>
  /** Undo a mis-logged service. False when the row is absent or another owner's. */
  deleteEvent(owner: Owner, id: number): Promise<boolean>
}

/**
 * Hand-made links from a print's reported filament to a catalogue colour.
 * Replaced wholesale, like the inventory: the page edits the list and sends it.
 */
export interface FilamentUsageMappingRepository {
  list(owner: Owner): Promise<FilamentUsageMapping[]>
  replace(owner: Owner, mappings: readonly FilamentUsageMapping[]): Promise<FilamentUsageMapping[]>
}

export interface PushSubscriptionInput {
  endpoint: string
  keys: { p256dh: string; auth: string }
  userAgent?: string | null
}

export interface StoredPushSubscription extends PushSubscriptionInput {
  owner: Owner
  lastSentAt: string | null
}

export interface PushRepository {
  /**
   * Save a browser's subscription for this owner. An endpoint is one browser, so
   * saving one another account already holds moves it: the browser now belongs
   * to whoever signed in on it last.
   */
  subscribe(owner: Owner, input: PushSubscriptionInput): Promise<void>
  /** Remove one of this owner's subscriptions. False if it was not theirs. */
  unsubscribe(owner: Owner, endpoint: string): Promise<boolean>
  /** Remove a subscription the push service says no longer exists. */
  forget(endpoint: string): Promise<void>
  listForOwner(owner: Owner): Promise<StoredPushSubscription[]>
  /** Every owner with at least one subscription. */
  listOwners(): Promise<Owner[]>
  markSent(endpoint: string, at: string): Promise<void>
  /** Colours this owner has already been told to reorder. */
  alertedKeys(owner: Owner): Promise<string[]>
  /** Record colours newly told about, and clear ones that no longer need it. */
  updateAlerts(owner: Owner, add: readonly string[], clear: readonly string[]): Promise<void>
}

export interface Repositories {
  memberships: MembershipRepository
  settings: SettingsRepository
  audit: AuditRepository
  keycapTrays: KeycapTrayRepository
  switchTrays: SwitchTrayRepository
  toolTrays: ToolTrayRepository
  gridfinity: GridfinityRepository
  cabinets: CabinetRepository
  keycapProjects: KeycapProjectRepository
  designDocuments: DesignDocumentRepository
  designAssets: DesignAssetRepository
  filaments: FilamentInventoryRepository
  filamentPrices: FilamentPriceRepository
  filamentOrders: FilamentOrderRepository
  elementStatistics: ElementStatisticsRepository
  elementDisplays: ElementDisplayRepository
  maintenance: MaintenanceRepository
  filamentUsageMappings: FilamentUsageMappingRepository
  push: PushRepository
  library: LibraryRepository
}
