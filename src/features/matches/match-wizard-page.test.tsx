import { render, screen } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { Providers } from '@/app/providers'

import { MatchWizardPage } from './match-wizard-page'

beforeAll(() => {
  // Radix Select needs pointer-capture and scroll APIs jsdom lacks.
  Element.prototype.setPointerCapture = () => undefined
  Element.prototype.releasePointerCapture = () => undefined
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.scrollIntoView = () => undefined
})

function renderWizard(initialEntry = '/app/matches/new') {
  return render(
    <Providers>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/app/matches/new" element={<MatchWizardPage />} />
          <Route
            path="/app/matches/:matchId/edit"
            element={<MatchWizardPage />}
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

async function selectOption(
  user: UserEvent,
  comboboxName: RegExp,
  optionName: string | RegExp,
) {
  await user.click(screen.getByRole('combobox', { name: comboboxName }))
  await user.click(await screen.findByRole('option', { name: optionName }))
}

async function clickNext(user: UserEvent) {
  await user.click(screen.getByRole('button', { name: /^Next$/ }))
}

/** Taps the first 11 unselected roster players to complete one XI. */
async function pickXi(user: UserEvent, team: string) {
  await vi.waitFor(() => {
    const region = screen.getByRole('region', { name: `${team} squad` })
    expect(region.querySelectorAll('button').length).toBeGreaterThan(0)
  })
  for (let i = 0; i < 11; i += 1) {
    const region = screen.getByRole('region', { name: `${team} squad` })
    const unselected = Array.from(
      region.querySelectorAll<HTMLButtonElement>(
        `[aria-label="${team} roster"] button`,
      ),
    ).filter((button) => button.getAttribute('aria-pressed') === 'false')
    expect(unselected.length).toBeGreaterThan(0)
    await user.click(unselected[0])
  }
}

describe('MatchWizardPage', () => {
  it('renders the fixture step with the step indicator', () => {
    renderWizard()
    expect(
      screen.getByRole('heading', { name: 'New match' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Fixture/ })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: /Team A/ })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: /Team B/ })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Save as draft' }),
    ).toBeInTheDocument()
  })

  it('blocks progression until two different teams are chosen', async () => {
    const user = userEvent.setup()
    renderWizard()

    await clickNext(user)
    expect(
      await screen.findByText('Select the first team.'),
    ).toBeInTheDocument()

    await selectOption(user, /Team A/, 'Falcons CC')
    await selectOption(user, /Team B/, 'Falcons CC')
    await clickNext(user)
    expect(
      await screen.findByText('A match needs two different teams.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: /Team A/ })).toBeInTheDocument()
  })

  it('saves a draft without squads and lands on the match detail', async () => {
    const user = userEvent.setup()
    renderWizard()

    await selectOption(user, /Team A/, 'Falcons CC')
    await selectOption(user, /Team B/, 'Titans CC')
    await clickNext(user)

    await selectOption(user, /Venue/, /Greenfield Stadium/)
    await clickNext(user)

    await clickNext(user)
    expect(
      await screen.findByText(/Build both XIs in batting order/),
    ).toBeInTheDocument()

    await user.click(
      await screen.findByRole('button', { name: 'Save as draft' }),
    )
    expect(
      await screen.findByText('Match detail', undefined, { timeout: 5000 }),
    ).toBeInTheDocument()
  })

  it('blocks review until both XIs are complete and requires scorers to create', async () => {
    const user = userEvent.setup()
    renderWizard()

    await selectOption(user, /Team A/, 'Falcons CC')
    await selectOption(user, /Team B/, 'Titans CC')
    await clickNext(user)
    await selectOption(user, /Venue/, /Greenfield Stadium/)
    await clickNext(user)
    await clickNext(user)

    await clickNext(user)
    const squadErrors = await screen.findAllByText(
      'Select exactly 11 players in batting order.',
    )
    expect(squadErrors).toHaveLength(2)

    await pickXi(user, 'Falcons CC')
    await pickXi(user, 'Titans CC')
    await clickNext(user)
    expect(
      screen.getByRole('heading', { level: 2, name: 'Squads' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Create match' }))
    expect(
      await screen.findByText(
        'Assign at least one scorer before creating the match.',
      ),
    ).toBeInTheDocument()
  })

  it('shows a review summary before creating the match', async () => {
    const user = userEvent.setup()
    renderWizard()

    await selectOption(user, /Team A/, 'Falcons CC')
    await selectOption(user, /Team B/, 'Titans CC')
    await clickNext(user)
    await selectOption(user, /Venue/, /Greenfield Stadium/)
    await clickNext(user)
    await selectOption(user, /Toss winner/, 'Titans CC')
    await user.click(screen.getByRole('radio', { name: 'Bowl first' }))
    await clickNext(user)
    await pickXi(user, 'Falcons CC')
    await pickXi(user, 'Titans CC')
    await clickNext(user)

    expect(
      screen.getByRole('heading', { level: 2, name: 'Fixture' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 2, name: 'Venue & format' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 2, name: 'Rules & officials' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 2, name: 'Squads' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Falcons CC vs Titans CC')).toBeInTheDocument()
    expect(
      screen.getByText('Titans CC won the toss and elected to bowl'),
    ).toBeInTheDocument()
    expect(screen.getAllByText('XI 11/11 · Bench 0')).toHaveLength(2)
    expect(
      screen.getByRole('button', { name: 'Create match' }),
    ).toBeInTheDocument()
  })

  it('shows the toss winner options and the election radios', async () => {
    const user = userEvent.setup()
    renderWizard()

    await selectOption(user, /Team A/, 'Falcons CC')
    await selectOption(user, /Team B/, 'Titans CC')
    await clickNext(user)
    await selectOption(user, /Venue/, /Greenfield Stadium/)
    await clickNext(user)

    expect(
      screen.getByRole('combobox', { name: /Toss winner/ }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Bat first' })).toBeNull()

    await selectOption(user, /Toss winner/, 'Falcons CC')
    expect(
      await screen.findByRole('radio', { name: 'Bat first' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Bat first' })).toHaveAttribute(
      'data-state',
      'checked',
    )

    await user.click(screen.getByRole('radio', { name: 'Bowl first' }))
    expect(screen.getByRole('radio', { name: 'Bowl first' })).toHaveAttribute(
      'data-state',
      'checked',
    )

    await selectOption(user, /Toss winner/, 'Not recorded yet')
    expect(screen.queryByRole('radio', { name: 'Bat first' })).toBeNull()
  })

  it('prefills a stored match in edit mode and saves the changes', async () => {
    const user = userEvent.setup()
    renderWizard('/app/matches/match-u3/edit')

    expect(
      await screen.findByRole('heading', { name: 'Edit match' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Create match' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Save as draft' }),
    ).not.toBeInTheDocument()
    await vi.waitFor(() => {
      expect(
        screen.getByRole('combobox', { name: /Team A/ }),
      ).not.toHaveTextContent('Select.')
    })

    await clickNext(user)
    await clickNext(user)
    await clickNext(user)
    await clickNext(user)
    expect(
      await screen.findAllByText(/XI 11\/11/, undefined, { timeout: 5000 }),
    ).not.toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(
      await screen.findByText('Match detail', undefined, { timeout: 5000 }),
    ).toBeInTheDocument()
  })

  it('adds a new venue from the venue step and selects it', async () => {
    const user = userEvent.setup()
    renderWizard()

    await selectOption(user, /Team A/, 'Falcons CC')
    await selectOption(user, /Team B/, 'Titans CC')
    await clickNext(user)

    await user.click(screen.getByRole('button', { name: '+ Add venue' }))
    await user.type(await screen.findByLabelText(/Venue name/), 'Westside Park')
    await user.type(screen.getByLabelText(/^City$/), 'Metro City')
    await user.click(screen.getByRole('button', { name: 'Add venue' }))

    await vi.waitFor(() => {
      expect(
        screen.queryByText('Create a new venue and select it for this match.'),
      ).not.toBeInTheDocument()
    })
    await vi.waitFor(() => {
      expect(screen.getByRole('combobox', { name: /Venue/ })).toHaveTextContent(
        'Westside Park, Metro City',
      )
    })
  })
})
