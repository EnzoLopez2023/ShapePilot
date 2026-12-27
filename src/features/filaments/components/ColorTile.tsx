// One colour of one line, as a reel you can pick up.
//
// The tile is the whole control: it opens the colour's sheet. What it shows is
// only what you scan a shelf for -- the reel, how many rolls of it are on hand
// (beside it, spools and refills counted together, because the form only
// changes what you paid), how many grams that is, how much you have printed,
// and whether it is in the AMS. Rolls ordered and not here yet are tagged apart
// from that count, on a colour you own none of as much as on one you do.
import { Box, ButtonBase, Typography } from '@mui/material'
import CheckRoundedIcon from '@mui/icons-material/CheckRounded'
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined'
import type { FilamentColor, FilamentLine, FilamentVariant } from '../../../../lib/contracts/bambuFilaments.ts'
import type { ColorStock } from '../../../../lib/contracts/filamentStock.ts'
import type { ColorLedger } from '../../../../lib/contracts/filamentOrders.ts'
import { SpoolArt } from './SpoolArt.tsx'
import { trayName } from '../model/ams.ts'
import { formatExactGrams, rollsLabel } from '../model/shelf.ts'
import { EASE_IOS } from '../../../theme/theme.ts'

export interface ColorTileProps {
  line: FilamentLine
  color: FilamentColor
  /** What was bought and printed of this colour; absent when neither happened. */
  ledger?: ColorLedger
  stock?: ColorStock
  onOpen: () => void
}

export default function ColorTile({
  line, color, ledger, stock, onOpen,
}: ColorTileProps) {
  const rolls = ledger?.rollsOnHand ?? 0
  const owned = rolls > 0
  const onOrder = ledger?.onOrder.length ?? 0
  const used = ledger?.usedGrams ?? 0
  // Drawn as what is on the shelf: a refill when every roll on hand is one.
  const drawn: FilamentVariant = ledger && ledger.onHandByVariant.spool === 0
    && ledger.onHandByVariant.refill > 0 ? 'refill' : 'spool'
  const percent = stock?.lowestPercent ?? null
  const trays = stock?.loaded.map(trayName).join(', ')
  const reorder = stock?.status === 'reorder'
  const code = color.code ? ` ${color.code}` : ''
  // Every tile names itself in full, including what a sighted person reads off
  // the badge and the tray tag: "Jade White" alone would say nothing of which
  // line it is in, or that you own two of it.
  const spoken = [
    `${line.label} ${color.name}${code}`,
    owned ? `owned: ${rollsLabel(rolls)}, ${formatExactGrams(ledger!.gramsAvailable)} available` : 'not owned',
    onOrder > 0 && `${rollsLabel(onOrder)} ordered`,
    trays && `in ${trays}${percent !== null ? `, ${percent}%` : ''}${reorder ? ', reorder' : ''}`,
    used ? `${formatExactGrams(used)} used` : null,
    color.discontinued && 'discontinued',
  ].filter(Boolean).join(', ')

  return (
    <ButtonBase
      onClick={onOpen}
      aria-label={spoken}
      aria-haspopup="dialog"
      data-state={stock ? 'loaded' : used ? 'used' : undefined}
      data-owned={owned ? 'true' : undefined}
      sx={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch',
        justifyContent: 'flex-start',
        textAlign: 'left',
        gap: 0.75,
        p: 1.25,
        pt: 1.5,
        minWidth: 0,
        borderRadius: '14px',
        border: '1px solid',
        borderColor: owned ? 'transparent' : 'divider',
        // Owned sits on the neutral selected wash, not the accent: the badge
        // already carries the accent, and a shelf of blue tiles would shout.
        bgcolor: owned ? 'action.selected' : 'background.paper',
        transition: `background-color 0.2s ${EASE_IOS}, border-color 0.2s ${EASE_IOS}`,
        '&:hover': { bgcolor: 'action.hover' },
        '& .tile-reel': { transition: `transform 0.35s ${EASE_IOS}` },
        '@media (hover: hover) and (prefers-reduced-motion: no-preference)': {
          '&:hover .tile-reel': { transform: 'translateY(-2px) rotate(-4deg)' },
        },
      }}
    >
      {/* Top row: the tray tag the printer would print, and the owned mark. */}
      <Box
        sx={{
          display: 'flex', justifyContent: 'center', alignItems: 'center', height: 64,
          position: 'relative',
        }}
      >
        {/* How many rolls, beside the reel they are rolls of. */}
        {owned && (
          <Typography
            aria-hidden
            sx={{
              position: 'absolute', left: { xs: 2, sm: 6 }, top: '50%', transform: 'translateY(-50%)',
              fontSize: '1.75rem', fontWeight: 650, lineHeight: 1, letterSpacing: '-0.02em',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {rolls}
          </Typography>
        )}
        <Box className="tile-reel">
          <SpoolArt
            hexes={color.hexes}
            variant={drawn}
            size={60}
            faded={color.discontinued}
          />
        </Box>
        {trays && (
          <Box
            aria-hidden
            sx={{
              position: 'absolute', top: -6, left: -4,
              px: 0.75, height: 20, display: 'flex', alignItems: 'center',
              borderRadius: '10px',
              bgcolor: reorder ? 'warning.main' : 'text.primary',
              color: 'background.paper',
              fontSize: '0.6875rem', fontWeight: 700, letterSpacing: '0.02em',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {trays}
          </Box>
        )}
        {owned && (
          <Box
            aria-hidden
            sx={{
              position: 'absolute', top: -6, right: -4,
              width: 22, height: 22, borderRadius: '50%',
              display: 'grid', placeItems: 'center',
              bgcolor: 'primary.main', color: 'primary.contrastText',
              // A ring of the tile's own ground, so the badge sits clear of a
              // flange it overlaps rather than merging into it.
              border: '2px solid', borderColor: 'background.paper',
              '@media (prefers-reduced-motion: no-preference)': {
                animation: `tile-owned 0.32s ${EASE_IOS}`,
              },
              '@keyframes tile-owned': {
                from: { transform: 'scale(0.4)', opacity: 0 },
                to: { transform: 'scale(1)', opacity: 1 },
              },
            }}
          >
            <CheckRoundedIcon sx={{ fontSize: 16 }} />
          </Box>
        )}
      </Box>

      <Box sx={{ minWidth: 0 }}>
        {/* Never tinted with its own hex: half the catalogue would fall
            through the contrast floor. Colour lives in the reel. */}
        <Typography
          variant="body2"
          sx={{
            fontWeight: owned || stock || used ? 650 : 500,
            lineHeight: 1.3,
            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
            overflow: 'hidden', overflowWrap: 'anywhere',
          }}
        >
          {color.name}
        </Typography>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ fontSize: '0.75rem', fontVariantNumeric: 'tabular-nums', mt: 0.25 }}
        >
          {color.discontinued ? <><span>{color.code}</span> · <i>discontinued</i></> : color.code}
        </Typography>
      </Box>

      {onOrder > 0 && (
        <Box
          aria-hidden
          sx={{
            display: 'inline-flex', alignItems: 'center', alignSelf: 'flex-start', gap: 0.5,
            px: 0.75, height: 20, borderRadius: '10px',
            border: '1px solid', borderColor: 'primary.main', color: 'primary.main',
            fontSize: '0.6875rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
          }}
        >
          <LocalShippingOutlinedIcon sx={{ fontSize: 13 }} />
          {onOrder} ordered
        </Box>
      )}

      {/* The Handy library bar: the reel's own colour, as long as what is left. */}
      {stock && (
        <Box aria-hidden sx={{ mt: 'auto' }}>
          <Box
            sx={{
              height: 4, borderRadius: 2, bgcolor: 'divider', overflow: 'hidden',
            }}
          >
            <Box
              sx={{
                height: '100%',
                width: `${percent ?? 100}%`,
                opacity: percent === null ? 0.45 : 1,
                background: color.hexes.length > 1
                  ? `linear-gradient(90deg, ${color.hexes[0]}, ${color.hexes[1]})`
                  : color.hexes[0],
                borderRadius: 2,
              }}
            />
          </Box>
          <Typography
            variant="body2"
            sx={{
              fontSize: '0.75rem', mt: 0.5, fontVariantNumeric: 'tabular-nums',
              color: reorder ? 'warning.main' : 'text.secondary',
              fontWeight: reorder ? 650 : undefined,
            }}
          >
            {percent === null ? 'Loaded' : `${percent}% left`}{reorder && ' · reorder'}
          </Typography>
        </Box>
      )}
      {(owned || used > 0) && (
        <Box sx={{ mt: stock ? 0 : 'auto' }}>
          {owned && (
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ fontSize: '0.75rem', fontVariantNumeric: 'tabular-nums', lineHeight: 1.4 }}
            >
              {formatExactGrams(ledger!.gramsAvailable)} available
            </Typography>
          )}
          {used > 0 && (
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ fontSize: '0.75rem', fontVariantNumeric: 'tabular-nums', lineHeight: 1.4 }}
            >
              {formatExactGrams(used)} used
            </Typography>
          )}
        </Box>
      )}
    </ButtonBase>
  )
}
