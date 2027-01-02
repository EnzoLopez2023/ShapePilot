// Painting a chart mark in the filament's own colour.
//
// These charts are about colours, so a bar for Jade White is white. That only
// works with an edge: a white bar on a white surface, or a black one on the
// dark theme, is otherwise not there. Names and figures always sit beside the
// mark or in its tooltip, so no one has to tell two near-blacks apart by eye.
import { useTheme } from '@mui/material/styles'

export const paintOf = (hexes: readonly string[]): string => hexes.length > 1
  ? `linear-gradient(135deg, ${hexes[0]} 0 50%, ${hexes[1]} 50% 100%)`
  : hexes[0]

/** The inset edge every painted mark carries, for the theme it is drawn on. */
export function useMarkEdge(): string {
  const dark = useTheme().palette.mode === 'dark'
  return `inset 0 0 0 1px ${dark ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.22)'}`
}
