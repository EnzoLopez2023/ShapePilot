import assert from 'node:assert/strict'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import {
  MIGRATIONS,
  MigrationError,
  codeLedger,
  migrate,
  readAppliedMigrations,
} from '../lib/db/migrate.ts'
import { applyConnectionPragmas } from '../lib/db/connection.ts'
import {
  ensurePreMigrationSnapshot, snapshotRequiredFor,
} from '../lib/recovery/preMigrationBackup.ts'

/**
 * The migration lineage this release ships.
 *
 * Updating this list is a deliberate acknowledgement, not a formality. Once a
 * new migration has applied in production, `migrate()` refuses to start any
 * image whose ledger is shorter (SCHEMA_AHEAD_OF_CODE), so CI's automatic
 * image rollback no longer has a working previous image to fall back to. The
 * checks below still prove the *data* stays readable by a prior release's
 * queries -- which is what makes a manual, deliberate rollback recoverable --
 * but the automatic path must be treated as unavailable for that deploy.
 *
 * The runbook -- take a snapshot first, and how to recover deliberately if
 * verification fails -- is "Deploys that add a migration" in docs/DEPLOYMENT.md.
 */
const ROLLBACK_COMPATIBLE_LEDGER = [
  {
    ordinal: 0,
    id: '001-initial',
    name: 'initial schema',
    checksum: '3016a633c7fff84a0220eb5f168610c4be05f5f2be4ddc4c4f75f12d86818d94',
  },
  {
    ordinal: 1,
    id: '002-app-identity',
    name: 'app identity markers',
    checksum: '8c544e56627040b6a2cd397454b4b5611e89f49b50345342db29364271e5114b',
  },
  {
    ordinal: 2,
    id: '003-design-documents',
    name: 'design documents',
    checksum: '4b7e7414f4d6db453f12e001b62f7a1dafec6fb9702078928453650399ff94ba',
  },
  {
    ordinal: 3,
    id: '004-design-assets',
    name: 'design assets',
    checksum: '9c0980e90616e1feb6472810d01e372d48216c5935b33a73617e88241621dc41',
  },
  {
    ordinal: 4,
    id: '005-keycap-projects',
    name: 'keycap projects',
    checksum: '02153a8d3de7b95e1076b191cf270d74bfc410639fcee65143ba4ea05b0c477f',
  },
  {
    ordinal: 5,
    id: '006-corner-spacers',
    name: 'keycap tray corner spacers',
    checksum: 'cc144e6ca091fdd0728f696137eae14fb41a1c538011636dd9db4bc1ce742f5a',
  },
  {
    ordinal: 6,
    id: '007-locating-posts',
    name: 'keycap tray locating posts',
    checksum: '26299d4beb0ab40cc7a35190f0600c3634862fecfa0fb6f925497c8d899d898f',
  },
  {
    ordinal: 7,
    id: '008-tray-nameplate',
    name: 'keycap tray nameplate',
    checksum: '432089c5e289ebb88ed7d7b697ec1b144029d10098a116075281f24a65cb4790',
  },
  {
    ordinal: 8,
    id: '009-filament-inventory',
    name: 'filament inventory',
    checksum: '9d9a08f37de27964da0a9c3fec9904dc0ec0e36ee9536d8e3166582388dfd6bd',
  },
  {
    ordinal: 9,
    id: '010-switch-trays',
    name: 'switch trays',
    checksum: 'c7ab92c4b21c54a619a2eb5b8aacf040ca28448285dc51aa94c0c195c7437489',
  },
  {
    ordinal: 10,
    id: '011-tool-trays',
    name: 'tool trays',
    checksum: '8d1eb2e4d5fe39db42cf9aa731a9ec9748955e98a06e1030909393d2992fb361',
  },
  {
    ordinal: 11,
    id: '012-element-statistics',
    name: 'EL-ement statistics',
    checksum: 'a365f8e40ade0f91a49b3248fe3f478a3d66c7cb24dd45e6af6c838a30d1318c',
  },
  {
    ordinal: 12,
    id: '013-x2d-maintenance',
    name: 'X2D maintenance calendar',
    checksum: '6aaf1f92a7a92d2422ed2ac097106fc0d8c4192805c707a3fdea3bc095d5354a',
  },
  {
    ordinal: 13,
    id: '014-filament-quantity',
    name: 'filament quantity',
    checksum: '395ef9fb005cb97f0bef536bcead8354714239b087570b98dc15e795da8292a6',
  },
  {
    ordinal: 14,
    id: '015-filament-usage-mappings',
    name: 'filament usage mappings',
    checksum: '7a18b102737a0fca39567aebf7aadf14faa5b44fb797c2071bd81de117d7fd8b',
  },
  {
    ordinal: 15,
    id: '016-push-notifications',
    name: 'push notifications',
    checksum: '1e1ce0c3aa940b6c5aa679b6d30a7a3d2bf6b480b62e27e0b48693d91d43081a',
  },
  {
    ordinal: 16,
    id: '017-filament-prices',
    name: 'filament prices',
    checksum: '435ddae65151d7351e450580c9be9fec3446ef1bfd03ff4225cd58317efb5933',
  },
  {
    ordinal: 17,
    id: '018-element-displays',
    name: 'revocable current-job displays',
    checksum: 'f44fc7362cb2bc0bf71af82c2b8600cf710ae7113c82002cd7f7be92781de156',
  },
  {
    ordinal: 18,
    id: '019-filament-orders',
    name: 'filament orders',
    checksum: 'dafcf8a06870f66ba3c4b57901fc0e5992df8eb6ec374cfcfe264df9a2a71ca2',
  },
  {
    ordinal: 19,
    id: '020-library',
    name: 'model library',
    checksum: '6a1255da0945135d471bd7d89547d8611f3a9b18b4d2b7f29fa1c881581c09ab',
  },
  {
    ordinal: 20,
    id: '021-gridfinity',
    name: 'gridfinity',
    checksum: 'd91a70c3cc366b942f5ef41e2e8dabeeedd04da8445a642d276f8db9b7895ac8',
  },
  {
    ordinal: 21,
    id: '022-tray-printed',
    name: 'keycap tray printed mark',
    checksum: '15c1f1e6135775010afaba8ad079106ed926fba2e1c8459d8bea8a0541fa126a',
  },
  {
    ordinal: 22,
    id: '023-cabinet-designs',
    name: 'cabinet designs',
    checksum: 'cffa7689de7f9ea6b075754c1e6719a84eec1263b8f724139c57dbf3a44433ab',
  },
  {
    ordinal: 23,
    id: '024-filament-delivery',
    name: 'filament order delivery',
    checksum: '3872be084901315bae1ac3283e92adc897b91d59f6e4c906bce0dc89dd602b76',
  },
] as const

const REQUIRED_TABLES = [
  'app_identity',
  'app_memberships',
  'app_settings',
  'audit_events',
  'cabinet_designs',
  'design_assets',
  'design_documents',
  'element_statistics_connections',
  'element_statistics_settings',
  'element_statistics_sync_state',
  'element_statistics_jobs',
  'element_statistics_telemetry',
  'element_statistics_events',
  'element_displays',
  'filament_inventory',
  'filament_orders',
  'filament_order_lines',
  'filament_prices',
  'filament_roll_adjustments',
  'filament_usage_mappings',
  'gridfinity_designs',
  'gridfinity_label_lists',
  'gridfinity_label_seeds',
  'filament_reorder_alerts',
  'maintenance_events',
  'maintenance_profile',
  'push_subscriptions',
  'keycap_pocket_library',
  'library_collection_models',
  'library_collections',
  'library_devices',
  'library_files',
  'library_models',
  'library_prints',
  'library_state',
  'library_thumbs',
  'keycap_project_photos',
  'keycap_projects',
  'keycap_set_items',
  'keycap_tray_designs',
  'keycap_tray_pockets',
  'legacy_import_rows',
  'legacy_import_runs',
  'switch_tray_designs',
  'tool_tray_designs',
  'schema_migrations',
] as const

interface Arguments {
  profile: 'sqlite-one-worker'
  initial: boolean
}

function parseArguments(args: string[]): Arguments {
  let profile: string | undefined
  let initial = false
  for (let index = 0; index < args.length; index += 1) {
    const flag = args[index]
    if (flag === '--initial') {
      if (initial) throw new Error('--initial may be supplied only once')
      initial = true
      continue
    }
    if (flag !== '--profile' || profile !== undefined || args[index + 1] == null) {
      throw new Error(`invalid argument near ${flag ?? '<end>'}`)
    }
    profile = args[index + 1]
    index += 1
  }
  if (profile !== 'sqlite-one-worker') {
    throw new Error('ShapePilot requires --profile sqlite-one-worker')
  }
  return { profile, initial }
}

function seedRepresentativeData(database: Database.Database): number {
  database.prepare(`
    INSERT INTO app_memberships (tenant_id, oid, role, display_name, email)
    VALUES (?, ?, 'admin', 'Migration Fixture', 'fixture@example.invalid')
  `).run('52188f12-db6b-46c6-88ff-08c802f0ed3b', 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee')
  const design = database.prepare(`
    INSERT INTO keycap_tray_designs (
      owner_tenant_id, owner_oid, name, profile_kind, profile_json, sizing_json
    ) VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    '52188f12-db6b-46c6-88ff-08c802f0ed3b',
    'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
    'Compatibility fixture',
    'rect',
    '{"widthMm":120,"heightMm":80,"cornerMm":4}',
    '{"unit":"mm"}',
  )
  database.prepare(`
    INSERT INTO keycap_tray_pockets (
      design_id, units, height_units, x_mm, y_mm, shape, sort_order
    ) VALUES (?, 1, 1, 12, 16, 'mx', 0)
  `).run(design.lastInsertRowid)
  database.prepare(`
    INSERT INTO keycap_pocket_library (
      owner_tenant_id, owner_oid, name, units, width_mm, height_mm
    ) VALUES (?, ?, 'Fixture pocket', 1, 14, 14)
  `).run('52188f12-db6b-46c6-88ff-08c802f0ed3b', 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee')
  return Number(design.lastInsertRowid)
}

function assertCandidate(database: Database.Database, designId: number): void {
  assert.equal(database.pragma('integrity_check', { simple: true }), 'ok')
  assert.deepEqual(database.pragma('foreign_key_check'), [])
  assert.equal(
    String(database.pragma('journal_mode', { simple: true })).toLowerCase(),
    'delete',
  )
  const tables = new Set(
    (database.prepare(`
      SELECT name FROM sqlite_schema
      WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
    `).all() as { name: string }[]).map(({ name }) => name),
  )
  for (const table of REQUIRED_TABLES) {
    assert.equal(tables.has(table), true, `candidate schema is missing ${table}`)
  }

  database.prepare(`
    INSERT INTO keycap_tray_pockets (
      design_id, units, height_units, x_mm, y_mm, shape, sort_order
    ) VALUES (?, 2, 1, 24, 16, 'mx', 1)
  `).run(designId)
}

function assertPriorReleaseReads(database: Database.Database, designId: number): void {
  database.pragma('query_only = ON')
  const design = database.prepare(`
    SELECT id, owner_tenant_id, owner_oid, name, profile_kind, profile_json,
           sizing_json, floor_mm, depth_mm, engrave_mm, created_at, updated_at
    FROM keycap_tray_designs WHERE id = ?
  `).get(designId) as { name: string } | undefined
  const pockets = database.prepare(`
    SELECT id, design_id, units, height_units, x_mm, y_mm, rotation_deg,
           is_through, label, label_mode, depth_mm, width_mm, height_mm,
           corner_mm, sort_order, mirror_x, shape
    FROM keycap_tray_pockets WHERE design_id = ? ORDER BY sort_order, id
  `).all(designId)
  assert.equal(design?.name, 'Compatibility fixture')
  assert.equal(pockets.length, 2)
}

/**
 * The other half of the migration contract: production must not be able to
 * change a schema it has not copied first.
 *
 * Asserted here, on every deploy, rather than trusted. The runtime guard lives
 * in lib/recovery/preMigrationBackup.ts and is what makes the snapshot
 * automatic; this proves the guard is still armed in the image about to ship,
 * against a database one release behind — the exact shape production will be in
 * when this release starts.
 */
async function assertSnapshotGuardArmed(root: string): Promise<void> {
  assert.equal(snapshotRequiredFor('production'), true,
    'production must require a pre-migration snapshot')
  assert.equal(snapshotRequiredFor('development'), false,
    'development must not require an artifact store to run migrations')

  const path = join(root, 'one-release-behind.db')
  const behind = new Database(path)
  try {
    applyConnectionPragmas(behind, 2_000, path)
    migrate(behind, MIGRATIONS.slice(0, -1))
  } finally {
    behind.close()
  }

  await assert.rejects(
    () => ensurePreMigrationSnapshot({
      databasePath: path,
      openStore: null,
      appVersion: 'deploy-check',
      buildId: 'deploy-check',
      sourceCommit: 'deploy-check',
      required: true,
    }),
    (error: unknown) =>
      error instanceof Error && /Refusing to change the schema/.test(error.message),
    'a pending migration with no artifact store must refuse to change the schema',
  )

  // ...and the refusal really did leave the database alone.
  const after = new Database(path, { readonly: true, fileMustExist: true })
  try {
    assert.equal(
      readAppliedMigrations(after).length, MIGRATIONS.length - 1,
      'the refused start must not have applied anything',
    )
  } finally {
    after.close()
  }
}

export async function runMigrationCheck(options: Arguments): Promise<Record<string, unknown>> {
  assert.deepEqual(
    codeLedger(),
    ROLLBACK_COMPATIBLE_LEDGER,
    'migration lineage changed; automatic image rollback needs a new compatibility fixture',
  )

  const root = await mkdtemp(join(await realpath(tmpdir()), 'shapepilot-migration-'))
  const path = join(root, 'previous-release.db')
  let database: Database.Database | null = null
  try {
    database = new Database(path)
    applyConnectionPragmas(database, 2_000, path)
    migrate(database, MIGRATIONS.slice(0, -1))
    const designId = seedRepresentativeData(database)

    const upgrade = database.transaction(() => migrate(database as Database.Database, MIGRATIONS))()
    assert.deepEqual(upgrade.applied, [MIGRATIONS.at(-1)?.id])
    assert.deepEqual(migrate(database, MIGRATIONS).applied, [])
    assert.throws(() => migrate(database as Database.Database, MIGRATIONS.slice(0, -1)),
      (error: unknown) => error instanceof MigrationError && error.code === 'SCHEMA_AHEAD_OF_CODE',
      'additive data compatibility must not bypass the old image schema-ahead refusal')
    assertCandidate(database, designId)
    assertPriorReleaseReads(database, designId)
    await assertSnapshotGuardArmed(root)

    return {
      status: 'ok',
      profile: options.profile,
      initial: options.initial,
      priorReleaseCompatible: true,
      snapshotGuardArmed: true,
      migrations: readAppliedMigrations(database).map(({ id, checksum }) => ({ id, checksum })),
      requiredTables: REQUIRED_TABLES,
    }
  } finally {
    database?.close()
    await rm(root, { recursive: true, force: true })
  }
}

try {
  const result = await runMigrationCheck(parseArguments(process.argv.slice(2)))
  console.log(JSON.stringify(result))
} catch (error) {
  console.error(
    `Migration compatibility check failed: ${error instanceof Error ? error.message : error}`,
  )
  process.exitCode = 1
}
