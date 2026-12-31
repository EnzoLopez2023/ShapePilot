// How a tour starts: the Help & tours menu, always in the shell, and the offer
// the demo opens with.
import { useId, useState } from 'react'
import { Box, Button, IconButton, ListItemText, Menu, MenuItem, Paper, Stack, Tooltip, Typography } from '@mui/material'
import CloseRoundedIcon from '@mui/icons-material/CloseRounded'
import HelpOutlineRoundedIcon from '@mui/icons-material/HelpOutlineRounded'
import { isDemoMode } from '../demo/demoMode.ts'
import { TOURS, toursFor } from './tours.ts'
import type { TourId } from './tours.ts'
import { markTourOffered, tourOffered, useTour } from './tourContext.ts'

interface HelpMenuProps {
  /** An icon alone, for the phone header. */
  compact?: boolean
  /** The sidebar's icon rail. */
  collapsed?: boolean
  onPick?: () => void
}

export function HelpMenu({ compact = false, collapsed = false, onPick }: HelpMenuProps) {
  const { start } = useTour()
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const menuId = useId()
  const pick = (id: TourId) => {
    setAnchor(null)
    onPick?.()
    start(id)
  }
  const trigger = {
    onClick: (event: React.MouseEvent<HTMLElement>) => setAnchor(event.currentTarget),
    'aria-haspopup': 'menu' as const,
    'aria-expanded': anchor !== null,
    'aria-controls': anchor ? menuId : undefined,
    'data-tour': 'help',
  }

  return (
    <>
      {compact || collapsed ? (
        <Tooltip title="Help & tours" placement={collapsed ? 'right' : 'bottom'}>
          <IconButton aria-label="Help & tours" {...trigger} sx={{ borderRadius: '14px', alignSelf: 'center' }}>
            <HelpOutlineRoundedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      ) : (
        <Button
          color="inherit" startIcon={<HelpOutlineRoundedIcon />} {...trigger}
          sx={{ justifyContent: 'flex-start', px: 1.5, color: 'text.secondary', flexShrink: 0 }}
        >
          Help &amp; tours
        </Button>
      )}
      <Menu
        id={menuId} anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)}
        // The tour's card takes the focus when one starts.
        disableRestoreFocus
        anchorOrigin={{ vertical: compact ? 'bottom' : 'top', horizontal: compact ? 'right' : 'left' }}
        transformOrigin={{ vertical: compact ? 'top' : 'bottom', horizontal: compact ? 'right' : 'left' }}
      >
        {toursFor(isDemoMode()).map(id => (
          <MenuItem key={id} onClick={() => pick(id)}>
            <ListItemText primary={TOURS[id].title} secondary={TOURS[id].description} />
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}

/** The demo's opening offer, made once per visit. */
export function FirstVisitOffer() {
  const { start, active } = useTour()
  const [open, setOpen] = useState(() => !tourOffered())
  if (!open || active) return null
  const dismiss = () => {
    markTourOffered()
    setOpen(false)
  }
  return (
    <Paper
      component="section"
      aria-labelledby="tour-offer-title"
      sx={{
        position: 'fixed', zIndex: 'fab', p: 2, width: 'min(400px, calc(100vw - 24px))',
        right: 'calc(12px + var(--sp-safe-right))', bottom: 'calc(12px + var(--sp-safe-bottom))',
      }}
    >
      <Stack direction="row" sx={{ alignItems: 'flex-start', gap: 1 }}>
        <Box sx={{ flex: 1 }}>
          <Typography id="tour-offer-title" variant="h2" component="h2">New to ShapePilot?</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>{TOURS.app.description}</Typography>
        </Box>
        <IconButton size="small" aria-label="No thanks" onClick={dismiss}><CloseRoundedIcon fontSize="small" /></IconButton>
      </Stack>
      <Button variant="contained" sx={{ mt: 1.5 }} onClick={() => { setOpen(false); start('app') }}>
        Take the tour
      </Button>
    </Paper>
  )
}
