import { BrowserRouter, Navigate, Route, Routes } from 'react-router'

import { AdminShell } from '@/components/layout/admin-shell'
import { AuthShell } from '@/components/layout/auth-shell'
import { ComingSoon } from '@/components/common/coming-soon'
import { NoAccessPage } from '@/features/auth/no-access-page'
import { SignInPage } from '@/features/auth/sign-in-page'
import { DashboardPage } from '@/features/dashboard/dashboard-page'

import { RequireAuth } from './guards'

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public auth area */}
        <Route element={<AuthShell />}>
          <Route path="/sign-in" element={<SignInPage />} />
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
          <Route path="matches" element={<ComingSoon title="Matches" />} />
          <Route path="teams" element={<ComingSoon title="Teams" />} />
          <Route path="players" element={<ComingSoon title="Players" />} />
          <Route
            path="tournaments"
            element={<ComingSoon title="Tournaments" />}
          />
          <Route path="settings" element={<ComingSoon title="Settings" />} />
        </Route>

        {/* Defaults */}
        <Route path="/" element={<Navigate to="/app" replace />} />
        <Route path="*" element={<Navigate to="/app" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
