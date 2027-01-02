// What completed prints used: which colours, which types, when, and on what.
//
// One range and one measure, set once at the top, scope everything below them.
import { useMemo, useState } from 'react'
import {
  Accordion, AccordionDetails, AccordionSummary, Box, Paper, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material'
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded'
import { filamentByKey } from '../../../../../lib/contracts/bambuFilaments.ts'
import type { FilamentPrint } from '../../../../../lib/contracts/filamentUsage.ts'
import { formatMoney } from '../../model/cost.ts'
import {
  bucketsOf, colorUseOf, costOfPrints, costliestPrints, hexesOfInk, isCompleted, printsBeforeRange, printsInRange,
  typeUseOf,
} from '../../model/insights.ts'
import type { BucketUnit, ColorUse, Ink, PriceOf, UsageBucket, UsageRange } from '../../model/insights.ts'
import { formatExactGrams } from '../../model/shelf.ts'
import { colorLabel, formatGrams } from '../../model/usage.ts'
import { Swatch } from '../Swatch.tsx'
import ColourColumns from './ColourColumns.tsx'
import RankedBars from './RankedBars.tsx'
import { twoColumns } from './layout.ts'
import { Section } from './Section.tsx'

type Measure = 'cost' | 'weight'

const TOP_COLORS = 10

const inkName = (ink: Ink): string => ink.key
  ? colorLabel(ink.key)
  : `Other ${ink.material || 'filament'} ${ink.color}`.trim()

const shortName = (ink: Ink): string => (ink.key && filamentByKey(ink.key)?.name) || inkName(ink)

const printsLabel = (count: number): string => `${count} ${count === 1 ? 'print' : 'prints'}`

const dateOf = (at: Date, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat(undefined, options).format(at)

const bucketAxis = (bucket: UsageBucket, unit: BucketUnit): string =>
  dateOf(bucket.from, unit === 'month' ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' })

function bucketTitle(bucket: UsageBucket, unit: BucketUnit): string {
  if (unit === 'month') return dateOf(bucket.from, { month: 'long', year: 'numeric' })
  const day = { day: 'numeric', month: 'short' } as const
  if (unit === 'day') return dateOf(bucket.from, { weekday: 'short', ...day })
  const last = new Date(bucket.to.getFullYear(), bucket.to.getMonth(), bucket.to.getDate() - 1)
  return `${dateOf(bucket.from, day)} to ${dateOf(last, day)}`
}

const toggleSx = { px: 1.5, textTransform: 'none', whiteSpace: 'nowrap' } as const

export default function ActivityPanel({ prints, currency, priceOf, now }: {
  prints: readonly FilamentPrint[]
  /** Null when nothing is priced, or in more than one currency: weight is all there is. */
  currency: string | null
  priceOf: PriceOf
  now: Date
}) {
  const [range, setRange] = useState<UsageRange>('all')
  const [wanted, setMeasure] = useState<Measure>('cost')
  const measure: Measure = currency ? wanted : 'weight'

  const completed = useMemo(() => prints.filter(isCompleted), [prints])
  const shown = useMemo(() => printsInRange(completed, range, now), [completed, range, now])
  const before = useMemo(() => printsBeforeRange(completed, range, now), [completed, range, now])
  const uses = useMemo(() => colorUseOf(shown, priceOf), [shown, priceOf])
  const types = useMemo(() => typeUseOf(uses), [uses])
  const { unit, buckets } = useMemo(() => bucketsOf(completed, range, priceOf, now), [completed, range, priceOf, now])
  const top = useMemo(() => costliestPrints(shown, currency ? priceOf : () => null), [shown, currency, priceOf])

  const money = (amount: number) => formatMoney(amount, currency!)
  const valueOf = (use: { cost: number | null; grams: number }) => (measure === 'cost' ? use.cost ?? 0 : use.grams)
  const format = measure === 'cost' ? money : formatGrams
  const costText = (cost: number | null) => (cost === null ? 'No price' : money(cost))

  const total = costOfPrints(shown, priceOf)
  const amount = measure === 'cost' ? total.cost : total.grams
  const previous = before && costOfPrints(before, priceOf)
  const previousAmount = previous && (measure === 'cost' ? previous.cost : previous.grams)
  const change = previousAmount ? Math.round((amount / previousAmount - 1) * 100) : null

  // Ranked by whichever measure is shown, and stacked in that order in every
  // column, so a colour keeps its place from one week to the next.
  const ranked = [...uses].sort((a, b) => valueOf(b) - valueOf(a)).filter(use => valueOf(use) > 0)
  const rank = new Map(ranked.map((use, index) => [use.id, index]))
  const partOf = (use: ColorUse) => ({ id: use.id, name: inkName(use), hexes: hexesOfInk(use), value: valueOf(use) })
  const typeRows = [...types].sort((a, b) => valueOf(b) - valueOf(a)).filter(type => valueOf(type) > 0)
  const share = (value: number) => `${amount > 0 ? Math.round((value / amount) * 100) : 0}%`
  const other = (use: { cost: number | null; grams: number }) =>
    (measure === 'cost' ? formatGrams(use.grams) : currency ? costText(use.cost) : null)

  return (
    <Paper component="section" aria-labelledby="activity-heading" sx={{ p: 2 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1.5, justifyContent: 'space-between', alignItems: { sm: 'flex-start' } }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h2" component="h2" id="activity-heading">What you print with</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            <Box component="span" sx={{ fontWeight: 650, color: 'text.primary' }}>{format(amount)}</Box>
            {' '}in {shown.length} completed {shown.length === 1 ? 'print' : 'prints'}
            {change !== null && (
              <>, {change === 0 ? 'the same as' : `${Math.abs(change)}% ${change > 0 ? 'more' : 'less'} than`} the {range} days before</>
            )}.
            {measure === 'cost' && total.grams - total.pricedGrams >= 1 && (
              <> {formatGrams(total.grams - total.pricedGrams)} has no price and shows only under Weight.</>
            )}
          </Typography>
        </Box>
        <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', flexShrink: 0 }}>
          <ToggleButtonGroup size="small" exclusive value={range} aria-label="Time range"
            onChange={(_event, next: UsageRange | null) => { if (next !== null) setRange(next) }}>
            <ToggleButton value={30} sx={toggleSx}>30 days</ToggleButton>
            <ToggleButton value={90} sx={toggleSx}>90 days</ToggleButton>
            <ToggleButton value="all" sx={toggleSx}>All time</ToggleButton>
          </ToggleButtonGroup>
          {currency && (
            <ToggleButtonGroup size="small" exclusive value={measure} aria-label="Measure"
              onChange={(_event, next: Measure | null) => { if (next !== null) setMeasure(next) }}>
              <ToggleButton value="cost" sx={toggleSx}>Cost</ToggleButton>
              <ToggleButton value="weight" sx={toggleSx}>Weight</ToggleButton>
            </ToggleButtonGroup>
          )}
        </Stack>
      </Stack>

      {ranked.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 3 }}>
          {measure === 'cost' && total.grams > 0 ? 'Nothing printed in this range has a price.' : 'No completed prints in this range.'}
        </Typography>
      ) : (
        <Stack sx={{ gap: 3, mt: 2.5 }}>
          <Section title={`Colours by ${unit}`} note="Each column is drawn in the filaments it used.">
            <ColourColumns
              label={`Filament used per ${unit}, by colour`}
              format={format}
              formatTick={value => (measure === 'cost'
                ? new Intl.NumberFormat(undefined, {
                  style: 'currency', currency: currency!, minimumFractionDigits: 0, maximumFractionDigits: 2,
                }).format(value)
                : formatGrams(value))}
              columns={buckets.map(bucket => ({
                id: bucket.from.toISOString(),
                axis: bucketAxis(bucket, unit),
                title: bucketTitle(bucket, unit),
                parts: bucket.uses.map(partOf).filter(part => part.value > 0)
                  .sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0)),
              }))}
            />
          </Section>

          <Box sx={twoColumns}>
            <Section title="Most used colours">
              <RankedBars
                label="Most used colours"
                format={format}
                rows={ranked.slice(0, TOP_COLORS).map(use => ({
                  id: use.id,
                  name: inkName(use),
                  value: format(valueOf(use)),
                  detail: [share(valueOf(use)), other(use), printsLabel(use.prints)].filter(Boolean).join(' · '),
                  parts: [partOf(use)],
                }))}
              />
            </Section>
            <Stack sx={{ gap: 3, minWidth: 0 }}>
              <Section title="By filament type">
                <RankedBars
                  label="Use by filament type"
                  format={format}
                  rows={typeRows.map(type => ({
                    id: type.id,
                    name: type.label,
                    value: format(valueOf(type)),
                    detail: [share(valueOf(type)), other(type), `${type.colors.length} ${type.colors.length === 1 ? 'colour' : 'colours'}`]
                      .filter(Boolean).join(' · '),
                    parts: type.colors.map(partOf).sort((a, b) => b.value - a.value),
                  }))}
                />
              </Section>
              <Section title={currency ? 'Most expensive prints' : 'Heaviest prints'}>
                <Stack component="ol" aria-label={currency ? 'Most expensive prints' : 'Heaviest prints'} sx={{ listStyle: 'none', m: 0, p: 0 }}>
                  {top.map((entry, index) => (
                    <Stack
                      component="li"
                      key={`${entry.print.startedAt} ${index}`}
                      direction="row"
                      sx={{ gap: 1, alignItems: 'center', py: 0.75, borderTop: '1px solid', borderColor: 'divider' }}
                    >
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{entry.print.title ?? 'Untitled print'}</Typography>
                        <Typography variant="body2" color="text.secondary">
                          {[
                            entry.print.startedAt && dateOf(new Date(entry.print.startedAt), { day: 'numeric', month: 'short', year: 'numeric' }),
                            currency && formatGrams(entry.grams),
                            entry.inks.length === 1 ? shortName(entry.inks[0]) : `${entry.inks.length} colours`,
                          ].filter(Boolean).join(' · ')}
                        </Typography>
                      </Box>
                      <Stack direction="row" aria-hidden sx={{ gap: 0.25 }}>
                        {entry.inks.slice(0, 4).map(ink => <Swatch key={ink.id} hexes={hexesOfInk(ink)} size={14} />)}
                      </Stack>
                      <Typography variant="body2" sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                        {currency ? costText(entry.cost) : formatGrams(entry.grams)}
                      </Typography>
                    </Stack>
                  ))}
                </Stack>
              </Section>
            </Stack>
          </Box>

          <Accordion disableGutters sx={{ boxShadow: 'none', '&::before': { display: 'none' } }}>
            <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />} id="usage-data-heading" aria-controls="usage-data">
              <Typography>All the figures</Typography>
            </AccordionSummary>
            <AccordionDetails>
              <Stack sx={{ gap: 3 }}>
                <TableContainer tabIndex={0} aria-label="Use by colour">
                  <Table size="small" sx={{ minWidth: 520 }}>
                    <TableHead><TableRow>
                      <TableCell>Colour</TableCell>
                      <TableCell align="right">Used</TableCell>
                      {currency && <TableCell align="right">Cost</TableCell>}
                      <TableCell align="right">Prints</TableCell>
                    </TableRow></TableHead>
                    <TableBody>{uses.map(use => (
                      <TableRow key={use.id}>
                        <TableCell>
                          <Stack direction="row" sx={{ gap: 1, alignItems: 'center' }}>
                            <Swatch hexes={hexesOfInk(use)} size={14} />{inkName(use)}
                          </Stack>
                        </TableCell>
                        <TableCell align="right">{formatExactGrams(use.grams)}</TableCell>
                        {currency && <TableCell align="right">{costText(use.cost)}</TableCell>}
                        <TableCell align="right">{use.prints}</TableCell>
                      </TableRow>
                    ))}</TableBody>
                  </Table>
                </TableContainer>
                <TableContainer tabIndex={0} aria-label={`Use by ${unit}`}>
                  <Table size="small" sx={{ minWidth: 520 }}>
                    <TableHead><TableRow>
                      <TableCell>{{ day: 'Day', week: 'Week', month: 'Month' }[unit]}</TableCell>
                      <TableCell align="right">Used</TableCell>
                      {currency && <TableCell align="right">Cost</TableCell>}
                      <TableCell>Most used</TableCell>
                    </TableRow></TableHead>
                    <TableBody>{buckets.map(bucket => (
                      <TableRow key={bucket.from.toISOString()}>
                        <TableCell>{bucketTitle(bucket, unit)}</TableCell>
                        <TableCell align="right">{formatExactGrams(bucket.uses.reduce((sum, use) => sum + use.grams, 0))}</TableCell>
                        {currency && <TableCell align="right">{money(bucket.uses.reduce((sum, use) => sum + (use.cost ?? 0), 0))}</TableCell>}
                        <TableCell>{bucket.uses[0] ? inkName(bucket.uses[0]) : 'Nothing printed'}</TableCell>
                      </TableRow>
                    ))}</TableBody>
                  </Table>
                </TableContainer>
              </Stack>
            </AccordionDetails>
          </Accordion>
        </Stack>
      )}
    </Paper>
  )
}
