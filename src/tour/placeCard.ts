// Where a tour step's card goes, given what it is pointing at.
import type { CSSProperties } from 'react'

export interface Box4 { left: number; top: number; right: number; bottom: number }

/** Space between a target and the edge of its spotlight, and from there to the card. */
export const PAD = 8
const GAP = 12
const EDGE = 12

/**
 * Below the target if there is room, else above, else beside it, else in the
 * corner over it. On a phone the card spans the width, at whichever end of the
 * screen the target is not.
 */
export function placeCard(
  rect: Box4 | null, size: { w: number; h: number }, { vw, vh }: { vw: number; vh: number }, narrow: boolean,
): CSSProperties {
  if (narrow) {
    const low = rect !== null && (rect.top + rect.bottom) / 2 > vh / 2
    return low ? { left: EDGE, right: EDGE, top: EDGE } : { left: EDGE, right: EDGE, bottom: EDGE }
  }
  if (!rect) return { left: (vw - size.w) / 2, top: Math.max(EDGE, (vh - size.h) / 2) }
  const fit = (value: number, extent: number, room: number) => Math.min(Math.max(EDGE, value), Math.max(EDGE, room - extent - EDGE))
  const beside = fit(rect.left, size.w, vw)
  const level = fit(rect.top, size.h, vh)
  const off = PAD + GAP
  if (rect.bottom + off + size.h + EDGE <= vh) return { left: beside, top: rect.bottom + off }
  if (rect.top - off - size.h >= EDGE) return { left: beside, top: rect.top - off - size.h }
  if (rect.right + off + size.w + EDGE <= vw) return { left: rect.right + off, top: level }
  if (rect.left - off - size.w >= EDGE) return { left: rect.left - off - size.w, top: level }
  return { left: vw - size.w - EDGE * 2, top: vh - size.h - EDGE * 2 }
}
