// Where a locked section's link goes in the demo: what the section is, that it
// needs an account, and what to look at instead.
import { Link as RouterLink } from 'react-router-dom'
import { Box, Button, Paper, Stack, Typography } from '@mui/material'
import LockOutlinedIcon from '@mui/icons-material/LockOutlined'
import { exitDemo } from './demoMode.ts'
import { DEMO_HIGHLIGHTS } from './sections.ts'
import type { DemoLockedSection } from './sections.ts'

export default function DemoLockedPage({ section }: { section: DemoLockedSection }) {
  return (
    <Stack spacing={3} sx={{ p: { xs: 1, md: 2.5 }, maxWidth: 760 }}>
      <Stack spacing={1.25} sx={{ alignItems: 'flex-start' }}>
        <LockOutlinedIcon aria-hidden sx={{ color: 'text.secondary', fontSize: 28 }} />
        <Typography variant="h1" component="h1">{section.name} is not in the demo</Typography>
        <Typography color="text.secondary" sx={{ maxWidth: '60ch' }}>
          {section.about} It needs an account, so it is switched off here.
        </Typography>
        <Button variant="contained" onClick={exitDemo}>Exit demo and sign in</Button>
      </Stack>

      <Box component="section" aria-labelledby="demo-open-sections">
        <Typography id="demo-open-sections" variant="h2" component="h2" sx={{ mb: 1 }}>
          Open in the demo
        </Typography>
        <Paper component="ul" sx={{ listStyle: 'none', m: 0, p: 0, overflow: 'hidden' }}>
          {DEMO_HIGHLIGHTS.map((highlight, index) => (
            <Box component="li" key={highlight.to} sx={{ borderTop: index ? 1 : 0, borderColor: 'divider' }}>
              <Box
                component={RouterLink}
                to={highlight.to}
                sx={{
                  display: 'block', px: 2, py: 1.25, color: 'text.primary', textDecoration: 'none',
                  '&:hover': { bgcolor: 'action.hover' },
                  '&:focus-visible': { outlineOffset: '-2px' },
                }}
              >
                <Typography sx={{ fontWeight: 600 }}>{highlight.name}</Typography>
                <Typography variant="body2" color="text.secondary">{highlight.makes}</Typography>
              </Box>
            </Box>
          ))}
        </Paper>
      </Box>
    </Stack>
  )
}
