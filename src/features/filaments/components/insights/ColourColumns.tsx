// Filament used over time, each column stacked in the colours that were used.
//
// One tab stop for the whole chart; the arrow keys walk the columns, and the
// focused one says what the hovered one would.
import { useRef, useState } from 'react'
import { Box, Stack, Tooltip, Typography } from '@mui/material'
import { Swatch } from '../Swatch.tsx'
import { paintOf, useMarkEdge } from './paint.ts'

export interface ColumnPart { id: string; name: string; hexes: readonly string[]; value: number }
export interface Column { id: string; axis: string; title: string; parts: ColumnPart[] }

const PLOT_HEIGHT = 200
const LISTED = 6

/** A round axis top at or above `max`, and the gap between its gridlines. */
function scaleOf(max: number): { top: number; step: number } {
  if (max <= 0) return { top: 1, step: 1 }
  const rough = max / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map(n => n * power).find(n => n >= rough)!
  return { step, top: Math.ceil(max / step - 1e-9) * step }
}

export default function ColourColumns({ columns, format, formatTick, label }: {
  columns: readonly Column[]
  format: (value: number) => string
  formatTick: (value: number) => string
  label: string
}) {
  const edge = useMarkEdge()
  const [active, setActive] = useState(columns.length - 1)
  const plot = useRef<HTMLDivElement>(null)
  const current = Math.min(active, columns.length - 1)
  const totals = columns.map(column => column.parts.reduce((sum, part) => sum + part.value, 0))
  const { top, step } = scaleOf(Math.max(0, ...totals))
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, n) => n * step)
  const every = Math.ceil(columns.length / 8)

  const onKeyDown = (event: React.KeyboardEvent) => {
    const next = { ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: columns.length - 1 }[event.key]
    if (next === undefined || next < 0 || next >= columns.length) return
    event.preventDefault()
    setActive(next)
    plot.current?.querySelectorAll<HTMLElement>('[data-column]')[next]?.focus()
  }

  return (
    <Box role="group" aria-label={label} sx={{ display: 'flex', pt: 1 }}>
      <Box aria-hidden sx={{ position: 'relative', width: 52, height: PLOT_HEIGHT, flexShrink: 0 }}>
        {ticks.map(tick => (
          <Typography
            key={tick}
            variant="body2"
            color="text.secondary"
            sx={{
              position: 'absolute', right: 8, bottom: `${(tick / top) * 100}%`, transform: 'translateY(50%)',
              fontSize: '0.75rem', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
            }}
          >
            {formatTick(tick)}
          </Typography>
        ))}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box ref={plot} onKeyDown={onKeyDown} sx={{ position: 'relative', height: PLOT_HEIGHT, display: 'flex' }}>
          {ticks.map(tick => (
            <Box
              key={tick}
              aria-hidden
              sx={{
                position: 'absolute', left: 0, right: 0, bottom: `${(tick / top) * 100}%`,
                borderTop: '1px solid', borderColor: 'divider', opacity: tick === 0 ? 1 : 0.5,
              }}
            />
          ))}
          {columns.map((column, index) => {
            const largest = [...column.parts].sort((a, b) => b.value - a.value)
            const rest = largest.length - LISTED
            return (
              <Tooltip
                key={column.id}
                disableInteractive
                title={
                  <Stack sx={{ gap: 0.5, py: 0.25 }}>
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: 650 }}>{format(totals[index])}</Typography>
                      <Typography variant="body2">{column.title}</Typography>
                    </Box>
                    {largest.slice(0, LISTED).map(part => (
                      <Stack key={part.id} direction="row" sx={{ gap: 0.75, alignItems: 'center' }}>
                        <Swatch hexes={part.hexes} size={10} />
                        <Typography variant="body2" sx={{ flex: 1 }}>{part.name}</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                          {format(part.value)}
                        </Typography>
                      </Stack>
                    ))}
                    {rest > 0 && <Typography variant="body2">and {rest} more</Typography>}
                  </Stack>
                }
              >
                <Box
                  data-column
                  role="img"
                  tabIndex={index === current ? 0 : -1}
                  onFocus={() => setActive(index)}
                  aria-label={[
                    `${column.title}: ${format(totals[index])}`,
                    ...largest.slice(0, LISTED).map(part => `${part.name} ${format(part.value)}`),
                  ].join(', ')}
                  sx={{
                    position: 'relative', flex: 1, minWidth: 0, height: '100%', borderRadius: '4px',
                    display: 'flex', flexDirection: 'column-reverse', alignItems: 'center',
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                >
                  {column.parts.map((part, at) => (
                    <Box
                      key={part.id}
                      sx={{
                        width: '72%', maxWidth: 24, flexShrink: 0, boxSizing: 'border-box',
                        height: `${(part.value / top) * 100}%`,
                        // The gap comes out of the segment, so a stack of many
                        // colours is no taller than a stack of one.
                        pt: at === column.parts.length - 1 ? 0 : '1px',
                      }}
                    >
                      <Box
                        sx={{
                          height: '100%', background: paintOf(part.hexes), boxShadow: edge,
                          borderRadius: at === column.parts.length - 1 ? '4px 4px 0 0' : 0,
                        }}
                      />
                    </Box>
                  ))}
                </Box>
              </Tooltip>
            )
          })}
        </Box>
        <Box aria-hidden sx={{ display: 'flex', height: 22, pt: 0.5 }}>
          {columns.map((column, index) => (
            <Box key={column.id} sx={{ flex: 1, minWidth: 0, display: 'flex', justifyContent: 'center' }}>
              {(columns.length - 1 - index) % every === 0 && (
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{
                    fontSize: '0.75rem', whiteSpace: 'nowrap',
                    // Every other one on a phone, where eight dates would touch.
                    visibility: { xs: (columns.length - 1 - index) % (every * 2) === 0 ? 'visible' : 'hidden', sm: 'visible' },
                  }}
                >
                  {column.axis}
                </Typography>
              )}
            </Box>
          ))}
        </Box>
      </Box>
    </Box>
  )
}
