import { formatOvers } from '@/engine'
import { BallChip } from '@/components/ui/ball-chip'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { InningsWithState } from '@/services'
import type { Player, Team } from '@/types/domain'

function playerName(players: Player[], id: string | null | undefined): string {
  if (!id) return '—'
  return players.find((player) => player.id === id)?.name ?? 'Unknown player'
}

function sectionLabel(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-')
}

export function InningsScorecard({
  innings,
  players,
  bowlingTeam,
}: {
  innings: InningsWithState
  players: Player[]
  bowlingTeam: Team
}) {
  const { team, state } = innings
  const currentStrikerId = innings.currentStrikerId
  const battingHeading = `batting-${sectionLabel(team.name)}`
  const bowlingHeading = `bowling-${sectionLabel(bowlingTeam.name)}`
  const extrasHeading = `extras-${sectionLabel(team.name)}`
  const fowHeading = `fow-${sectionLabel(team.name)}`
  const batted = state.batting.filter((batter) => batter.hasBatted)
  const didNotBat = state.batting.filter((batter) => !batter.hasBatted)

  return (
    <div className="flex flex-col gap-6">
      {state.currentOver.length > 0 ? (
        <section
          aria-labelledby={`${battingHeading}-over`}
          className="flex flex-col gap-2"
        >
          <h4
            id={`${battingHeading}-over`}
            className="text-caption font-semibold uppercase tracking-wide text-muted"
          >
            Over {state.currentOverNumber}
          </h4>
          <div className="flex flex-wrap gap-1.5">
            {state.currentOver.map((token, index) => (
              <BallChip
                key={`${state.currentOverNumber}-${index}`}
                result={token}
              />
            ))}
          </div>
        </section>
      ) : null}

      <section aria-labelledby={battingHeading} className="flex flex-col gap-2">
        <h4
          id={battingHeading}
          className="text-caption font-semibold uppercase tracking-wide text-muted"
        >
          Batting · {team.name}
        </h4>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Batter</TableHead>
              <TableHead className="text-right">R</TableHead>
              <TableHead className="text-right">B</TableHead>
              <TableHead className="text-right">4s</TableHead>
              <TableHead className="text-right">6s</TableHead>
              <TableHead className="text-right">SR</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {batted.map((batter) => (
              <TableRow key={batter.playerId}>
                <TableCell>
                  <span className="font-medium text-foreground">
                    {playerName(players, batter.playerId)}
                    {(
                      currentStrikerId
                        ? batter.playerId === currentStrikerId && !batter.out
                        : batter.isStriker
                    ) ? (
                      <span className="text-muted"> *</span>
                    ) : null}
                  </span>
                  {batter.out && batter.dismissal ? (
                    <span className="block text-caption text-muted">
                      {batter.dismissal.kind} · {batter.dismissal.over} ov
                    </span>
                  ) : batter.retiredHurt && !batter.out ? (
                    <span className="block text-caption text-muted">
                      retired hurt
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {batter.runs}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {batter.balls}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {batter.fours}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {batter.sixes}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {batter.strikeRate.toFixed(1)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <p className="text-body text-muted">
          <span className="font-semibold tabular-nums text-foreground">
            {team.shortName} {state.runs}/{state.wickets}
          </span>{' '}
          ({state.overs} ov, RR {state.runRate.toFixed(2)})
        </p>
        {didNotBat.length > 0 ? (
          <p className="text-caption text-muted">
            Did not bat:{' '}
            {didNotBat
              .map((batter) => playerName(players, batter.playerId))
              .join(', ')}
          </p>
        ) : null}
      </section>

      <section aria-labelledby={bowlingHeading} className="flex flex-col gap-2">
        <h4
          id={bowlingHeading}
          className="text-caption font-semibold uppercase tracking-wide text-muted"
        >
          Bowling · {bowlingTeam.name}
        </h4>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Bowler</TableHead>
              <TableHead className="text-right">O</TableHead>
              <TableHead className="text-right">M</TableHead>
              <TableHead className="text-right">R</TableHead>
              <TableHead className="text-right">W</TableHead>
              <TableHead className="text-right">Econ</TableHead>
              <TableHead className="text-right">Wd</TableHead>
              <TableHead className="text-right">Nb</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {state.bowling.map((bowler) => (
              <TableRow key={bowler.playerId}>
                <TableCell className="font-medium text-foreground">
                  {playerName(players, bowler.playerId)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatOvers(bowler.balls)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {bowler.maidens}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {bowler.runs}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {bowler.wickets}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {bowler.economy.toFixed(2)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {bowler.wides}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {bowler.noBalls}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      <section aria-labelledby={extrasHeading} className="flex flex-col gap-1">
        <h4
          id={extrasHeading}
          className="text-caption font-semibold uppercase tracking-wide text-muted"
        >
          Extras
        </h4>
        <p className="text-body text-muted">
          <span className="font-semibold tabular-nums text-foreground">
            {state.extras.total}
          </span>{' '}
          (b {state.extras.byes}, lb {state.extras.legByes}, w{' '}
          {state.extras.wides}
          {state.extras.noBalls > 0 ? `, nb ${state.extras.noBalls}` : ''}
          {state.extras.penalties > 0 ? `, p ${state.extras.penalties}` : ''})
        </p>
      </section>

      {state.fow.length > 0 ? (
        <section aria-labelledby={fowHeading} className="flex flex-col gap-2">
          <h4
            id={fowHeading}
            className="text-caption font-semibold uppercase tracking-wide text-muted"
          >
            Fall of wickets
          </h4>
          <ul className="flex flex-col gap-1 text-caption text-muted">
            {state.fow.map((fall) => (
              <li key={fall.wicketNumber}>
                <span className="font-medium tabular-nums text-foreground">
                  {fall.teamRuns}/{fall.wicketNumber}
                </span>{' '}
                ({playerName(players, fall.dismissedPlayerId)}, {fall.over} ov)
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
