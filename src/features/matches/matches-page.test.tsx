import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'

import { Providers } from '@/app/providers'

import { MatchesPage } from './matches-page'

const FIND_TIMEOUT = { timeout: 5000 }

function renderPage(initialEntry = '/app/matches') {
  return render(
    <Providers>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/app/matches" element={<MatchesPage />} />
          <Route
            path="/app/matches/:matchId"
            element={<div>Match detail</div>}
          />
        </Routes>
      </MemoryRouter>
    </Providers>,
  )
}

async function findTable(): Promise<HTMLElement> {
  return screen.findByRole('table', { name: 'Matches' }, FIND_TIMEOUT)
}

function bodyRowCount(table: HTMLElement): number {
  return within(table).getAllByRole('row').length - 1
}

describe('MatchesPage', () => {
  it('renders the fixture table with tabs and filters', async () => {
    renderPage()
    const table = await findTable()

    expect(bodyRowCount(table)).toBeGreaterThan(5)
    expect(
      screen.getByRole('button', { name: 'Falcons CC vs Titans CC' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Live' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Drafts' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Team' })).toBeInTheDocument()
  })

  it('scopes rows to the live tab from the URL', async () => {
    renderPage('/app/matches?tab=live')
    const table = await findTable()

    expect(bodyRowCount(table)).toBe(2)
    expect(
      screen.getByRole('button', { name: 'Falcons CC vs Titans CC' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Lions CC vs Hawks CC' }),
    ).toBeInTheDocument()
  })

  it('renders the month calendar with fixture chips', async () => {
    renderPage('/app/matches?view=calendar&month=2026-12')
    await screen.findByRole('heading', { name: 'December 2026' }, FIND_TIMEOUT)

    expect(
      screen.getByRole('button', {
        name: /Falcons CC versus Titans CC, Thu, 24 Dec 2026/,
      }),
    ).toBeInTheDocument()
    expect(screen.getByText('FLC v TTN')).toBeInTheDocument()
  })

  it('navigates to a fixture from a calendar chip', async () => {
    const user = userEvent.setup()
    renderPage('/app/matches?view=calendar&month=2026-12')
    const chip = await screen.findByRole(
      'button',
      { name: /Falcons CC versus Titans CC/ },
      FIND_TIMEOUT,
    )

    await user.click(chip)
    expect(await screen.findByText('Match detail')).toBeInTheDocument()
  })

  it('offers bulk scorer assignment once rows are selected', async () => {
    const user = userEvent.setup()
    renderPage()
    const table = await findTable()

    const firstRow = within(table).getAllByRole('row')[1]
    const checkbox = within(firstRow).getByRole('checkbox', {
      name: /Select .* versus/,
    })
    await user.click(checkbox)

    expect(screen.getByText('1 selected')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Assign scorers' }),
    ).toBeInTheDocument()
  })
})
