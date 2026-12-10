import { Box, Stack, Typography } from '@mui/material'
import { normalizeColor } from '../../../../lib/contracts/filamentUsage.ts'
import type { FilamentName } from './filamentNames.ts'

/**
 * A reported colour: swatch, then the catalogue name when it matched exactly
 * ("PLA Matte – Dark Brown", code and hex beneath), else the raw report.
 */
export function FilamentColorCell({ color, name }: { color: string | null; name: FilamentName | null }) {
  const hex = normalizeColor(color)
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      {hex && (
        <Box aria-hidden="true" sx={{
          width: 16, height: 16, border: '1px solid', borderColor: 'divider',
          bgcolor: hex, borderRadius: '50%', flexShrink: 0,
        }} />
      )}
      {name ? (
        <Box>
          <Typography variant="body2">{name.label}</Typography>
          <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
            {name.detail}
          </Typography>
        </Box>
      ) : (
        <span>{color ?? 'Unavailable'}</span>
      )}
    </Stack>
  )
}
