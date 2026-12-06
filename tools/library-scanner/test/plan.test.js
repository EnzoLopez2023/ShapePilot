import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { ScanCache, scanAll } from '../src/scan.js'
import { applyPlan, buildPlan } from '../src/plan.js'
import { listBatches, undoBatch } from '../src/fsops.js'
import { fixture } from './helpers.js'

function tree(dir, prefix = '') {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? tree(join(dir, e.name), `${prefix}${e.name}/`) : [`${prefix}${e.name}`],
  ).sort()
}

test('migration plan files everything, dedupes, and undo restores the original layout', () => {
  const { lib, dl, config } = fixture()
  const before = { lib: tree(lib), dl: tree(dl) }
  const cache = new ScanCache(config.cacheDir)
  const { records } = scanAll(config, { cache })
  const plan = buildPlan(config, records)
  const byTitle = Object.fromEntries(plan.models.map((m) => [m.title, m]))

  assert.equal(byTitle['Systainer Latch'].category, 'Festool', 'category guessed from name')
  assert.equal(byTitle['Systainer Latch'].status, 'printed')
  assert.equal(byTitle['Big Tray'].category, 'ShapePilot')
  assert.equal(byTitle['Old'].category, '_Archive')
  assert.equal(byTitle['AMS Riser'].category, 'X2D')
  assert.ok(plan.skipped.some((s) => s.path.endsWith('Mixed')), 'mixed folder is left alone')
  assert.ok(plan.skipped.some((s) => s.path.endsWith('Recent.stl')), 'unsettled download is left alone')
  assert.ok(!plan.models.some((m) => m.moves.some((mv) => mv.from.includes('Pictures for source generation'))))

  // Nothing moved yet.
  assert.deepEqual(tree(lib), before.lib)

  const result = applyPlan(config, plan)
  assert.ok(result.results.every((r) => r.ok), JSON.stringify(result.results))
  const after = tree(lib)
  for (const expected of [
    '_Inbox/foo bar/Foo Bar.3mf',
    '_Inbox/foo bar/model.json',
    'Festool/Systainer Latch/Systainer Latch.stl',
    'Festool/Sub Model/A.stl',
    'Festool/Sub Model/photo.jpg',
    'Festool/Sub Model/model.json',
    '_Archive/Old/Old.stl',
    'X2D/AMS Riser/AMS Thing.3mf',
    'ShapePilot/Big Tray/Tray.stl',
    '_Inbox/New Thing/New Thing.3mf',
    '_Inbox/Kit/A.stl',
    '_Inbox/Kit/readme.txt',
    'Pictures for source generation/ref.stl',
    'settings.pdf',
  ]) {
    assert.ok(after.includes(expected), `missing ${expected}\n${after.join('\n')}`)
  }
  assert.ok(!after.some((p) => p.startsWith('Review/') || p.startsWith('Printed/')), 'emptied legacy folders are removed')
  assert.ok(after.includes('X2D/P2S Toolbox/Lid.stl') && after.includes('X2D/P2S Toolbox/Hinge.stl'), after.join('\n'))
  assert.ok(!existsSync(join(lib, 'X2D stuff')), 'nested empty subfolders are pruned with their parent')
  const latchJson = JSON.parse(readFileSync(join(lib, 'Festool/Systainer Latch/model.json'), 'utf8'))
  assert.equal(latchJson.status, 'printed')
  const fooJson = JSON.parse(readFileSync(join(lib, '_Inbox/foo bar/model.json'), 'utf8'))
  assert.equal(fooJson.source.site, 'makerworld')
  assert.equal(fooJson.designer, 'Maker')

  // Downloads: models gone (duplicates in Trash), personal files untouched.
  assert.deepEqual(tree(dl).sort(), ['Mixed/part.stl', 'Mixed/setup.exe', 'Recent.stl', 'Statements/march.pdf', 'lab.zip'])
  const trashed = readdirSync(config.trashDir)
  assert.ok(trashed.includes('Kit.zip'))
  assert.ok(trashed.includes('Systainer Latch (1).stl'))
  assert.ok(trashed.includes('foo+bar (2).3mf'))

  // A second plan finds nothing left to do.
  const again = buildPlan(config, scanAll(config, { cache }).records)
  assert.equal(again.models.length, 0, JSON.stringify(again.models.map((m) => m.title)))

  const [batch] = listBatches(lib)
  assert.equal(batch.batch, result.batch)
  undoBatch(lib, result.batch)
  // Finder litter (.DS_Store) inside pruned folders is not restored; macOS recreates it.
  const noLitter = (paths) => paths.filter((p) => !p.endsWith('.DS_Store'))
  assert.deepEqual(noLitter(tree(lib).filter((p) => !p.startsWith('_Library/'))), noLitter(before.lib))
  assert.deepEqual(tree(dl), before.dl)
  assert.deepEqual(readdirSync(config.trashDir), [])
})

test('intake-only mode files downloads without touching legacy folders', () => {
  const { lib, config } = fixture()
  const cache = new ScanCache(config.cacheDir)
  const plan = buildPlan(config, scanAll(config, { cache }).records, { intakeOnly: true })
  assert.ok(plan.models.every((m) => m.origin === 'intake'))
  // The download duplicate of the library latch is trashed rather than filed.
  const latch = plan.models.find((m) => m.trash.some((t) => t.path.endsWith('Systainer Latch (1).stl')))
  assert.ok(latch)
  const result = applyPlan(config, plan, { kind: 'intake' })
  assert.ok(result.results.every((r) => r.ok))
  assert.ok(existsSync(join(lib, 'Review', 'foo+bar.3mf')), 'legacy folders untouched by intake')
  assert.ok(existsSync(join(lib, '_Inbox', 'New Thing', 'New Thing.3mf')))
})

test('dry run logs nothing and moves nothing', () => {
  const { lib, config } = fixture()
  const before = tree(lib)
  const plan = buildPlan(config, scanAll(config, { cache: new ScanCache(config.cacheDir) }).records)
  const result = applyPlan(config, plan, { dryRun: true })
  assert.ok(result.ops > 0)
  assert.deepEqual(tree(lib), before)
})

test('a download with the same title as a library model stays separate without matching evidence', async () => {
  const { mkdirSync, writeFileSync, utimesSync } = await import('node:fs')
  const { fixture: makeFixture, bambuThreeMf, cubeTris } = await import('./helpers.js')
  const { lib, dl, config } = makeFixture()
  const old = new Date(Date.now() - 3600_000)
  const put = (path, data) => {
    mkdirSync(join(path, '..'), { recursive: true })
    writeFileSync(path, data)
    utimesSync(path, old, old)
  }
  // Same generic title, different geometry, no MakerWorld id: different things.
  put(join(lib, 'Review', 'tray a.3mf'), bambuThreeMf({ title: 'Demo Tray', designer: '', tris: cubeTris(21), modelId: null }))
  put(join(dl, 'tray b.3mf'), bambuThreeMf({ title: 'Demo Tray', designer: '', tris: cubeTris(22), modelId: null }))
  const plan = buildPlan(config, scanAll(config, { cache: new ScanCache(config.cacheDir) }).records)
  const trays = plan.models.filter((m) => m.title.startsWith('Demo Tray'))
  assert.equal(trays.length, 2, JSON.stringify(trays.map((t) => [t.title, t.origin])))
  assert.notEqual(trays[0].dest, trays[1].dest)
})

test('a re-saved download of a library model joins that model instead of making "Title 2"', async () => {
  const { mkdirSync, writeFileSync, utimesSync } = await import('node:fs')
  const { bambuThreeMf, cubeTris } = await import('./helpers.js')
  const { lib, dl, config } = fixture()
  const old = new Date(Date.now() - 3600_000)
  const put = (path, data) => {
    mkdirSync(join(path, '..'), { recursive: true })
    writeFileSync(path, data)
    utimesSync(path, old, old)
  }
  const intake = () => {
    const plan = buildPlan(config, scanAll(config, { cache: new ScanCache(config.cacheDir) }).records, { intakeOnly: true })
    const result = applyPlan(config, plan, { kind: 'intake' })
    assert.ok(result.results.every((r) => r.ok), JSON.stringify(result.results))
    return plan
  }

  put(join(dl, 'S2.3mf'), bambuThreeMf({ title: 'Sanding Block', tris: cubeTris(30), modelId: 'US777' }))
  intake()
  const home = join(lib, '_Inbox', 'Sanding Block')
  assert.ok(existsSync(join(home, 'S2.3mf')), tree(lib).join('\n'))
  // Filed into a category by the user, as the inbox does.
  const { renameSync } = await import('node:fs')
  mkdirSync(join(lib, 'Workshop'))
  renameSync(home, join(lib, 'Workshop', 'Sanding Block'))
  const filed = join(lib, 'Workshop', 'Sanding Block')
  const { id } = JSON.parse(readFileSync(join(filed, 'model.json'), 'utf8'))

  // Same MakerWorld design re-sliced (different bytes, different plate), and the same shape with no id.
  put(join(dl, 'S2.3mf'), bambuThreeMf({ title: 'Sanding Block', sliced: true, tris: cubeTris(31), modelId: 'US777' }))
  put(join(dl, 'Sanding block copy', 'block.3mf'), bambuThreeMf({ title: 'Something else', tris: cubeTris(30), modelId: null }))
  // A different design with the same title stays its own model.
  put(join(dl, 'other.3mf'), bambuThreeMf({ title: 'Sanding Block', tris: cubeTris(32), modelId: 'US888' }))
  const plan = intake()

  const joined = plan.models.filter((m) => m.joins === id)
  assert.equal(joined.length, 2, JSON.stringify(plan.models.map((m) => [m.title, m.dest, m.joins])))
  assert.ok(joined.every((m) => m.dest === filed && m.category === 'Workshop' && m.title === 'Sanding Block'))
  const files = tree(filed)
  assert.ok(files.includes('S2.3mf') && files.includes('S2 2.3mf') && files.includes('Block.3mf') && files.length === 4, files.join('\n'))
  assert.equal(JSON.parse(readFileSync(join(filed, 'model.json'), 'utf8')).id, id, 'model.json kept')
  assert.ok(!tree(lib).some((p) => /Sanding Block 2\//.test(p)), tree(lib).join('\n'))
  assert.ok(existsSync(join(lib, '_Inbox', 'Sanding Block', 'Other.3mf')), tree(lib).join('\n'))
  assert.ok(!existsSync(join(dl, 'Sanding block copy')), 'emptied download folder removed')
})
