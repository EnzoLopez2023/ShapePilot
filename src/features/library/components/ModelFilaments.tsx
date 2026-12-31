// The filaments a model was set up with, named in full, and whether they are on
// hand right now.
//
// The names come from the file. The rest is worked out from the current orders
// and AMS when the page opens and again on Refresh, and none of it is saved, so
// a model filed months ago is checked against today's shelf. A suggestion is a
// line of text: it changes neither the model nor the inventory.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Box, Button, Chip, Divider, Paper, Stack, Typography } from '@mui/material'
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded'
import { filamentLineById } from '../../../../lib/contracts/bambuFilaments.ts'
import { checkFilament, holdingsOf, identifyFilament } from '../../../../lib/contracts/filamentMatch.ts'
import type { FilamentCheck, FilamentSuggestion, Holding, WantedFilament } from '../../../../lib/contracts/filamentMatch.ts'
import { ledgerOf } from '../../../../lib/contracts/filamentOrders.ts'
import type { AmsStock } from '../../../../lib/contracts/filamentStock.ts'
import type { LibraryFilament } from '../../../../lib/contracts/library.ts'
import { errorMessage } from '../../../services/errors.ts'
import { Swatch } from '../../filaments/components/Swatch.tsx'
import { trayName } from '../../filaments/model/ams.ts'
import { rollsLabel } from '../../filaments/model/shelf.ts'
import { getFilamentUsage, getOrders } from '../../filaments/service.ts'

interface Stock {
  holdings: Holding[]
  ams: AmsStock | null
  /** The orders loaded but the printer's side did not. */
  printerError: boolean
  checkedAt: Date
}

async function readStock(): Promise<Stock> {
  let printerError = false
  const [book, usage] = await Promise.all([
    getOrders(),
    getFilamentUsage().catch(() => { printerError = true; return null }),
  ])
  const used = new Map((usage?.colors ?? []).map(color => [color.key, color.grams]))
  const ams = usage?.ams ?? null
  return {
    holdings: holdingsOf(ledgerOf(book.orders, used, book.adjustments), ams), ams, printerError, checkedAt: new Date(),
  }
}

const timeOf = (date: Date): string => {
  const time = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  return date.toDateString() === new Date().toDateString()
    ? time : `${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${time}`
}

/** "A2 · 64%", for each tray it is in. */
const traysOf = (holding: Holding): string => holding.loaded
  .map(slot => `${trayName(slot)}${slot.remainingPercent === null ? '' : ` · ${slot.remainingPercent}%`}`)
  .join(', ')

function Availability({ check }: { check: FilamentCheck }) {
  const { availability, holding } = check
  if (availability === 'missing' || !holding) {
    return <Chip size="small" color="error" variant="outlined" label="Missing" sx={{ alignSelf: 'flex-start' }} />
  }
  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.5 }}>
      {holding.loaded.length > 0 && <Chip size="small" color="success" label={`In the AMS · ${traysOf(holding)}`} />}
      {holding.spares > 0 && (
        <Chip size="small" color="success" variant="outlined" label={`On the shelf · ${rollsLabel(holding.spares)}`} />
      )}
      {holding.onOrder > 0 && (
        <Chip size="small" color="info" variant="outlined" label={`On order · ${rollsLabel(holding.onOrder)}`} />
      )}
    </Stack>
  )
}

const CLOSENESS: Record<FilamentSuggestion['closeness'], string> = {
  same: 'same colour',
  close: 'very close colour',
  different: 'noticeably different colour',
}

function Suggestion({ suggestion }: { suggestion: FilamentSuggestion }) {
  const { holding, availability, closeness } = suggestion
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
      <Box sx={{ pt: '1px' }}><Swatch hexes={holding.hexes} /></Box>
      <Typography variant="body2" color="text.secondary">
        Closest you have:{' '}
        <Box component="span" sx={{ color: 'text.primary', fontWeight: 600 }}>{holding.product} {holding.colorName}</Box>
        {` (${CLOSENESS[closeness]}), `}
        {availability === 'loaded' ? `in the AMS at ${traysOf(holding)}` : `${rollsLabel(holding.spares)} on the shelf`}
      </Typography>
    </Stack>
  )
}

/** Why a filament has no catalogue colour, when it has none. */
function noteOf(wanted: WantedFilament): string | null {
  if (wanted.color || !wanted.hex) return null
  const line = wanted.line ? filamentLineById(wanted.line) : undefined
  return line ? `not a ${line.label} colour in the catalogue` : 'not a product in the catalogue'
}

function FilamentRow({ wanted, check }: { wanted: WantedFilament; check: FilamentCheck | null }) {
  const details = [wanted.color?.code, wanted.hex, noteOf(wanted)].filter(Boolean).join(' · ')
  return (
    <Stack component="li" direction="row" spacing={1.25} sx={{ py: 1.25 }}>
      <Swatch size={32} hexes={wanted.color?.hexes ?? [wanted.hex || 'transparent']} />
      <Stack spacing={0.75} sx={{ flex: 1, minWidth: 0 }}>
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
            {wanted.product} · {wanted.colorName}
          </Typography>
          {details && <Typography variant="caption" color="text.secondary">{details}</Typography>}
        </Box>
        {check && <Availability check={check} />}
        {check?.suggestion && <Suggestion suggestion={check.suggestion} />}
        {check && !check.suggestion && (check.availability === 'missing' || check.availability === 'ordered') && (
          <Typography variant="body2" color="text.secondary">
            {wanted.material && wanted.hex
              ? `No ${wanted.material} on hand is close to this colour.`
              : 'The file does not say enough to suggest a stand-in.'}
          </Typography>
        )}
      </Stack>
    </Stack>
  )
}

export function ModelFilaments({ filaments }: { filaments: readonly LibraryFilament[] }) {
  const [stock, setStock] = useState<Stock | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(true)
  // Only the newest read may land: a slow first one must not undo a refresh.
  const latest = useRef(0)

  const refresh = useCallback(async () => {
    const mine = ++latest.current
    setBusy(true)
    try {
      const next = await readStock()
      if (mine !== latest.current) return
      setStock(next)
      setError(null)
    } catch (cause) {
      if (mine === latest.current) setError(errorMessage(cause))
    } finally {
      if (mine === latest.current) setBusy(false)
    }
  }, [])
  useEffect(() => {
    void refresh()
    return () => { latest.current += 1 }
  }, [refresh])

  // A project often lists one filament in several slots; it is one thing to own.
  const wanted = useMemo(() => {
    const seen = new Map<string, WantedFilament>()
    for (const filament of filaments) {
      const found = identifyFilament(filament)
      const id = found.color?.key ?? `${found.product} ${found.hex}`
      if (!seen.has(id)) seen.set(id, found)
    }
    return [...seen]
  }, [filaments])

  return (
    <Paper variant="outlined" sx={{ p: 1.5 }} component="section" aria-label="Filaments" data-tour="model-filaments">
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="h2" component="h2" sx={{ fontSize: '1.05rem' }}>Filaments</Typography>
        <Button size="small" startIcon={<RefreshRoundedIcon />} disabled={busy} onClick={() => void refresh()}>
          {busy ? 'Checking…' : 'Refresh'}
        </Button>
      </Stack>
      <Stack component="ul" divider={<Divider component="li" aria-hidden />} sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {wanted.map(([id, filament]) => (
          <FilamentRow key={id} wanted={filament} check={stock && checkFilament(filament, stock.holdings)} />
        ))}
      </Stack>
      {error && (
        <Alert severity="error" sx={{ mt: 1 }}>
          Your filament could not be checked. {error}{stock ? ' What is shown is from the last check.' : ''}
        </Alert>
      )}
      {stock?.printerError && (
        <Alert severity="warning" sx={{ mt: 1 }}>
          The printer’s AMS and usage could not be read, so this is only what you have bought.
        </Alert>
      )}
      {stock && (
        <Typography variant="caption" color="text.secondary">
          Checked {timeOf(stock.checkedAt)}
          {stock.ams
            ? ` · AMS last reported ${timeOf(new Date(stock.ams.receivedAt))}`
            : stock.printerError ? '' : ' · no AMS report to check'}
        </Typography>
      )}
    </Paper>
  )
}
