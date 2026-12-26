import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useMemo } from 'react'

import {
  useChartPalette,
  type ChartPalette,
} from '@/components/charts/chart-colors'
import { Card, CardContent } from '@/components/ui/card'
import type { InningsWithState } from '@/services'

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

export interface MatchChartsProps {
  innings: InningsWithState[]
}

/**
 * Manhattan (runs per over, wicket-taking overs highlighted) and worm
 * (cumulative runs) charts for a match with started innings.
 */
export function MatchCharts({ innings }: MatchChartsProps) {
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

  return (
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
                <Legend wrapperStyle={{ fontSize: 12, color: palette.axis }} />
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
                          (wicketsByKey.get(`${entry.key}:${row.over}`) ?? 0) >
                          0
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
                <Legend wrapperStyle={{ fontSize: 12, color: palette.axis }} />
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
        </CardContent>
      </Card>
    </div>
  )
}
