import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'

import { Providers } from '@/app/providers'
import { store } from '@/services/demo/store'

import { MatchesPage } from './matches-page'

const FIND_TIMEOUT = { timeout: 5000 }

beforeEach(() => {
  // Cancels and other mutations persist in the demo store; reseed per test.
  window.localStorage.clear()
  store.reset()
})

function renderPage(initialEntry = '/app/matches') {
  return render(
    <Providers>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/app/matches" element={<MatchesPage />} />
          <Route
            path="/app/matches/:matchId/edit"
            element={<div>Edit match</div>}
          />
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

  it('shows the Results tab, scorers column and extended filters', async () => {
    renderPage('/app/matches?tab=completed')
    const table = await findTable()

    expect(screen.getByRole('tab', { name: 'Results' })).toBeInTheDocument()
    expect(bodyRowCount(table)).toBe(4)
    expect(
      screen.getByRole('columnheader', { name: 'Scorers' }),
    ).toBeInTheDocument()
    for (const label of ['Venue', 'Status', 'Scorer']) {
      expect(screen.getByRole('combobox', { name: label })).toBeInTheDocument()
    }
    expect(screen.getByLabelText('Date from')).toBeInTheDocument()
    expect(screen.getByLabelText('Date to')).toBeInTheDocument()

    const c3Row = within(table)
      .getAllByRole('row')
      .find((row) => row.textContent?.includes('Titans CC vs Lions CC'))
    expect(c3Row?.textContent).toContain('Kabir Singh')
  })

  it('cancels a scheduled match from the row actions menu', async () => {
    const user = userEvent.setup()
    renderPage('/app/matches?tab=upcoming')
    const table = await findTable()
    expect(bodyRowCount(table)).toBe(3)

    await user.click(
      screen.getByRole('button', {
        name: 'Row actions for Titans CC vs Hawks CC',
      }),
    )
    await user.click(await screen.findByRole('menuitem', { name: 'Cancel' }))

    const dialog = await screen.findByRole('alertdialog')
    const submit = within(dialog).getByRole('button', { name: 'Cancel match' })
    expect(submit).toBeDisabled()

    await user.type(within(dialog).getByLabelText(/Reason/), 'Flooded outfield')
    expect(submit).toBeEnabled()
    await user.click(submit)

    expect(
      await screen.findByText('Match cancelled', {}, FIND_TIMEOUT),
    ).toBeInTheDocument()
  })

  it('opens the edit wizard from the row actions menu', async () => {
    const user = userEvent.setup()
    renderPage('/app/matches?tab=upcoming')
    await findTable()

    await user.click(
      screen.getByRole('button', {
        name: 'Row actions for Titans CC vs Hawks CC',
      }),
    )
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }))

    expect(await screen.findByText('Edit match')).toBeInTheDocument()
  })

  it('bulk cancels the cancellable selected matches', async () => {
    const user = userEvent.setup()
    renderPage('/app/matches?tab=upcoming')
    const table = await findTable()

    await user.click(
      within(table).getByRole('checkbox', { name: 'Select all rows' }),
    )

    expect(screen.getByText('3 selected')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancel matches' }))

    const dialog = await screen.findByRole('alertdialog')
    expect(
      within(dialog).getByRole('heading', { name: 'Cancel matches' }),
    ).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText(/Reason/), 'Squad shortage')
    await user.click(
      within(dialog).getByRole('button', { name: 'Cancel matches' }),
    )

    expect(
      await screen.findByText('Matches cancelled', {}, FIND_TIMEOUT),
    ).toBeInTheDocument()
    // u1 (toss-done) is cancellable too, so the upcoming tab empties out.
    await waitFor(
      () => {
        const table = screen.queryByRole('table', { name: 'Matches' })
        expect(table ? bodyRowCount(table) : 0).toBe(0)
      },
      { timeout: FIND_TIMEOUT.timeout },
    )
  })
})
