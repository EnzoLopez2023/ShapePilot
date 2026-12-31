// Library thumbnails for the demo, drawn rather than shipped.
//
// Each model is a handful of boxes in isometric, listed back to front, shaded on
// three faces the way a slicer's preview is lit. Millimetre-ish units; the
// drawing is fitted to its own extent.

/** x, y, z of the near-origin corner, then width, depth and height. */
export type IsoBox = readonly [x: number, y: number, z: number, w: number, d: number, h: number, color?: string]

const WIDTH = 480
const HEIGHT = 360
const MARGIN = 46
const COS = Math.cos(Math.PI / 6)

const project = (x: number, y: number, z: number): [number, number] => [(x - y) * COS, (x + y) / 2 - z]

/** `amount` below zero darkens toward black, above it lightens toward white. */
function shade(hex: string, amount: number): string {
  const target = amount < 0 ? 0 : 255
  const channels = [1, 3, 5].map(i => {
    const value = parseInt(hex.slice(i, i + 2), 16)
    return Math.round(value + (target - value) * Math.abs(amount)).toString(16).padStart(2, '0')
  })
  return `#${channels.join('')}`
}

function faces([x, y, z, w, d, h]: IsoBox): [number, number][][] {
  const [x1, y1, z1] = [x + w, y + d, z + h]
  return [
    [project(x, y, z1), project(x1, y, z1), project(x1, y1, z1), project(x, y1, z1)],
    [project(x, y1, z), project(x1, y1, z), project(x1, y1, z1), project(x, y1, z1)],
    [project(x1, y, z), project(x1, y1, z), project(x1, y1, z1), project(x1, y, z1)],
  ]
}

export function isoSvg(boxes: readonly IsoBox[], color: string, ground: string): string {
  const drawn = boxes.map(box => ({ faces: faces(box), color: box[6] ?? color }))
  const points = drawn.flatMap(box => box.faces.flat())
  const xs = points.map(p => p[0])
  const ys = points.map(p => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const scale = Math.min((WIDTH - 2 * MARGIN) / (x1 - x0), (HEIGHT - 2 * MARGIN) / (y1 - y0))
  const dx = (WIDTH - (x1 - x0) * scale) / 2
  const dy = (HEIGHT - (y1 - y0) * scale) / 2
  const at = ([x, y]: [number, number]) =>
    `${((x - x0) * scale + dx).toFixed(1)},${((y - y0) * scale + dy).toFixed(1)}`
  const polygons = drawn.flatMap(box => box.faces.map((face, i) => {
    const fill = shade(box.color, [0.22, -0.08, -0.3][i])
    return `<polygon points="${face.map(at).join(' ')}" fill="${fill}" stroke="${shade(box.color, -0.45)}" stroke-width="1.5" stroke-linejoin="round"/>`
  }))
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}">`
    + `<rect width="${WIDTH}" height="${HEIGHT}" fill="${ground}"/>${polygons.join('')}</svg>`
}

/** An open tray or bin: floor, back walls, whatever stands in it, then the front walls. */
export function openBox(
  x: number, y: number, w: number, d: number, h: number, inside: readonly IsoBox[] = [], color?: string,
): IsoBox[] {
  const t = 2
  return [
    [x, y, 0, w, d, 1, color],
    [x, y, 1, w, t, h - 1, color],
    [x, y + t, 1, t, d - t, h - 1, color],
    ...inside,
    [x + w - t, y + t, 1, t, d - 2 * t, h - 1, color],
    [x + t, y + d - t, 1, w - t, t, h - 1, color],
  ]
}
