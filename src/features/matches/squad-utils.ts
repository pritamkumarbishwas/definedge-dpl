import type { XvInput } from '@/services'

export interface TeamSquad {
  xi: string[]
  bench: string[]
  captainId: string
  keeperId: string
}

export type SquadMap = Record<string, TeamSquad>

export const emptySquad = (): TeamSquad => ({
  xi: [],
  bench: [],
  captainId: '',
  keeperId: '',
})

export function toXv(teamId: string, squad: TeamSquad): XvInput {
  return {
    teamId,
    xi: squad.xi.map((playerId) => ({
      playerId,
      isCaptain: playerId === squad.captainId,
      isKeeper: playerId === squad.keeperId,
    })),
    substitutes: squad.bench.map((playerId) => ({ playerId })),
  }
}

/** Squads a map of teamId → squad into XvInput pairs for saveSquads. */
export function squadMapToXvs(squads: SquadMap): XvInput[] {
  return Object.entries(squads).map(([teamId, squad]) => toXv(teamId, squad))
}
