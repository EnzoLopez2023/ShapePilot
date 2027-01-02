import type { ReactNode } from 'react'
import { Box, Typography } from '@mui/material'

/** One titled block inside a panel. `note` says how to read what follows. */
export function Section({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="h3" component="h3">{title}</Typography>
      {note && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>{note}</Typography>}
      <Box sx={{ mt: 1.5 }}>{children}</Box>
    </Box>
  )
}

/** One figure with its label above and what it covers below. */
export function Figure({ label, value, detail }: { label: string; value: string; detail: ReactNode }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography component="dt" variant="body2" color="text.secondary">{label}</Typography>
      <Typography component="dd" sx={{ m: 0, fontSize: '1.5rem', fontWeight: 600, letterSpacing: '-0.01em', lineHeight: 1.3 }}>
        {value}
      </Typography>
      <Typography component="dd" variant="body2" color="text.secondary" sx={{ m: 0 }}>{detail}</Typography>
    </Box>
  )
}
