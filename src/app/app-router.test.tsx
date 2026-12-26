import { render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it } from 'vitest'

import { getServices } from '@/services'

import App from './App'

const FIND_TIMEOUT = { timeout: 8000 }

beforeAll(() => {
  // Radix overlays rely on pointer-capture and scroll APIs jsdom lacks.
  Element.prototype.setPointerCapture = () => undefined
  Element.prototype.releasePointerCapture = () => undefined
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.scrollIntoView = () => undefined
})

beforeAll(async () => {
  // Unknown emails fall back to the default admin, so any address signs in.
  await getServices().auth.signIn({
    email: 'smoke-test@example.com',
    password: 'demo1234',
  })
})

async function expectRoute(path: string, heading: string) {
  window.history.pushState({}, '', path)
  render(<App />)
  expect(
    await screen.findByRole('heading', { name: heading }, FIND_TIMEOUT),
  ).toBeInTheDocument()
}

describe('lazy routes render through AppRouter', () => {
  it('renders the dashboard', async () => {
    await expectRoute('/app', 'Dashboard')
  })

  it('renders the matches list', async () => {
    await expectRoute('/app/matches', 'Matches')
  })

  it('renders the match wizard', async () => {
    await expectRoute('/app/matches/new', 'New match')
  })

  it('renders the match detail page', async () => {
    await expectRoute('/app/matches/match-m1', 'Falcons CC vs Titans CC')
  })

  it('renders the scoring console', async () => {
    await expectRoute('/app/matches/match-m1/score', 'Scoring console')
  })

  it('renders the result page', async () => {
    await expectRoute('/app/matches/match-c3/result', 'Match result')
  })

  it('renders the teams list', async () => {
    await expectRoute('/app/teams', 'Teams')
  })

  it('renders the players list', async () => {
    await expectRoute('/app/players', 'Players')
  })

  it('renders the settings page', async () => {
    await expectRoute('/app/settings', 'Settings')
  })

  it('renders the tournaments list', async () => {
    await expectRoute('/app/tournaments', 'Tournaments')
  })

  it('renders the activity page', async () => {
    await expectRoute('/app/activity', 'Activity')
  })
})
