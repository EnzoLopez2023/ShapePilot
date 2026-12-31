// The demo's home page leads with the five sections it is there to show.
//
// Drawn in the same hand as the designers' own cards (PathArtwork): one stroke
// weight, the theme's colours, a fabrication drawing rather than an icon.
import type { ReactElement } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import { Box, Paper, Typography } from '@mui/material'
import { DEMO_HIGHLIGHTS } from './sections.ts'
import type { DemoHighlight } from './sections.ts'

const LINE = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }
const FAINT = { ...LINE, opacity: 0.35 }
const ACCENT = { ...LINE, stroke: 'var(--demo-accent)', strokeWidth: 1.8 }

function Drawing({ children }: { children: ReactElement | ReactElement[] }) {
  return (
    <Box
      component="svg" viewBox="0 0 168 84" preserveAspectRatio="xMidYMid meet" aria-hidden
      sx={{ display: 'block', width: '100%', height: '100%' }}
    >
      {children}
    </Box>
  )
}

/** The hardware case in plan: a 6 × 3 grid with bins on it. */
function GridfinityArtwork() {
  const cell = 24
  return (
    <Drawing>
      <g transform="translate(12 6)">
        {Array.from({ length: 18 }, (_, i) => (
          <rect key={i} x={(i % 6) * cell + 1.5} y={Math.floor(i / 6) * cell + 1.5} width={cell - 3} height={cell - 3} rx={3} {...FAINT} />
        ))}
      </g>
      <g transform="translate(12 6)">
        {([[0, 0, 1, 2], [1, 0, 1, 2], [2, 0, 2, 1], [2, 1, 2, 1], [0, 2, 3, 1]] as const).map(([x, y, w, d], i) => (
          <rect
            key={i} x={x * cell + 1.5} y={y * cell + 1.5} width={w * cell - 3} height={d * cell - 3} rx={3}
            {...(i === 0 ? ACCENT : LINE)}
          />
        ))}
      </g>
    </Drawing>
  )
}

/** The case head on, one tray drawn out. */
function CabinetArtwork() {
  return (
    <Drawing>
      <rect x={34} y={5} width={100} height={74} rx={2} {...LINE} />
      <rect x={39} y={10} width={90} height={64} {...FAINT} />
      <g>
        {[0, 1, 2, 3, 4].map(i => (
          <path key={i} d={`M36.5 ${20 + i * 11.5} H131.5`} {...(i === 2 ? ACCENT : LINE)} />
        ))}
      </g>
      <g>
        {Array.from({ length: 7 }, (_, i) => (
          <rect key={i} x={44 + i * 11.6} y={36} width={8.4} height={5.6} rx={1} {...ACCENT} />
        ))}
      </g>
    </Drawing>
  )
}

/** Cards on a shelf, one of them picked. */
function LibraryArtwork() {
  return (
    <Drawing>
      <g>
        {Array.from({ length: 8 }, (_, i) => {
          const [x, y] = [14 + (i % 4) * 36, 6 + Math.floor(i / 4) * 38]
          return (
            <g key={i}>
              <rect x={x} y={y} width={31} height={33} rx={3} {...(i === 5 ? ACCENT : LINE)} />
              <path d={`M${x} ${y + 21} H${x + 31} M${x + 5} ${y + 27} H${x + 20}`} {...FAINT} />
              <path
                d={`M${x + 15.5} ${y + 4} l7 4 v7 l-7 4 l-7 -4 v-7 z M${x + 8.5} ${y + 8} l7 4 l7 -4 M${x + 15.5} ${y + 12} v7`}
                {...(i === 5 ? ACCENT : FAINT)}
              />
            </g>
          )
        })}
      </g>
    </Drawing>
  )
}

/** Four trays of an AMS, each reel as full as it is. */
function FilamentArtwork() {
  return (
    <Drawing>
      <rect x={8} y={8} width={152} height={68} rx={8} {...FAINT} />
      <g>
        {[24, 10, 19, 14].map((radius, i) => {
          const x = 28 + i * 37.3
          return (
            <g key={i}>
              <circle cx={x} cy={42} r={16.5 + 0.5} {...FAINT} />
              <circle cx={x} cy={42} r={5 + radius / 2.4} {...(i === 1 ? ACCENT : LINE)} />
              <circle cx={x} cy={42} r={4} {...LINE} />
            </g>
          )
        })}
      </g>
    </Drawing>
  )
}

/** A month, with the days something falls due. */
function MaintenanceArtwork() {
  const due = new Set([9, 17, 24])
  return (
    <Drawing>
      <rect x={24} y={5} width={120} height={74} rx={4} {...LINE} />
      <path d="M24 18 H144" {...LINE} />
      <g>
        {Array.from({ length: 28 }, (_, i) => {
          const [x, y] = [34 + (i % 7) * 16.6, 27 + Math.floor(i / 7) * 14]
          return due.has(i)
            ? <circle key={i} cx={x} cy={y} r={4.6} {...ACCENT} />
            : <circle key={i} cx={x} cy={y} r={1.4} {...FAINT} />
        })}
      </g>
    </Drawing>
  )
}

const ARTWORK: Record<DemoHighlight['to'], () => ReactElement> = {
  '/gridfinity': GridfinityArtwork,
  '/cabinet': CabinetArtwork,
  '/library': LibraryArtwork,
  '/filaments': FilamentArtwork,
  '/maintenance': MaintenanceArtwork,
}

export default function DemoHighlights() {
  return (
    <Box component="section" aria-labelledby="demo-highlights" data-tour="highlights">
      <Typography id="demo-highlights" className="sp-rise" variant="h2" component="h2" sx={{ mb: 1 }}>Start with these</Typography>
      <Box
        sx={{
          display: 'grid', gap: 1.5,
          // Six columns, so five cards make a row of three and a row of two
          // that both fill the width.
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(6, minmax(0, 1fr))' },
        }}
      >
        {DEMO_HIGHLIGHTS.map((highlight, index) => {
          const Artwork = ARTWORK[highlight.to]
          return (
            <Paper
              key={highlight.to}
              component={RouterLink}
              to={highlight.to}
              className="sp-card sp-rise"
              sx={{
                animationDelay: `${60 + index * 60}ms`,
                '--demo-accent': theme => theme.palette.primary.main,
                gridColumn: { sm: index < 3 ? 'span 2' : 'span 3' },
                display: 'grid', gap: 1.25, p: 1.5, alignContent: 'start',
                textDecoration: 'none', color: 'text.primary',
                '&:hover': { borderColor: 'text.secondary', bgcolor: 'action.hover' },
              }}
            >
              <Box
                sx={{
                  height: { xs: 130, sm: 124 }, bgcolor: 'background.default', border: 1, borderColor: 'divider',
                  borderRadius: 2, p: 1.25,
                }}
              >
                <Artwork />
              </Box>
              <Box>
                <Typography variant="h2" component="h3">{highlight.name}</Typography>
                <Typography variant="body2" color="text.secondary">{highlight.makes}</Typography>
              </Box>
            </Paper>
          )
        })}
      </Box>
    </Box>
  )
}
