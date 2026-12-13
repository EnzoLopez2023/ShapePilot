import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { applyDedupe, autoDedupe, planDedupe } from '../src/dedupe.js'
import { undoBatch } from '../src/fsops.js'
import { fixture } from './helpers.js'

function modelFolder(lib, rel, json, files) {
  const dir = join(lib, rel)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'model.json'), JSON.stringify({ schema: 1, tags: [], notes: '', status: 'inbox', ...json }))
  for (const [name, data] of Object.entries(files)) writeFileSync(join(dir, name), data)
  return dir
}

const read = (dir) => JSON.parse(readFileSync(join(dir, 'model.json'), 'utf8'))

test('folders of one MakerWorld design fold into the filed, oldest one', () => {
  const { lib, config } = fixture()
  const mw = (modelId) => ({ site: 'makerworld', url: null, modelId })
  modelFolder(lib, 'Workshop/Block 2', { id: 'aaaaaaaa-0002', title: 'Block', createdAt: '2026-09-01', source: mw('US1'), status: 'want', tags: ['a'], notes: 'first' }, { 'S2.3mf': 'one' })
  modelFolder(lib, 'Workshop/Block 3', { id: 'aaaaaaaa-0003', title: 'Block', createdAt: '2026-12-05', source: mw('US1'), status: 'printed', tags: ['b'] }, { 'S2.3mf': 'two', 'photo.jpg': 'jpg' })
  modelFolder(lib, '_Inbox/Block', { id: 'aaaaaaaa-0001', title: 'Block', createdAt: '2026-08-01', source: mw('US1'), notes: 'inbox' }, { 'S2.3mf': 'one' })
  modelFolder(lib, 'X2D/Other', { id: 'bbbbbbbb-0001', title: 'Other', createdAt: '2026-08-01', source: mw('US2') }, { 'o.3mf': 'o' })
  modelFolder(lib, 'X2D/Other 2', { id: 'bbbbbbbb-0002', title: 'Other copy', createdAt: '2026-09-01', source: mw('US3') }, { 'o.3mf': 'o2' })

  const groups = planDedupe(config)
  assert.equal(groups.length, 1, 'different designs stay apart')
  assert.equal(groups[0].keep.dir, join(lib, 'Workshop/Block 2'), 'filed beats _Inbox, then oldest')

  const { batch, results } = applyDedupe(config, groups)
  assert.deepEqual(results.map((r) => [r.ok, r.keep, r.moved, r.duplicates]), [[true, 'Workshop/Block', 2, 1]])
  const kept = join(lib, 'Workshop/Block')
  assert.deepEqual(readdirSync(kept).sort(), ['S2 2.3mf', 'S2.3mf', 'model.json', 'photo.jpg'])
  assert.ok(!existsSync(join(lib, 'Workshop/Block 3')) && !existsSync(join(lib, '_Inbox/Block')))
  const json = read(kept)
  assert.equal(json.id, 'aaaaaaaa-0002')
  assert.equal(json.status, 'printed')
  assert.deepEqual(json.tags, ['a', 'b'])
  assert.equal(json.notes, 'first\n\ninbox')
  assert.deepEqual(json.mergedFrom.sort(), ['aaaaaaaa-0001', 'aaaaaaaa-0003'])
  assert.equal(planDedupe(config).length, 0, 'nothing left to merge')

  undoBatch(lib, batch)
  assert.ok(existsSync(join(lib, 'Workshop/Block 2/S2.3mf')) && existsSync(join(lib, 'Workshop/Block 3/photo.jpg')) && existsSync(join(lib, '_Inbox/Block/S2.3mf')))
  assert.equal(read(join(lib, 'Workshop/Block 2')).mergedFrom, undefined)
})

test('same-title copies fold together, but never generic titles or two different designs', () => {
  const { lib, config } = fixture()
  modelFolder(lib, 'ShapePilot/Womier', { id: 'cccccccc-0001', title: 'Womier - Brown', createdAt: '2026-10-01' }, { 'w.3mf': 'v1' })
  modelFolder(lib, 'Systainer/Womier', { id: 'cccccccc-0002', title: 'Womier – brown', createdAt: '2026-11-01', source: { site: 'makerworld', modelId: 'US9' } }, { 'w.3mf': 'v2' })
  modelFolder(lib, '_Archive/Untitled model', { id: 'dddddddd-0001', title: 'Untitled model', createdAt: '2026-10-01' }, { 'u.3mf': 'u1' })
  modelFolder(lib, 'Systainer/Untitled model', { id: 'dddddddd-0002', title: 'Untitled model', createdAt: '2026-10-02' }, { 'u.3mf': 'u2' })
  modelFolder(lib, 'X2D/Stand', { id: 'eeeeeeee-0001', title: 'Stand', createdAt: '2026-10-01', source: { modelId: 'US1' } }, { 's.3mf': 's1' })
  modelFolder(lib, 'X2D/Stand 2', { id: 'eeeeeeee-0002', title: 'Stand', createdAt: '2026-10-02', source: { modelId: 'US2' } }, { 's.3mf': 's2' })

  const groups = planDedupe(config, { by: 'title' })
  assert.deepEqual(groups.map((g) => [g.keep.json.id, g.merge.map((m) => m.json.id)]), [['cccccccc-0001', ['cccccccc-0002']]])
  applyDedupe(config, groups)
  const json = read(join(lib, 'ShapePilot/Womier'))
  assert.equal(json.source.modelId, 'US9', 'the MakerWorld link is kept')
  assert.deepEqual(readdirSync(join(lib, 'ShapePilot/Womier')).sort(), ['model.json', 'w 2.3mf', 'w.3mf'])
})

test('sync merges both kinds on its own, and never redoes a merge that was undone', () => {
  const { lib, config } = fixture()
  modelFolder(lib, 'X2D/Riser', { id: 'ffffffff-0001', title: 'Riser', createdAt: '2026-10-01', source: { modelId: 'US5' } }, { 'r.3mf': 'r1' })
  modelFolder(lib, 'X2D/Riser 2', { id: 'ffffffff-0002', title: 'Riser v2', createdAt: '2026-10-02', source: { modelId: 'US5' } }, { 'r.3mf': 'r2' })
  modelFolder(lib, 'ShapePilot/Tray', { id: 'ffffffff-0003', title: 'Tray A', createdAt: '2026-10-01' }, { 't.3mf': 't1' })
  modelFolder(lib, 'Systainer/Tray A', { id: 'ffffffff-0004', title: 'Tray A', createdAt: '2026-10-02' }, { 't.3mf': 't2' })

  const merged = autoDedupe(config)
  assert.deepEqual(merged.map((m) => [m.ok, m.keep]), [[true, 'X2D/Riser'], [true, 'ShapePilot/Tray']])
  assert.deepEqual(autoDedupe(config), [], 'a second sync has nothing to do')

  undoBatch(lib, merged[1].batch)
  assert.ok(existsSync(join(lib, 'Systainer/Tray A/t.3mf')))
  assert.deepEqual(autoDedupe(config), [], 'the undone pair stays apart')
  assert.ok(existsSync(join(lib, 'Systainer/Tray A/t.3mf')))
})
