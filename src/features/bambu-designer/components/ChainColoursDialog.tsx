// Colours for a painted Cuban link chain, exported straight to Bambu Studio.
//
// Unlike the other templates this adds nothing to the scene: the scene has no
// notion of painted triangles, and rebuilding the plate from it would lose the
// layout. The file goes in and the same file comes out in other colours.
import { useEffect, useRef, useState } from 'react'
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField,
  ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material'
import { getAsset, putAsset } from '../../../import/assetStore.ts'
import { safeFilename, triggerDownload } from '../../../export/download.ts'
import { openInBambuStudio } from '../../../export/bambuStudio.ts'
import type { OwnedColor } from '../../filaments/useOwnedColors.ts'
import type { AmsTray } from '../amsTrays.ts'
import type { ChainColourCount, ChainFile } from '../chainColours.ts'
import {
  CHAIN_BANDS, CHAIN_COLOUR_COUNTS, CHAIN_COLOUR_LABELS, chainDefaults, readChain, recolourChain,
} from '../chainColours.ts'
import FilamentColorField from './FilamentColorField.tsx'

const REMEMBER_KEY = 'shapepilot.bambu.chain'

/** The chain last opened here: which stored file, and the colours it was given. */
interface Remembered { hash?: string; filename: string; count: ChainColourCount; colours: string[] }

const recall = (): Remembered | null => {
  try {
    const saved = JSON.parse(localStorage.getItem(REMEMBER_KEY) ?? 'null') as Remembered | null
    return saved && CHAIN_COLOUR_COUNTS.includes(saved.count) && saved.colours.length === saved.count
      && saved.colours.every(c => /^#[0-9A-F]{6}$/i.test(c)) ? saved : null
  } catch { return null }
}
const remember = (value: Remembered) => {
  try { localStorage.setItem(REMEMBER_KEY, JSON.stringify(value)) } catch { /* not remembered */ }
}

interface Opened { chain: ChainFile; filename: string; hash?: string }

export interface ChainColoursDialogProps {
  open: boolean
  /** The filaments on the shelf. The chain's settings are PLA, so only PLA is offered. */
  colors: readonly OwnedColor[]
  trays: readonly AmsTray[] | null
  onClose: () => void
}

export default function ChainColoursDialog({ open, colors, trays, onClose }: ChainColoursDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      {open && <ChainColoursForm colors={colors} trays={trays} onClose={onClose} />}
    </Dialog>
  )
}

const message = (cause: unknown) => cause instanceof Error ? cause.message : 'That file could not be read.'

function ChainColoursForm({ colors, trays, onClose }: Omit<ChainColoursDialogProps, 'open'>) {
  const [opened, setOpened] = useState<Opened | null>(null)
  const [count, setCount] = useState<ChainColourCount>(3)
  const [colours, setColours] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  // Set once a file is picked by hand, so a slow recall cannot replace it.
  const picked = useRef(false)

  useEffect(() => {
    let cancelled = false
    const saved = recall()
    if (!saved?.hash) return
    void getAsset(saved.hash).then(asset => {
      if (cancelled || picked.current || !asset) return
      const chain = readChain(new Uint8Array(asset.bytes))
      setOpened({ chain, filename: saved.filename, hash: saved.hash })
      setCount(saved.count)
      setColours(saved.colours)
    }).catch(() => { /* gone from this browser; it can be opened again */ })
    return () => { cancelled = true }
  }, [])

  const openFile = async (file: File) => {
    picked.current = true
    setBusy(true)
    setError(null)
    try {
      const bytes = await file.arrayBuffer()
      const chain = readChain(new Uint8Array(bytes))
      // Kept in this browser only, never uploaded like a part of a design would
      // be: no document refers to it. Without a store it still opens.
      const hash = await putAsset(bytes, file.name, '3mf').then(ref => ref.hash, () => undefined)
      setOpened({ chain, filename: file.name, hash })
      setColours(chainDefaults(chain, count))
    } catch (cause) {
      setError(message(cause))
    } finally {
      setBusy(false)
    }
  }

  const changeCount = (next: ChainColourCount) => {
    setCount(next)
    // Colours already chosen stay; a band that gains its own starts as it was.
    if (opened) setColours(now => chainDefaults(opened.chain, next).map((c, i) => now[i] ?? c))
  }

  const send = (to: 'studio' | 'download') => {
    if (!opened) return
    try {
      const bytes = recolourChain(opened.chain, colours)
      const name = `${opened.filename.replace(/\.3mf$/i, '')} ${count} colours`
      remember({ hash: opened.hash, filename: opened.filename, count, colours })
      if (to === 'studio') void openInBambuStudio(bytes, name)
      else triggerDownload(bytes, `${safeFilename(name)}.3mf`, 'model/3mf')
      onClose()
    } catch (cause) {
      setError(message(cause))
    }
  }

  const pla = colors.filter(color => color.key.split('/')[1] === 'pla')

  return (
    <>
      <DialogTitle>Cuban chain colours</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Open your chain 3MF and give its colour bands new colours. Only the colours change: the links, the
            plate layout and the print settings stay as they are in the file.
          </Typography>
          <Stack direction="row" spacing={1.5} alignItems="center">
            <Button variant={opened ? 'outlined' : 'contained'} loading={busy} onClick={() => input.current?.click()}>
              {opened ? 'Open another' : 'Open chain 3MF'}
            </Button>
            <Typography variant="body2" noWrap sx={{ minWidth: 0 }}>{opened?.filename}</Typography>
            <input
              ref={input} type="file" accept=".3mf" hidden aria-label="Chain 3MF"
              onChange={event => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) void openFile(file)
              }}
            />
          </Stack>
          {error && <Alert severity="error">{error}</Alert>}
          {opened && (
            <>
              <ToggleButtonGroup
                exclusive size="small" value={count} aria-label="Number of colours"
                onChange={(_event, next: ChainColourCount | null) => { if (next) changeCount(next) }}
              >
                {CHAIN_COLOUR_COUNTS.map(n => <ToggleButton key={n} value={n} sx={{ px: 2 }}>{n} colours</ToggleButton>)}
              </ToggleButtonGroup>
              <Stack direction="row" spacing={2}>
                <BandPreview bandsMm={opened.chain.bandsMm} count={count} colours={colours} />
                <Stack spacing={1.5} sx={{ flex: 1, minWidth: 0 }}>
                  {CHAIN_COLOUR_LABELS[count].map((label, i) => {
                    const pick = (color: string | undefined) => {
                      if (color) setColours(now => now.map((c, j) => j === i ? color.slice(0, 7).toUpperCase() : c))
                    }
                    return (
                      <Stack key={label} direction="row" spacing={1}>
                        <TextField
                          type="color" size="small" label={pla.length ? undefined : label} value={colours[i]}
                          sx={{ width: pla.length ? 56 : '100%', flexShrink: 0 }}
                          slotProps={{ htmlInput: { 'aria-label': `${label} custom colour` } }}
                          onChange={event => pick(event.target.value)}
                        />
                        <Box sx={{ flex: 1, minWidth: 0, display: pla.length ? 'block' : 'none' }}>
                          <FilamentColorField
                            label={label} object={{ color: colours[i] }} colors={pla} trays={trays}
                            onPatch={patch => pick(patch.color)}
                          />
                        </Box>
                      </Stack>
                    )
                  })}
                </Stack>
              </Stack>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                In Bambu Studio, check that each colour is matched to the right AMS tray before you print.
              </Typography>
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button disabled={!opened || busy} onClick={() => send('download')}>Download 3MF</Button>
        <Button variant="contained" disabled={!opened || busy} onClick={() => send('studio')}>
          Open in Bambu Studio
        </Button>
      </DialogActions>
    </>
  )
}

/** A link seen from the side: the five bands at the heights they are painted. */
function BandPreview({ bandsMm, count, colours }: {
  bandsMm: readonly number[]; count: ChainColourCount; colours: readonly string[]
}) {
  const total = bandsMm.reduce((a, b) => a + b, 0)
  return (
    <Stack
      role="img" aria-label={`Side view: ${CHAIN_BANDS[count].map(i => colours[i]).join(', ')} from the top down`}
      sx={{
        width: 72, height: 168, flexShrink: 0, borderRadius: '24px', overflow: 'hidden',
        border: 1, borderColor: 'divider',
      }}
    >
      {CHAIN_BANDS[count].map((colour, band) => (
        <Box key={band} sx={{ height: `${(100 * bandsMm[band]) / total}%`, bgcolor: colours[colour] }} />
      ))}
    </Stack>
  )
}
