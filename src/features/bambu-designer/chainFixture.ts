// A stand-in for the painted chain: one 10 mm tall wall in five mirrored
// bands. The real file is not ours to publish.
import { strToU8, zipSync } from 'fflate'

/** Filament 2 outside, 3 inside that, 1 in the middle -- as the real file numbers them. */
const BANDS = [[0, 1, '8'], [1, 3, '0C'], [3, 7, '4'], [7, 9, '0C'], [9, 10, '8']] as const

export const CHAIN_SETTINGS = {
  filament_colour: ['#042F56', '#FFFFFF', '#545454'],
  filament_multi_colour: ['#042F56', '#FFFFFF', '#545454'],
  filament_settings_id: ['Matte', 'Basic A', 'Basic B'],
  filament_self_index: ['1', '2', '3'],
  filament_notes: '',
  nozzle_temperature: ['210', '220', '230'],
  // Three long, but the printer's: it must not grow with the filaments.
  machine_something: ['a', 'b', 'c'],
  different_settings_to_system: ['layer', 'f1', 'f2', 'f3', 'printer'],
  flush_volumes_matrix: ['0', '588', '262', '170', '0', '108', '130', '471', '0'],
  flush_volumes_vector: ['1', '1', '2', '2', '3', '3'],
}

export function chainFixture(options: { bands?: readonly (readonly [number, number, string])[] } = {}): Uint8Array<ArrayBuffer> {
  const vertices: string[] = []
  const triangles: string[] = []
  for (const [from, to, code] of options.bands ?? BANDS) {
    const at = vertices.length
    // Modelled lying on its side; the component stands it up.
    for (const [x, z] of [[0, from], [5, from], [5, to], [0, to]]) vertices.push(`<vertex x="${x}" y="${z - 5}" z="0"/>`)
    triangles.push(`<triangle v1="${at}" v2="${at + 1}" v3="${at + 2}" paint_color="${code}"/>`,
      `<triangle v1="${at}" v2="${at + 2}" v3="${at + 3}" paint_color="${code}"/>`)
  }
  const files = {
    '3D/3dmodel.model': '<model><resources><object id="9" type="model"><components>'
      + '<component p:path="/3D/Objects/chain.model" objectid="4" transform="1 0 0 0 0 1 0 -1 0 0 0 0"/>'
      + '</components></object></resources><build>'
      + '<item objectid="9" transform="1 0 0 0 1 0 0 0 1 128 129 5" printable="1"/></build></model>',
    '3D/Objects/chain.model': `<model><resources><object id="4" type="model"><mesh><vertices>${vertices.join('')}`
      + `</vertices><triangles>${triangles.join('')}</triangles></mesh></object></resources></model>`,
    'Metadata/project_settings.config': JSON.stringify(CHAIN_SETTINGS),
    'Metadata/model_settings.config': '<config><plate><metadata key="filament_maps" value="1 1 1"/></plate></config>',
    'Metadata/plate_1.png': 'picture',
  }
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])))
}
