// Folds model folders that hold the same MakerWorld design into one. Before
// intake matched downloads to existing models, every re-download of a design
// became its own "Title 2", "Title 3" folder. The kept folder records the
// others' ids in model.json `mergedFrom`, so ShapePilot moves their prints,
// collections and favorite over on the next sync. Undo from History.

import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename, dirname, join, relative, sep } from 'node:path'
import { MODEL_JSON, readModelJson, serializeModelJson } from './modeljson.js'
import { walkModelJsons } from './models.js'
import { OpLog, move, readLog, rewrite, trash } from './fsops.js'
import { isGenericTitle, safeComponent } from './names.js'

const STATUS_RANK = { printed: 5, failed: 4, queued: 3, want: 3, inbox: 2, skip: 1 }
const UNFILED = new Set(['_Inbox', '_Archive'])
const LITTER = new Set(['.DS_Store', 'Icon\r', 'desktop.ini', 'Thumbs.db'])

const pairKey = (a, b) => [a, b].sort().join('|')

/** Pairs of model ids whose merge was undone from History: the person wants them apart. */
function keptApart(root) {
  const log = readLog(root)
  const undone = new Set(log.filter((e) => e.op === 'undo').map((e) => e.undoes))
  const apart = new Set()
  for (const e of log) {
    if (e.op !== 'merge' || !undone.has(e.batch)) continue
    for (const id of e.merged ?? []) apart.add(pairKey(e.keep, id))
  }
  return apart
}

/** Both passes, as every sync runs them: MakerWorld designs first, then same titles. */
export function autoDedupe(config) {
  const merged = []
  for (const by of ['design', 'title']) {
    const groups = planDedupe(config, { by })
    if (!groups.length) continue
    const { batch, results } = applyDedupe(config, groups)
    merged.push(...results.map((r) => ({ ...r, batch })))
  }
  return merged
}

const titleKey = (title) => String(title ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/**
 * Groups of duplicate model folders; the first of each is the one kept.
 * `by: 'design'` groups on the MakerWorld id; `by: 'title'` on the title, never
 * a generic one ("Untitled model") nor two different MakerWorld designs.
 */
export function planDedupe(config, { by = 'design' } = {}) {
  const root = config.libraryRoot
  const apart = keptApart(root)
  const byDesign = new Map()
  for (const dir of walkModelJsons(root)) {
    const json = readModelJson(dir)
    const design = by === 'title'
      ? (isGenericTitle(json?.title) ? null : titleKey(json.title))
      : json?.source?.modelId
    if (!design) continue
    if (!byDesign.has(design)) byDesign.set(design, [])
    byDesign.get(design).push({ dir, json, category: relative(root, dir).split(sep)[0] })
  }
  const groups = []
  for (const [design, items] of byDesign) {
    if (items.length < 2) continue
    if (by === 'title' && new Set(items.map((i) => i.json.source?.modelId).filter(Boolean)).size > 1) continue
    // Keep a filed copy over one still in _Inbox/_Archive, then the oldest, then the unnumbered name.
    items.sort((a, b) =>
      Number(UNFILED.has(a.category)) - Number(UNFILED.has(b.category)) ||
      String(a.json.createdAt ?? '').localeCompare(String(b.json.createdAt ?? '')) ||
      Number(/ \d+$/.test(basename(a.dir))) - Number(/ \d+$/.test(basename(b.dir))) ||
      a.dir.localeCompare(b.dir))
    const [keep, ...rest] = items
    const merge = rest.filter((m) => !apart.has(pairKey(keep.json.id, m.json.id)))
    if (merge.length) groups.push({ design, keep, merge })
  }
  return groups.sort((a, b) => a.keep.dir.localeCompare(b.keep.dir))
}

function filesBelow(dir) {
  const out = []
  const stack = [dir]
  while (stack.length) {
    const current = stack.pop()
    for (const e of readdirSync(current, { withFileTypes: true })) {
      if (LITTER.has(e.name) || e.name.startsWith('._')) continue
      const full = join(current, e.name)
      if (e.isDirectory()) stack.push(full)
      else if (!(current === dir && e.name === MODEL_JSON)) out.push(full)
    }
  }
  return out
}

const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')

function mergedJson(keep, merge) {
  const all = [keep.json, ...merge.map((m) => m.json)]
  const best = all.reduce((a, b) => ((STATUS_RANK[b.status] ?? 0) > (STATUS_RANK[a.status] ?? 0) ? b : a))
  const notes = [...new Set(all.map((j) => (j.notes ?? '').trim()).filter(Boolean))].join('\n\n')
  const first = (key) => all.find((j) => j[key])?.[key] ?? null
  return {
    ...keep.json,
    status: best.status ?? keep.json.status,
    tags: [...new Set(all.flatMap((j) => j.tags ?? []))],
    notes,
    designer: first('designer'),
    license: first('license'),
    description: first('description'),
    source: {
      ...(keep.json.source?.modelId ? keep.json.source : all.find((j) => j.source?.modelId)?.source ?? keep.json.source),
      url: all.find((j) => j.source?.url)?.source.url ?? null,
    },
    mergedFrom: [...new Set([...(keep.json.mergedFrom ?? []), ...merge.flatMap((m) => [m.json.id, ...(m.json.mergedFrom ?? [])])])],
  }
}

/** Applies the groups: moves files into the kept folder, trashes byte-identical copies and the emptied folders. */
export function applyDedupe(config, groups, { dryRun = false } = {}) {
  const log = new OpLog(config.libraryRoot, { dryRun })
  const record = log.record.bind(log)
  log.record = (op) => record({ ...op, kind: 'dedupe' })
  const results = []
  for (const group of groups) {
    const { keep, merge } = group
    try {
      const known = new Set(filesBelow(keep.dir).map(sha))
      let moved = 0
      let duplicates = 0
      for (const other of merge) {
        for (const file of filesBelow(other.dir)) {
          const hash = sha(file)
          if (known.has(hash)) {
            trash(log, file, config.trashDir, `identical to a file in ${relative(config.libraryRoot, keep.dir)}`)
            duplicates += 1
          } else {
            move(log, file, join(keep.dir, relative(other.dir, file)))
            known.add(hash)
            moved += 1
          }
        }
        trash(log, other.dir, config.trashDir, `merged into ${relative(config.libraryRoot, keep.dir)}`)
      }
      // "Title 2" kept because it is the oldest: drop the number once the plain name is free.
      let dir = keep.dir
      const plain = join(dirname(dir), safeComponent(keep.json.title ?? ''))
      if (keep.json.title && plain !== dir && /^.+ \d+$/.test(basename(dir)) && !existsSync(plain) && !dryRun) {
        dir = move(log, dir, plain)
      }
      rewrite(log, join(dir, MODEL_JSON), serializeModelJson(mergedJson(keep, merge)))
      log.record({ op: 'merge', keep: keep.json.id, merged: merge.map((m) => m.json.id) })
      results.push({ ok: true, design: group.design, keep: relative(config.libraryRoot, dir), merged: merge.length, moved, duplicates })
    } catch (err) {
      results.push({ ok: false, design: group.design, keep: relative(config.libraryRoot, keep.dir), error: err.message })
    }
  }
  return { batch: log.batch, results }
}

