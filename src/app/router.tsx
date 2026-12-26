import { BrowserRouter, Navigate, Route, Routes } from 'react-router'

import { AdminShell } from '@/components/layout/admin-shell'
import { AuthShell } from '@/components/layout/auth-shell'
import { PublicShell } from '@/components/layout/public-shell'
import { ActivityPage } from '@/features/activity/activity-page'
import { ForgotPasswordPage } from '@/features/auth/forgot-password-page'
import { LoginPage } from '@/features/auth/login-page'
import { NoAccessPage } from '@/features/auth/no-access-page'
import { DashboardPage } from '@/features/dashboard/dashboard-page'
import { MatchDetailPage } from '@/features/matches/match-detail-page'
import { MatchesPage } from '@/features/matches/matches-page'
import { MatchResultPage } from '@/features/matches/match-result-page'
import { MatchWizardPage } from '@/features/matches/match-wizard-page'
import { ScoringConsolePage } from '@/features/matches/scoring-console-page'
import { PlayerDetailPage } from '@/features/players/player-detail-page'
import { PlayersPage } from '@/features/players/players-page'
import { HomePage } from '@/features/public/home-page'
import { SettingsPage } from '@/features/settings/settings-page'
import { TournamentDetailPage } from '@/features/tournaments/tournament-detail-page'
import { TournamentsPage } from '@/features/tournaments/tournaments-page'
import { TeamDetailPage } from '@/features/teams/team-detail-page'
import { TeamsPage } from '@/features/teams/teams-page'

import { RedirectIfAuthed, RequireAuth } from './guards'

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public site */}
        <Route element={<PublicShell />}>
          <Route index element={<HomePage />} />
        </Route>

        {/* Public auth area */}
        <Route
          element={
            <RedirectIfAuthed>
              <AuthShell />
            </RedirectIfAuthed>
          }
        >
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/sign-in" element={<Navigate to="/login" replace />} />
        </Route>

        <Route path="/no-access" element={<NoAccessPage />} />

        {/* Protected admin area */}
        <Route
          path="/app"
          element={
            <RequireAuth>
              <AdminShell />
            </RequireAuth>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="matches" element={<MatchesPage />} />
          <Route path="matches/new" element={<MatchWizardPage />} />
          <Route path="matches/:matchId" element={<MatchDetailPage />} />
          <Route
            path="matches/:matchId/score"
            element={<ScoringConsolePage />}
          />
          <Route path="matches/:matchId/result" element={<MatchResultPage />} />
          <Route path="teams" element={<TeamsPage />} />
          <Route path="teams/:teamId" element={<TeamDetailPage />} />
          <Route path="players" element={<PlayersPage />} />
          <Route path="players/:playerId" element={<PlayerDetailPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="tournaments" element={<TournamentsPage />} />
          <Route
            path="tournaments/:tournamentId"
            element={<TournamentDetailPage />}
          />
          <Route path="activity" element={<ActivityPage />} />
        </Route>

        {/* Defaults */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
