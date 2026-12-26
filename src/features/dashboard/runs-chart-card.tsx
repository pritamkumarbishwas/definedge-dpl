import { useQuery } from '@tanstack/react-query'
import { BarChart3 } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { useChartPalette } from '@/components/charts/chart-colors'
import { getServices } from '@/services'

import { DashboardSection } from './dashboard-section'

export function RunsChartCard() {
  const palette = useChartPalette()
  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['dashboard', 'runs-per-match'],
    queryFn: () => getServices().dashboard.getRunsPerMatch(10),
  })
  const points = data ?? []
  const summary =
    points.length > 0
      ? (() => {
          const best = points.reduce((max, point) =>
            point.runs > max.runs ? point : max,
          )
          const worst = points.reduce((min, point) =>
            point.runs < min.runs ? point : min,
          )
          const average = Math.round(
            points.reduce((total, point) => total + point.runs, 0) /
              points.length,
          )
          return `Across the last ${points.length} completed match${points.length === 1 ? '' : 'es'}: highest ${best.runs} (${best.label}), lowest ${worst.runs} (${worst.label}), average ${average}.`
        })()
      : ''

  return (
    <DashboardSection
      title="Runs per match"
      icon={<BarChart3 className="size-4" />}
      isLoading={isPending}
      error={error}
      onRetry={() => refetch()}
      isEmpty={points.length === 0}
      emptyTitle="No completed matches"
      emptyDescription="Runs per match appears once matches are completed."
      skeletonCount={1}
    >
      <div
        className="h-56 w-full"
        role="img"
        aria-label="Bar chart of total runs scored in each of the most recent completed matches."
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={points}
            margin={{ top: 4, right: 8, bottom: 4, left: -12 }}
          >
            <CartesianGrid stroke={palette.grid} vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fill: palette.axis, fontSize: 10 }}
              stroke={palette.grid}
              interval={0}
              angle={-18}
              textAnchor="end"
              height={44}
            />
            <YAxis
              tick={{ fill: palette.axis, fontSize: 11 }}
              stroke={palette.grid}
              allowDecimals={false}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: palette.surface,
                border: `1px solid ${palette.border}`,
                borderRadius: 8,
                color: palette.foreground,
                fontSize: 12,
              }}
              cursor={{ fill: palette.grid, opacity: 0.4 }}
            />
            <Bar
              dataKey="runs"
              name="Runs"
              fill={palette.primary}
              radius={[3, 3, 0, 0]}
              maxBarSize={32}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {summary ? (
        <p className="mt-2 text-caption text-muted">{summary}</p>
      ) : null}
    </DashboardSection>
  )
}
