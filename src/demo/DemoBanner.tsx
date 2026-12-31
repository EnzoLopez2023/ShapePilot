// The strip across the top of the demo: what this is, and the way out. Always
// there, because the pages below look exactly like a real workspace.
import { Box, Button, Typography } from '@mui/material'
import { exitDemo } from './demoMode.ts'

export default function DemoBanner() {
  return (
    <Box
      role="region"
      aria-label="Demo workspace"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        flexShrink: 0,
        mt: { xs: 1, md: `calc(12px + var(--sp-safe-top))` },
        ml: { xs: `calc(12px + var(--sp-safe-left))`, md: 2 },
        mr: { xs: `calc(12px + var(--sp-safe-right))`, md: `calc(16px + var(--sp-safe-right))` },
        pl: 1.75,
        pr: 0.75,
        py: 0.5,
        border: 1,
        borderColor: 'divider',
        borderRadius: '14px',
        bgcolor: 'background.paper',
      }}
    >
      <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }}>
        <Box component="span" sx={{ fontWeight: 650 }}>Demo workspace</Box>
        <Box component="span" sx={{ color: 'text.secondary' }}>
          {' · read-only'}
          <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
            {', with sample data. Try anything; nothing is saved.'}
          </Box>
        </Box>
      </Typography>
      <Button size="small" onClick={exitDemo} sx={{ flexShrink: 0 }}>Exit demo</Button>
    </Box>
  )
}
