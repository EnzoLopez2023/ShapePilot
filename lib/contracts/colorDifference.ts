// How different two colours look, as a number.
//
// CIEDE2000, because the plain RGB distance is wrong exactly where filament
// needs it right: it calls two navies as far apart as a navy and a black. Below
// about 2 a person cannot tell two swatches apart; past about 10 anyone can.

type Lab = readonly [number, number, number]

const linear = (channel: number): number => {
  const c = channel / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/** CIE Lab (D65) of `#RRGGBB`. */
export function labOf(hex: string): Lab {
  const [r, g, b] = [1, 3, 5].map(at => linear(parseInt(hex.slice(at, at + 2), 16)))
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (t * (24389 / 27) + 16) / 116)
  const x = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047)
  const y = f(0.2126729 * r + 0.7151522 * g + 0.072175 * b)
  const z = f((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

const RAD = Math.PI / 180

/** CIEDE2000 between two Lab colours (kL = kC = kH = 1). */
export function deltaE2000([l1, a1, b1]: Lab, [l2, a2, b2]: Lab): number {
  const meanC = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2
  const g = 0.5 * (1 - Math.sqrt(meanC ** 7 / (meanC ** 7 + 25 ** 7)))
  const ap1 = a1 * (1 + g)
  const ap2 = a2 * (1 + g)
  const c1 = Math.hypot(ap1, b1)
  const c2 = Math.hypot(ap2, b2)
  const hue = (a: number, b: number) => (a === 0 && b === 0 ? 0 : (Math.atan2(b, a) / RAD + 360) % 360)
  const h1 = hue(ap1, b1)
  const h2 = hue(ap2, b2)
  const grey = c1 * c2 === 0

  let dh = grey ? 0 : h2 - h1
  if (dh > 180) dh -= 360
  else if (dh < -180) dh += 360
  const dL = l2 - l1
  const dC = c2 - c1
  const dH = 2 * Math.sqrt(c1 * c2) * Math.sin((dh / 2) * RAD)

  const l = (l1 + l2) / 2
  const c = (c1 + c2) / 2
  const h = grey ? h1 + h2
    : Math.abs(h1 - h2) <= 180 ? (h1 + h2) / 2
      : (h1 + h2 + (h1 + h2 < 360 ? 360 : -360)) / 2

  const t = 1 - 0.17 * Math.cos((h - 30) * RAD) + 0.24 * Math.cos(2 * h * RAD)
    + 0.32 * Math.cos((3 * h + 6) * RAD) - 0.2 * Math.cos((4 * h - 63) * RAD)
  const sL = 1 + (0.015 * (l - 50) ** 2) / Math.sqrt(20 + (l - 50) ** 2)
  const sC = 1 + 0.045 * c
  const sH = 1 + 0.015 * c * t
  const rT = -2 * Math.sqrt(c ** 7 / (c ** 7 + 25 ** 7))
    * Math.sin(60 * Math.exp(-(((h - 275) / 25) ** 2)) * RAD)
  return Math.sqrt((dL / sL) ** 2 + (dC / sC) ** 2 + (dH / sH) ** 2 + rT * (dC / sC) * (dH / sH))
}

/** How different two `#RRGGBB` colours look. */
export const colorDifference = (a: string, b: string): number =>
  (a === b ? 0 : deltaE2000(labOf(a), labOf(b)))

/** A plain-words name for a colour no catalogue names: "Dark blue", "Light gray". */
export function describeColor(hex: string): string {
  const [l, a, b] = labOf(hex)
  const chroma = Math.hypot(a, b)
  if (chroma < 6) {
    return l > 95 ? 'White' : l > 75 ? 'Light gray' : l > 40 ? 'Gray' : l > 12 ? 'Dark gray' : 'Black'
  }
  const [r, g, bl] = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16))
  const max = Math.max(r, g, bl)
  const span = max - Math.min(r, g, bl)
  const sector = max === r ? ((g - bl) / span + 6) % 6 : max === g ? (bl - r) / span + 2 : (r - g) / span + 4
  const hue = sector * 60
  if (hue >= 12 && hue < 45 && l < 55) return l < 30 ? 'Dark brown' : 'Brown'
  const name = hue < 12 || hue >= 345 ? 'red' : hue < 40 ? 'orange' : hue < 70 ? 'yellow'
    : hue < 165 ? 'green' : hue < 195 ? 'teal' : hue < 255 ? 'blue' : hue < 290 ? 'purple' : 'pink'
  const said = l < 30 ? `dark ${name}` : l > 80 && chroma < 50 ? `light ${name}`
    : chroma < 12 ? `grayish ${name}` : name
  return said[0].toUpperCase() + said.slice(1)
}
