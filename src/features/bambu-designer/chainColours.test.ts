import { strFromU8, unzipSync, zipSync } from 'fflate'
import { expect, test } from 'vitest'
import { CHAIN_SETTINGS, chainFixture } from './chainFixture.ts'
import {
  CHAIN_BANDS, CHAIN_COLOUR_LABELS, NOT_A_CHAIN, chainDefaults, flushVolume, readChain, recolourChain, repaint,
} from './chainColours.ts'

const COLOURS = ['#C12E1F', '#F4EE2A', '#0A2989', '#00AE42', '#FFFFFF']
const text = (files: Record<string, Uint8Array>, name: string) => strFromU8(files[name])
/** The paint of each fixture band, bottom to top. */
const paint = (files: Record<string, Uint8Array>) =>
  [...text(files, '3D/Objects/chain.model').matchAll(/paint_color="([^"]+)"/g)].map(m => m[1]).filter((_, i) => i % 2 === 0)
const recolour = (count: number) =>
  unzipSync(new Uint8Array(recolourChain(readChain(chainFixture()), COLOURS.slice(0, count))))
const settings = (files: Record<string, Uint8Array>) =>
  JSON.parse(text(files, 'Metadata/project_settings.config')) as Record<string, string[]>

test('the bands are found by height, whichever filament each one uses', () => {
  const chain = readChain(chainFixture())
  expect(chain.filaments).toEqual([2, 3, 1])
  expect(chain.colours).toEqual(['#FFFFFF', '#545454', '#042F56'])
  expect(chain.midZ).toBeCloseTo(5)
  expect(chain.bandsMm.reduce((a, b) => a + b)).toBeCloseTo(10)
})

test('three colours only change the filament list, not the paint', () => {
  const files = recolour(3)
  expect(paint(files)).toEqual(['8', '0C', '4', '0C', '8'])
  // Filament 1 is the middle, 2 the top and underside, 3 the bands between.
  expect(settings(files).filament_colour).toEqual(['#0A2989', '#C12E1F', '#F4EE2A'])
})

test('four colours give the lower half its own, five split off the underside', () => {
  expect(paint(recolour(4))).toEqual(['1C', '1C', '4', '0C', '8'])
  expect(settings(recolour(4)).filament_colour).toEqual(['#0A2989', '#C12E1F', '#F4EE2A', '#00AE42'])
  expect(paint(recolour(5))).toEqual(['2C', '1C', '4', '0C', '8'])
  expect(settings(recolour(5)).filament_colour).toEqual(['#0A2989', '#C12E1F', '#F4EE2A', '#00AE42', '#FFFFFF'])
})

test('nothing but colour changes: layout, meshes and pictures pass through', () => {
  const before = unzipSync(chainFixture())
  const after = recolour(5)
  expect(Object.keys(after)).toEqual(Object.keys(before))
  expect(text(after, '3D/3dmodel.model')).toBe(text(before, '3D/3dmodel.model'))
  expect(text(after, 'Metadata/plate_1.png')).toBe('picture')
  const bare = (files: Record<string, Uint8Array>) =>
    text(files, '3D/Objects/chain.model').replace(/paint_color="[^"]+"/g, '')
  expect(bare(after)).toBe(bare(before))
})

test('every per-filament setting grows with the filaments, and nothing else does', () => {
  const s = settings(recolour(5))
  // Filament 4 prints like the shoulder it was split from (3), filament 5 like the outside (2).
  expect(s.nozzle_temperature).toEqual(['210', '220', '230', '230', '220'])
  expect(s.filament_settings_id).toEqual(['Matte', 'Basic A', 'Basic B', 'Basic B', 'Basic A'])
  expect(s.filament_self_index).toEqual(['1', '2', '3', '4', '5'])
  expect(s.different_settings_to_system).toEqual(['layer', 'f1', 'f2', 'f3', 'f3', 'f2', 'printer'])
  expect(s.flush_volumes_vector).toEqual(['1', '1', '2', '2', '3', '3', '3', '3', '2', '2'])
  expect(s.flush_volumes_matrix).toHaveLength(25)
  expect(s.machine_something).toEqual(CHAIN_SETTINGS.machine_something)
  expect(text(recolour(5), 'Metadata/model_settings.config')).toContain('value="1 1 1 1 1"')
})

test('purge volumes match the ones Bambu Studio wrote for the same colours', () => {
  const c = CHAIN_SETTINGS.filament_colour
  expect(c.flatMap(from => c.map(to => from === to ? '0' : String(flushVolume(from, to)))))
    .toEqual(CHAIN_SETTINGS.flush_volumes_matrix)
})

test('a split triangle keeps its splits and changes only the leaves asked for', () => {
  const corners = [[0, 0, 0], [1, 0, 0], [0, 0, 10]] as const
  // A code from the real file, split several levels deep.
  const same = '44440C44344343'
  expect(repaint(same, corners, f => f)).toBe(same)
  // Split across all three edges: the last-stored child is the first corner's.
  const seen: number[] = []
  expect(repaint('84883', corners, (f, v) => { seen.push((v[0][2] + v[1][2] + v[2][2]) / 3); return f === 1 ? 5 : f }))
    .toBe('82C883')
  expect(Math.max(...seen)).toBeCloseTo(20 / 3)
  expect(() => repaint('3', corners, f => f)).toThrow(/cannot read/)
  expect(() => repaint('88', corners, f => f)).toThrow(/cannot read/)
})

test('a file that is not the banded chain is refused in words', () => {
  expect(() => readChain(new Uint8Array([1, 2, 3]))).toThrow('not a 3MF')
  expect(() => readChain(zipSync({ 'a.txt': new Uint8Array(1) }))).toThrow(NOT_A_CHAIN)
  // Three colours, but stacked rather than mirrored.
  expect(() => readChain(chainFixture({ bands: [[0, 3, '8'], [3, 6, '0C'], [6, 10, '4']] }))).toThrow(NOT_A_CHAIN)
  // Two colours.
  expect(() => readChain(chainFixture({ bands: [[0, 3, '8'], [3, 7, '4'], [7, 10, '8']] }))).toThrow(NOT_A_CHAIN)
})

test('the choice of count starts from the colours in the file', () => {
  const chain = readChain(chainFixture())
  expect(chainDefaults(chain, 3)).toEqual(['#FFFFFF', '#545454', '#042F56'])
  expect(chainDefaults(chain, 5)).toEqual(['#FFFFFF', '#545454', '#042F56', '#545454', '#FFFFFF'])
  for (const n of [3, 4, 5] as const) {
    expect(CHAIN_COLOUR_LABELS[n]).toHaveLength(n)
    expect(new Set(CHAIN_BANDS[n]).size).toBe(n)
  }
  expect(() => recolourChain(chain, ['#FFFFFF'])).toThrow(/3, 4 or 5/)
})
