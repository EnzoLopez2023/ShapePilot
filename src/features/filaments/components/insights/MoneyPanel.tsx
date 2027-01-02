// What filament has cost and what of it is left: the whole history, to date.
import { useMemo } from 'react'
import { Box, Link, Paper, Stack, Typography } from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { LineChart } from '@mui/x-charts/LineChart'
import { Link as RouterLink } from 'react-router-dom'
import { filamentByKey } from '../../../../../lib/contracts/bambuFilaments.ts'
import type { ColorLedger, FilamentOrder } from '../../../../../lib/contracts/filamentOrders.ts'
import type { FilamentPrint, FilamentUsage } from '../../../../../lib/contracts/filamentUsage.ts'
import { formatMoney } from '../../model/cost.ts'
import {
  costOfPrints, isCompleted, moneyFlowOf, purchasesOf, runwayOf, shelfValueOf, soleCurrency,
} from '../../model/insights.ts'
import type { PriceOf, Runway } from '../../model/insights.ts'
import { rollsLabel } from '../../model/shelf.ts'
import { colorLabel, formatGrams } from '../../model/usage.ts'
import { Swatch } from '../Swatch.tsx'
import RankedBars from './RankedBars.tsx'
import { twoColumns } from './layout.ts'
import { Figure, Section } from './Section.tsx'

const formatDay = (at: Date, year = false): string =>
  new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', ...(year && { year: 'numeric' }) }).format(at)

const printsLabel = (count: number): string => `${count} ${count === 1 ? 'print' : 'prints'}`

function lasts({ weeks }: Runway): string {
  if (weeks < 1) return 'Under a week'
  if (weeks < 9) return `About ${Math.round(weeks)} ${Math.round(weeks) === 1 ? 'week' : 'weeks'}`
  return weeks < 52 ? `About ${Math.round(weeks / 4.345)} months` : 'Over a year'
}

export default function MoneyPanel({ usage, prints, orders, ledgers, priceOf, now }: {
  usage: FilamentUsage
  prints: readonly FilamentPrint[]
  orders: readonly FilamentOrder[]
  ledgers: ReadonlyMap<string, ColorLedger>
  priceOf: PriceOf
  now: Date
}) {
  const theme = useTheme()
  const { currency, mixed } = useMemo(() => soleCurrency(orders), [orders])
  const shelf = useMemo(() => shelfValueOf(ledgers, priceOf), [ledgers, priceOf])
  const bought = useMemo(() => purchasesOf(orders), [orders])
  const completed = useMemo(() => prints.filter(isCompleted), [prints])
  const spent = useMemo(() => costOfPrints(completed, priceOf), [completed, priceOf])
  const flow = useMemo(
    () => (currency ? moneyFlowOf(orders, completed, priceOf, now) : []), [currency, orders, completed, priceOf, now])
  const runway = useMemo(() => runwayOf(ledgers, prints, now).slice(0, 6), [ledgers, prints, now])

  const money = (amount: number) => formatMoney(amount, currency!)
  const { stopped, since, unweighedEntries } = usage.coverage
  const unpriced = spent.grams - spent.pricedGrams

  return (
    <Paper component="section" aria-labelledby="usage-heading" sx={{ p: 2 }}>
      <Typography variant="h2" component="h2" id="usage-heading" sx={{ scrollMarginTop: { xs: 140, md: 90 } }}>Print usage</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
        {usage.coverage.prints === 0 ? 'No recorded prints yet. ' : <>
          {printsLabel(usage.coverage.prints)}{since && <> since {formatDay(new Date(since), true)}</>}, from{' '}
        </>}
        <Link component={RouterLink} to="/admin/el-ement-statistics">EL-ement Statistics</Link>.
        {currency && ' Costs are what you paid, with tax, shipping and discounts shared across each order.'}
        {mixed && ' Your orders are in more than one currency, so there are no cost totals.'}
      </Typography>

      <Box
        component="dl"
        sx={{
          m: 0, mt: 2, display: 'grid', gap: 2,
          gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' },
        }}
      >
        <Figure
          label="On the shelf now"
          value={currency ? money(shelf.value) : formatGrams(shelf.grams)}
          detail={<>
            {currency && <>{formatGrams(shelf.grams)} · </>}{rollsLabel(shelf.rolls)}
            {currency && shelf.unpricedGrams > 0 && <> · {formatGrams(shelf.unpricedGrams)} has no price</>}
          </>}
        />
        <Figure
          label="Completed prints"
          value={currency ? money(spent.cost) : formatGrams(spent.grams)}
          detail={currency && unpriced >= 1
            ? <>{formatGrams(spent.pricedGrams)} priced · {formatGrams(unpriced)} has no price</>
            : <>{formatGrams(spent.grams)} · {printsLabel(completed.length)}</>}
        />
        {currency && (
          <Figure
            label="Filament bought"
            value={money(bought.delivered)}
            detail={<>{rollsLabel(bought.rolls)}{bought.onTheWay > 0 && <> · {money(bought.onTheWay)} more on the way</>}</>}
          />
        )}
        {currency && bought.perKg !== null && (
          <Figure
            label="Average price"
            value={`${money(bought.perKg)}/kg`}
            detail={completed.length > 0 ? <>{money(spent.cost / completed.length)} a completed print</> : 'Across every roll'}
          />
        )}
      </Box>

      {stopped.prints > 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
          {printsLabel(stopped.prints)} stopped early and used about {formatGrams(stopped.grams)}, judged by how long
          {stopped.prints === 1 ? ' it' : ' each'} ran. That comes off the shelf but is not in the cost of completed prints.
          {stopped.untimed > 0 && <> {stopped.untimed} of them reported no run time and {stopped.untimed === 1 ? 'counts' : 'count'} in full.</>}
        </Typography>
      )}
      {unweighedEntries > 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {unweighedEntries} recorded {unweighedEntries === 1 ? 'filament has' : 'filaments have'} no weight and {unweighedEntries === 1 ? 'counts' : 'count'} as nothing used.
        </Typography>
      )}

      <Box sx={{ ...twoColumns, mt: 3 }}>
        <Stack sx={{ gap: 3, minWidth: 0 }}>
          {shelf.lines.length > 0 && (
            <Section title="On the shelf by type">
              <RankedBars
                label="Filament on the shelf by type"
                format={currency ? money : formatGrams}
                rows={shelf.lines.map(line => ({
                  id: line.id,
                  name: line.label,
                  value: currency ? money(line.value) : formatGrams(line.grams),
                  detail: [
                    ...(currency ? [formatGrams(line.grams)] : []), rollsLabel(line.rolls),
                    `${line.colors.length} ${line.colors.length === 1 ? 'colour' : 'colours'}`,
                  ].join(' · '),
                  parts: line.colors.map(color => ({
                    id: color.key,
                    name: filamentByKey(color.key)?.name ?? color.key,
                    hexes: filamentByKey(color.key)?.hexes ?? ['#9E9E9E'],
                    value: currency ? color.value ?? 0 : color.grams,
                  })),
                }))}
              />
            </Section>
          )}
          {runway.length > 0 && (
            <Section title="Running out next" note="At your pace over the last 60 days.">
              <Stack component="ul" aria-label="Colours running out next" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                {runway.map(entry => (
                  <Stack
                    component="li"
                    key={entry.key}
                    direction="row"
                    sx={{ gap: 1, alignItems: 'center', py: 0.75, borderTop: '1px solid', borderColor: 'divider' }}
                  >
                    <Swatch hexes={filamentByKey(entry.key)?.hexes ?? ['#9E9E9E']} />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="body2">{colorLabel(entry.key)}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {formatGrams(entry.gramsLeft)} left · {formatGrams(entry.gramsPerWeek)} a week
                        {entry.onOrder > 0 && <> · {rollsLabel(entry.onOrder)} on the way</>}
                      </Typography>
                    </Box>
                    <Typography variant="body2" sx={{ fontWeight: 600, textAlign: 'right' }}>{lasts(entry)}</Typography>
                  </Stack>
                ))}
              </Stack>
            </Section>
          )}
        </Stack>
        {flow.length > 1 && currency && (
          <Section title="Bought and printed" note="Running totals. Most of the gap between the lines is on your shelf.">
            <LineChart
              height={240}
              skipAnimation
              aria-label="Filament bought and filament used by completed prints, added up over time"
              margin={{ left: 0, right: 24, top: 8, bottom: 0 }}
              xAxis={[{
                scaleType: 'time', data: flow.map(point => point.day), tickNumber: 5,
                valueFormatter: (day: Date) => formatDay(day),
              }]}
              yAxis={[{
                min: 0, width: 52, tickNumber: 5,
                valueFormatter: (value: number) => new Intl.NumberFormat(undefined, {
                  style: 'currency', currency, maximumFractionDigits: 0,
                }).format(value),
              }]}
              series={[
                { id: 'bought', label: 'Bought', data: flow.map(point => point.bought), curve: 'stepAfter', showMark: false, color: theme.palette.primary.main, valueFormatter: value => money(value ?? 0) },
                { id: 'printed', label: 'Used by completed prints', data: flow.map(point => point.printed), curve: 'linear', showMark: false, color: theme.palette.warning.main, valueFormatter: value => money(value ?? 0) },
              ]}
              grid={{ horizontal: true }}
              sx={{ minWidth: 0, '& .MuiChartsLegend-root': { flexWrap: 'wrap' } }}
            />
          </Section>
        )}
      </Box>
    </Paper>
  )
}
