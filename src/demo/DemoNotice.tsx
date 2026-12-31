// Says so, once, whenever the demo refuses to save or send something.
import { useEffect, useState } from 'react'
import { Alert, Button, Snackbar } from '@mui/material'
import { DEMO_BLOCKED_EVENT, DEMO_BLOCKED_MESSAGE, exitDemo } from './demoMode.ts'

export default function DemoNotice() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const show = () => setOpen(true)
    window.addEventListener(DEMO_BLOCKED_EVENT, show)
    return () => window.removeEventListener(DEMO_BLOCKED_EVENT, show)
  }, [])

  return (
    <Snackbar
      open={open}
      autoHideDuration={6000}
      // A click elsewhere is somebody carrying on, not dismissing this.
      onClose={(_event, reason) => { if (reason !== 'clickaway') setOpen(false) }}
      anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
    >
      <Alert
        severity="info"
        onClose={() => setOpen(false)}
        action={<Button color="inherit" size="small" onClick={exitDemo}>Exit demo</Button>}
      >
        {DEMO_BLOCKED_MESSAGE}
      </Alert>
    </Snackbar>
  )
}
