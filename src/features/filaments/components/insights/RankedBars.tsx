// A ranked list whose bars are drawn in filament colours.
//
// The name and the figures are text on every row, so the bar is only ever the
// comparison. A row made of several colours splits its bar between them.
import { Box, Stack, Tooltip, Typography } from '@mui/material'
import { paintOf, useMarkEdge } from './paint.ts'

export interface BarPart { id: string; name: string; hexes: readonly string[]; value: number }
export interface BarRow {
  id: string
  name: string
  /** The figure the bar is drawn to. */
  value: string
  detail: string
  parts: BarPart[]
}

export default function RankedBars({ rows, label, format }: {
  rows: readonly BarRow[]
  label: string
  format: (value: number) => string
}) {
  const edge = useMarkEdge()
  const totalOf = (row: BarRow) => row.parts.reduce((sum, part) => sum + part.value, 0)
  const max = Math.max(0, ...rows.map(totalOf))
  return (
    <Stack component="ul" aria-label={label} sx={{ listStyle: 'none', m: 0, p: 0, gap: 1.25 }}>
      {rows.map(row => (
        <Box component="li" key={row.id}>
          <Stack direction="row" sx={{ gap: 1, alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Typography variant="body2" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{row.name}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>
              {row.value}
            </Typography>
          </Stack>
          <Box sx={{ display: 'flex', height: 12, my: 0.5, width: max > 0 ? `${(totalOf(row) / max) * 100}%` : 0 }}>
            {row.parts.filter(part => part.value > 0).map((part, index, parts) => (
              <Tooltip key={part.id} title={`${part.name}: ${format(part.value)}`} disableInteractive>
                <Box sx={{ flex: `${part.value} 1 0`, minWidth: 0, pr: index === parts.length - 1 ? 0 : '1px' }}>
                  <Box
                    sx={{
                      height: '100%', background: paintOf(part.hexes), boxShadow: edge,
                      borderRadius: index === parts.length - 1 ? '0 4px 4px 0' : 0,
                    }}
                  />
                </Box>
              </Tooltip>
            ))}
          </Box>
          <Typography variant="body2" color="text.secondary">{row.detail}</Typography>
        </Box>
      ))}
    </Stack>
  )
}
