import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Fragment, useMemo } from 'react'

import {
  useChartPalette,
  type ChartPalette,
} from '@/components/charts/chart-colors'
import { Card, CardContent } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { computePhaseSplits } from '@/engine'
import type { InningsWithState } from '@/services'
import type { Player } from '@/types/domain'

interface Series {
  key: string
  label: string
  color: string
  overs: InningsWithState['overSummary']
}

interface ChartRow {
  over: number
  [seriesKey: string]: number | undefined
}

function buildSeries(
  innings: InningsWithState[],
  palette: ChartPalette,
): Series[] {
  return innings.map((entry, index) => ({
    key: `innings-${index}`,
    label: entry.team.shortName || `Innings ${index + 1}`,
    color: index === 0 ? palette.primary : palette.secondary,
    overs: entry.overSummary,
  }))
}

function buildRows(
  series: Series[],
  field: 'runs' | 'cumulativeRuns',
): ChartRow[] {
  const maxOver = series.reduce(
    (max, entry) => Math.max(max, ...entry.overs.map((over) => over.over), 0),
    0,
  )
  return Array.from({ length: maxOver }, (_, index) => {
    const over = index + 1
    const row: ChartRow = { over }
    for (const entry of series) {
      const found = entry.overs.find((item) => item.over === over)
      if (found) row[entry.key] = found[field]
    }
    return row
  })
}

function inningsLabel(entry: InningsWithState, index: number): string {
  const base = entry.team.shortName || `Innings ${index + 1}`
  return entry.innings.kind === 'super-over' ? `SO ${base}` : base
}

interface MatchChartsProps {
  innings: InningsWithState[]
  players: Player[]
  /** Match powerplay window; defaults to six overs inside the engine. */
  powerplayOvers?: number
}

/**
 * Stats tab for a match with started innings: Manhattan (runs per over with
 * wicket-taking overs highlighted), worm (cumulative runs), powerplay/death
 * splits, run-rate comparison, partnerships, and an extras pie per innings.
 * All numbers derive from the engine-reduced innings state.
 */
export function MatchCharts({
  innings,
  players,
  powerplayOvers,
}: MatchChartsProps) {
  const palette = useChartPalette()
  const series = useMemo(
    () => buildSeries(innings, palette),
    [innings, palette],
  )

  const manhattanRows = useMemo(() => buildRows(series, 'runs'), [series])
  const wormRows = useMemo(() => buildRows(series, 'cumulativeRuns'), [series])

  /** Wicket count per series per over, for the Manhattan highlight. */
  const wicketsByKey = useMemo(() => {
    const map = new Map<string, number>()
    for (const entry of series) {
      for (const over of entry.overs) {
        map.set(`${entry.key}:${over.over}`, over.wickets)
      }
    }
    return map
  }, [series])

  const phases = useMemo(
    () =>
      innings.map((entry, index) => ({
        key: entry.innings.id,
        label: inningsLabel(entry, index),
        splits: computePhaseSplits(entry.overSummary, {
          powerplayOvers: powerplayOvers ?? 6,
        }),
      })),
    [innings, powerplayOvers],
  )

  const partnerships = useMemo(
    () =>
      innings.flatMap((entry, index) => {
        const nameOf = (playerId: string) =>
          players.find((player) => player.id === playerId)?.name ??
          'Unknown player'
        return entry.state.partnerships.map((stand) => ({
          key: `${entry.innings.id}-${stand.number}`,
          inningsLabel: inningsLabel(entry, index),
          pair: `${nameOf(stand.batter1Id)} & ${nameOf(stand.batter2Id)}`,
          runs: stand.runs,
          balls: stand.balls,
          strikeRate:
            stand.balls > 0
              ? ((stand.runs / stand.balls) * 100).toFixed(1)
              : '—',
          unbroken: stand.unbroken,
        }))
      }),
    [innings, players],
  )

  const extrasByInnings = useMemo(
    () =>
      innings.map((entry, index) => ({
        key: entry.innings.id,
        label: inningsLabel(entry, index),
        extras: entry.state.extras,
      })),
    [innings],
  )

  const hasData = series.some((entry) => entry.overs.length > 0)
  if (!hasData) return null

  const tooltipStyle = {
    backgroundColor: palette.surface,
    border: `1px solid ${palette.border}`,
    borderRadius: 8,
    color: palette.foreground,
    fontSize: 12,
  }
  const axisProps = {
    tick: { fill: palette.axis, fontSize: 11 },
    stroke: palette.grid,
  }
  const pieColors = [
    palette.primary,
    palette.secondary,
    palette.tertiary,
    palette.quaternary,
    palette.quinary,
  ]
  const pieOpacity = [1, 0.72, 0.5, 0.85, 0.35]

  /** Accessible text summary under the Manhattan chart. */
  const manhattanSummary = useMemo(() => {
    let best: { label: string; runs: number; over: number } | undefined
    let wicketOvers = 0
    for (const entry of series) {
      for (const over of entry.overs) {
        if (!best || over.runs > best.runs) {
          best = { label: entry.label, runs: over.runs, over: over.over }
        }
        if (over.wickets > 0) wicketOvers += 1
      }
    }
    if (!best) return ''
    return `Highest over: ${best.label} ${best.runs} run${best.runs === 1 ? '' : 's'} (over ${best.over}). ${wicketOvers} over${wicketOvers === 1 ? '' : 's'} with a wicket.`
  }, [series])

  /** Accessible text summary under the worm chart. */
  const wormSummary = useMemo(() => {
    const totals = innings.map((entry) => {
      const name = entry.team.shortName || 'Innings'
      return `${name} ${entry.state.runs}/${entry.state.wickets} in ${entry.state.overs} ov`
    })
    return totals.length > 0 ? `Final scores: ${totals.join(' · ')}.` : ''
  }, [innings])

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="flex flex-col gap-2 p-4">
            <h3 className="text-body font-semibold text-foreground">
              Runs per over
            </h3>
            <div
              className="h-56 w-full"
              role="img"
              aria-label="Bar chart of runs scored each over by both teams. Overs with wickets are highlighted."
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={manhattanRows}
                  margin={{ top: 4, right: 8, bottom: 0, left: -16 }}
                >
                  <CartesianGrid stroke={palette.grid} vertical={false} />
                  <XAxis dataKey="over" name="Over" {...axisProps} />
                  <YAxis allowDecimals={false} {...axisProps} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    labelFormatter={(label) => `Over ${label}`}
                    cursor={{ fill: palette.grid, opacity: 0.4 }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: 12, color: palette.axis }}
                  />
                  {series.map((entry) => (
                    <Bar
                      key={entry.key}
                      dataKey={entry.key}
                      name={entry.label}
                      fill={entry.color}
                      radius={[2, 2, 0, 0]}
                      maxBarSize={18}
                    >
                      {manhattanRows.map((row, index) => (
                        <Cell
                          key={`${entry.key}-${index}`}
                          fill={
                            (wicketsByKey.get(`${entry.key}:${row.over}`) ??
                              0) > 0
                              ? palette.wicket
                              : entry.color
                          }
                        />
                      ))}
                    </Bar>
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
            {manhattanSummary ? (
              <p className="text-caption text-muted">{manhattanSummary}</p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-2 p-4">
            <h3 className="text-body font-semibold text-foreground">
              Worm (cumulative runs)
            </h3>
            <div
              className="h-56 w-full"
              role="img"
              aria-label="Line chart of cumulative runs by over for both teams."
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={wormRows}
                  margin={{ top: 4, right: 8, bottom: 0, left: -16 }}
                >
                  <CartesianGrid stroke={palette.grid} vertical={false} />
                  <XAxis dataKey="over" name="Over" {...axisProps} />
                  <YAxis {...axisProps} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    labelFormatter={(label) => `Over ${label}`}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: 12, color: palette.axis }}
                  />
                  {series.map((entry) => (
                    <Line
                      key={entry.key}
                      type="monotone"
                      dataKey={entry.key}
                      name={entry.label}
                      stroke={entry.color}
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 3 }}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
            {wormSummary ? (
              <p className="text-caption text-muted">{wormSummary}</p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="flex flex-col gap-2 p-4">
            <h3 className="text-body font-semibold text-foreground">
              Powerplay &amp; death overs
            </h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Innings</TableHead>
                  <TableHead>Phase</TableHead>
                  <TableHead className="text-right">Ovs</TableHead>
                  <TableHead className="text-right">Runs</TableHead>
                  <TableHead className="text-right">Wkts</TableHead>
                  <TableHead className="text-right">RR</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {phases.map((entry) => (
                  <Fragment key={entry.key}>
                    <TableRow>
                      <TableCell className="font-medium text-foreground">
                        {entry.label}
                      </TableCell>
                      <TableCell className="text-caption text-muted">
                        Powerplay
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {entry.splits.powerplay.overs}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {entry.splits.powerplay.runs}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {entry.splits.powerplay.wickets}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {entry.splits.powerplay.overs > 0
                          ? (
                              entry.splits.powerplay.runs /
                              entry.splits.powerplay.overs
                            ).toFixed(2)
                          : '—'}
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="font-medium text-foreground">
                        {entry.label}
                      </TableCell>
                      <TableCell className="text-caption text-muted">
                        Death
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {entry.splits.death.overs}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {entry.splits.death.runs}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {entry.splits.death.wickets}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {entry.splits.death.overs > 0
                          ? (
                              entry.splits.death.runs / entry.splits.death.overs
                            ).toFixed(2)
                          : '—'}
                      </TableCell>
                    </TableRow>
                  </Fragment>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-2 p-4">
            <h3 className="text-body font-semibold text-foreground">
              Run-rate comparison
            </h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Innings</TableHead>
                  <TableHead className="text-right">Runs</TableHead>
                  <TableHead className="text-right">Overs</TableHead>
                  <TableHead className="text-right">RR</TableHead>
                  <TableHead className="text-right">Req RR</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {innings.map((entry, index) => (
                  <TableRow key={entry.innings.id}>
                    <TableCell className="font-medium text-foreground">
                      {inningsLabel(entry, index)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {entry.state.runs}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {entry.state.overs}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {entry.state.runRate.toFixed(2)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {entry.state.requiredRunRate != null
                        ? entry.state.requiredRunRate.toFixed(2)
                        : '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {partnerships.length > 0 ? (
        <Card>
          <CardContent className="flex flex-col gap-2 p-4">
            <h3 className="text-body font-semibold text-foreground">
              Partnerships
            </h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Innings</TableHead>
                  <TableHead>Pair</TableHead>
                  <TableHead className="text-right">R</TableHead>
                  <TableHead className="text-right">B</TableHead>
                  <TableHead className="text-right">SR</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {partnerships.map((stand, index) => (
                  <TableRow key={stand.key}>
                    <TableCell className="tabular-nums text-muted">
                      {index + 1}
                    </TableCell>
                    <TableCell>{stand.inningsLabel}</TableCell>
                    <TableCell className="font-medium text-foreground">
                      {stand.pair}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {stand.runs}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {stand.balls}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {stand.strikeRate}
                    </TableCell>
                    <TableCell className="text-caption text-muted">
                      {stand.unbroken ? 'Not out' : '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {extrasByInnings.map((entry) => {
          const slices = [
            { name: 'Byes', value: entry.extras.byes },
            { name: 'Leg byes', value: entry.extras.legByes },
            { name: 'Wides', value: entry.extras.wides },
            { name: 'No balls', value: entry.extras.noBalls },
            { name: 'Penalties', value: entry.extras.penalties },
          ].filter((slice) => slice.value > 0)
          return (
            <Card key={entry.key}>
              <CardContent className="flex flex-col gap-2 p-4">
                <h3 className="text-body font-semibold text-foreground">
                  Extras · {entry.label}
                </h3>
                {slices.length > 0 ? (
                  <div
                    className="h-44 w-full"
                    role="img"
                    aria-label={`Pie chart of extras for ${entry.label}.`}
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={slices}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={36}
                          outerRadius={64}
                          paddingAngle={2}
                        >
                          {slices.map((slice, index) => (
                            <Cell
                              key={slice.name}
                              fill={pieColors[index % pieColors.length]}
                              fillOpacity={
                                pieOpacity[index % pieOpacity.length]
                              }
                            />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={tooltipStyle} />
                        <Legend
                          wrapperStyle={{ fontSize: 12, color: palette.axis }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="text-caption text-muted">No extras yet.</p>
                )}
                <p className="text-caption text-muted">
                  <span className="font-semibold tabular-nums text-foreground">
                    {entry.extras.total}
                  </span>{' '}
                  extra{entry.extras.total === 1 ? '' : 's'} (b{' '}
                  {entry.extras.byes}, lb {entry.extras.legByes}, w{' '}
                  {entry.extras.wides}
                  {entry.extras.noBalls > 0
                    ? `, nb ${entry.extras.noBalls}`
                    : ''}
                  {entry.extras.penalties > 0
                    ? `, p ${entry.extras.penalties}`
                    : ''}
                  )
                  {slices.length > 0
                    ? ` — largest: ${slices.reduce((max, slice) => (slice.value > max.value ? slice : max), slices[0]).name}.`
                    : '.'}
                </p>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
