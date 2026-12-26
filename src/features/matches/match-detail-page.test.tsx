import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeAll, describe, expect, it } from 'vitest'

import { Providers } from '@/app/providers'

import { MatchDetailPage } from './match-detail-page'

const FIND_TIMEOUT = { timeout: 5000 }

beforeAll(() => {
  // Radix overlays rely on pointer-capture and scroll APIs jsdom lacks.
  Element.prototype.setPointerCapture = () => undefined
  Element.prototype.releasePointerCapture = () => undefined
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.scrollIntoView = () => undefined
})

function renderPage(matchId: string) {
  return render(
    <Providers>
      <MemoryRouter initialEntries={[`/app/matches/${matchId}`]}>
        <Routes>
          <Route path="/app/matches/:matchId" element={<MatchDetailPage />} />
        </Routes>
      </MemoryRouter>
    </Providers>,
  )
}

describe('MatchDetailPage', () => {
  it('shows the live score, scoring link and eight tabs for a live match', async () => {
    renderPage('match-m1')

    expect(
      await screen.findByRole(
        'heading',
        { name: 'Falcons CC vs Titans CC' },
        FIND_TIMEOUT,
      ),
    ).toBeInTheDocument()
    for (const label of [
      'Overview',
      'Scorecard',
      'Commentary',
      'Squads',
      'Stats',
      'Timeline',
      'Audit',
      'Info',
    ]) {
      expect(screen.getByRole('tab', { name: label })).toBeInTheDocument()
    }

    expect(
      screen.getByRole('link', { name: 'Open scoring console' }),
    ).toBeInTheDocument()
    expect(screen.getAllByText(/Run rate/).length).toBeGreaterThan(0)
    expect(
      screen.getByRole('button', { name: 'Match actions' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Edit squads')).not.toBeInTheDocument()
  })

  it('switches between squads, info and audit tabs', async () => {
    const user = userEvent.setup()
    renderPage('match-m1')
    await screen.findByRole(
      'heading',
      { name: 'Falcons CC vs Titans CC' },
      FIND_TIMEOUT,
    )

    await user.click(screen.getByRole('tab', { name: 'Squads' }))
    expect(
      await screen.findByRole('region', { name: 'Falcons CC squad' }),
    ).toBeInTheDocument()
    expect(screen.getAllByText(/XI 11\/11/).length).toBeGreaterThan(0)

    await user.click(screen.getByRole('tab', { name: 'Info' }))
    expect(
      screen.getAllByText('Greenfield Stadium, Metro City').length,
    ).toBeGreaterThan(0)
    expect(screen.getByText('T20')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Audit' }))
    expect(await screen.findByText('Match moved to live')).toBeInTheDocument()
    expect(screen.getByText('Toss')).toBeInTheDocument()
  })

  it('offers start and toss recording for a scheduled match', async () => {
    const user = userEvent.setup()
    renderPage('match-u2')

    expect(
      await screen.findByRole(
        'heading',
        { name: 'Titans CC vs Hawks CC' },
        FIND_TIMEOUT,
      ),
    ).toBeInTheDocument()
    const recordToss = screen.getByRole('button', {
      name: 'Record toss',
    })
    expect(recordToss).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Start match' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Finalize draft')).not.toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: 'Titans CC' }))
    expect(recordToss).toBeEnabled()
  })

  it('cancels a scheduled match through the reason dialog', async () => {
    const user = userEvent.setup()
    renderPage('match-u2')
    await screen.findByRole(
      'heading',
      { name: 'Titans CC vs Hawks CC' },
      FIND_TIMEOUT,
    )

    await user.click(screen.getByRole('button', { name: 'Match actions' }))
    await user.click(
      await screen.findByRole('menuitem', { name: 'Cancel match' }),
    )

    const dialog = await screen.findByRole('alertdialog')
    const confirm = within(dialog).getByRole('button', {
      name: 'Cancel match',
    })
    expect(confirm).toBeDisabled()

    await user.type(within(dialog).getByLabelText('Reason'), 'Rain all day')
    expect(confirm).toBeEnabled()
    await user.click(confirm)

    expect(
      await screen.findByText('Match cancelled', {}, FIND_TIMEOUT),
    ).toBeInTheDocument()
    expect(
      await screen.findByText(/Cancelled — Rain all day/),
    ).toBeInTheDocument()
  })

  it('lets a draft be finalised and its squads edited', async () => {
    const user = userEvent.setup()
    renderPage('match-d1')

    expect(
      await screen.findByRole(
        'heading',
        { name: 'Falcons CC vs Hawks CC' },
        FIND_TIMEOUT,
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('Draft')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Finalize draft' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Squads' }))
    await user.click(await screen.findByRole('button', { name: 'Edit squads' }))

    expect(
      screen.getByRole('region', { name: 'Falcons CC squad' }),
    ).toBeInTheDocument()
    expect(
      within(
        screen.getByRole('region', { name: 'Falcons CC squad' }),
      ).getByText(/XI \d+\/11 · Bench \d+\/4/),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Save squads' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(
      screen.queryByRole('button', { name: 'Save squads' }),
    ).not.toBeInTheDocument()
  })

  it('shows the result and publish link for a completed match', async () => {
    renderPage('match-c3')

    expect(
      await screen.findByRole(
        'heading',
        { name: 'Titans CC vs Lions CC' },
        FIND_TIMEOUT,
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Not published|Result published/),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Publish result|View result/ }),
    ).toBeInTheDocument()
  })

  it('shows the expanded scorecard with Wd, Nb columns and totals', async () => {
    const user = userEvent.setup()
    renderPage('match-c3')
    await screen.findByRole(
      'heading',
      { name: 'Titans CC vs Lions CC' },
      FIND_TIMEOUT,
    )

    await user.click(screen.getByRole('tab', { name: 'Scorecard' }))

    expect(
      await screen.findByRole('columnheader', { name: 'Wd' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Nb' })).toBeInTheDocument()
    expect(
      screen.getAllByText(/\(\d+(\.\d+)? ov, RR \d+\.\d\d\)/).length,
    ).toBeGreaterThan(0)
  })

  it('shows the stats tab with partnerships, phases, run rates and extras', async () => {
    const user = userEvent.setup()
    renderPage('match-m1')
    await screen.findByRole(
      'heading',
      { name: 'Falcons CC vs Titans CC' },
      FIND_TIMEOUT,
    )

    await user.click(screen.getByRole('tab', { name: 'Stats' }))

    expect(
      await screen.findByRole('heading', { name: 'Runs per over' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Worm (cumulative runs)' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Powerplay & death overs' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Run-rate comparison' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Partnerships' }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole('heading', { name: /^Extras · / }).length,
    ).toBeGreaterThan(0)
  })

  it('shows ball-by-ball commentary with filters', async () => {
    const user = userEvent.setup()
    renderPage('match-m1')
    await screen.findByRole(
      'heading',
      { name: 'Falcons CC vs Titans CC' },
      FIND_TIMEOUT,
    )

    await user.click(screen.getByRole('tab', { name: 'Commentary' }))

    const filters = await screen.findByRole('tablist', {
      name: 'Commentary filters',
    })
    for (const label of ['All', 'Boundaries', 'Wickets', 'Overs']) {
      expect(
        within(filters).getByRole('tab', { name: label }),
      ).toBeInTheDocument()
    }
    const feed = screen.getByRole('list', { name: 'Commentary feed' })
    expect(within(feed).getAllByRole('listitem').length).toBeGreaterThan(0)

    await user.click(within(filters).getByRole('tab', { name: 'Overs' }))
    expect(
      (await screen.findAllByRole('region', { name: /over digest/ })).length,
    ).toBeGreaterThan(0)
  })

  it('shows the timeline with match events', async () => {
    const user = userEvent.setup()
    renderPage('match-m1')
    await screen.findByRole(
      'heading',
      { name: 'Falcons CC vs Titans CC' },
      FIND_TIMEOUT,
    )

    await user.click(screen.getByRole('tab', { name: 'Timeline' }))

    expect(
      await screen.findByText('Match start', {}, FIND_TIMEOUT),
    ).toBeInTheDocument()
    expect(screen.getByText('Toss')).toBeInTheDocument()
  })
})
