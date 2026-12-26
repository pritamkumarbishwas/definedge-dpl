import { lazy } from 'react'

import { BrowserRouter, Navigate, Route, Routes } from 'react-router'

import { AdminShell } from '@/components/layout/admin-shell'
import { AuthShell } from '@/components/layout/auth-shell'
import { PublicShell } from '@/components/layout/public-shell'
import { LoginPage } from '@/features/auth/login-page'
import { NoAccessPage } from '@/features/auth/no-access-page'
import { HomePage } from '@/features/public/home-page'

import { RedirectIfAuthed, RequireAuth } from './guards'

// Route-level code splitting: each page becomes its own chunk so the initial
// bundle stays lean. Shells, guards and the landing pages stay eager; everything
// behind the shell chrome is lazy-loaded and rendered under the shells'
// <Suspense> boundary.
const DashboardPage = lazy(() =>
  import('@/features/dashboard/dashboard-page').then((m) => ({
    default: m.DashboardPage,
  })),
)
const MatchesPage = lazy(() =>
  import('@/features/matches/matches-page').then((m) => ({
    default: m.MatchesPage,
  })),
)
const MatchWizardPage = lazy(() =>
  import('@/features/matches/match-wizard-page').then((m) => ({
    default: m.MatchWizardPage,
  })),
)
const MatchDetailPage = lazy(() =>
  import('@/features/matches/match-detail-page').then((m) => ({
    default: m.MatchDetailPage,
  })),
)
const MatchResultPage = lazy(() =>
  import('@/features/matches/match-result-page').then((m) => ({
    default: m.MatchResultPage,
  })),
)
const ScoringConsolePage = lazy(() =>
  import('@/features/matches/scoring-console-page').then((m) => ({
    default: m.ScoringConsolePage,
  })),
)
const ForgotPasswordPage = lazy(() =>
  import('@/features/auth/forgot-password-page').then((m) => ({
    default: m.ForgotPasswordPage,
  })),
)
const TeamsPage = lazy(() =>
  import('@/features/teams/teams-page').then((m) => ({
    default: m.TeamsPage,
  })),
)
const TeamDetailPage = lazy(() =>
  import('@/features/teams/team-detail-page').then((m) => ({
    default: m.TeamDetailPage,
  })),
)
const PlayersPage = lazy(() =>
  import('@/features/players/players-page').then((m) => ({
    default: m.PlayersPage,
  })),
)
const PlayerDetailPage = lazy(() =>
  import('@/features/players/player-detail-page').then((m) => ({
    default: m.PlayerDetailPage,
  })),
)
const SettingsPage = lazy(() =>
  import('@/features/settings/settings-page').then((m) => ({
    default: m.SettingsPage,
  })),
)
const TournamentsPage = lazy(() =>
  import('@/features/tournaments/tournaments-page').then((m) => ({
    default: m.TournamentsPage,
  })),
)
const TournamentDetailPage = lazy(() =>
  import('@/features/tournaments/tournament-detail-page').then((m) => ({
    default: m.TournamentDetailPage,
  })),
)
const ActivityPage = lazy(() =>
  import('@/features/activity/activity-page').then((m) => ({
    default: m.ActivityPage,
  })),
)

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
