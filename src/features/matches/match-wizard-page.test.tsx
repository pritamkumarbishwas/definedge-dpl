import { render, screen } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeAll, describe, expect, it } from 'vitest'

import { Providers } from '@/app/providers'

import { MatchWizardPage } from './match-wizard-page'

beforeAll(() => {
  // Radix Select needs pointer-capture and scroll APIs jsdom lacks.
  Element.prototype.setPointerCapture = () => undefined
  Element.prototype.releasePointerCapture = () => undefined
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.scrollIntoView = () => undefined
})

function renderWizard() {
  return render(
    <Providers>
      <MemoryRouter initialEntries={['/app/matches/new']}>
        <Routes>
          <Route path="/app/matches/new" element={<MatchWizardPage />} />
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
      screen.queryByRole('button', { name: 'Save as draft' }),
    ).not.toBeInTheDocument()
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

  it('requires scorers and full XIs when creating the match', async () => {
    const user = userEvent.setup()
    renderWizard()

    await selectOption(user, /Team A/, 'Falcons CC')
    await selectOption(user, /Team B/, 'Titans CC')
    await clickNext(user)
    await selectOption(user, /Venue/, /Greenfield Stadium/)
    await clickNext(user)
    await clickNext(user)

    await user.click(
      await screen.findByRole('button', { name: 'Create match' }),
    )
    expect(
      await screen.findByText(
        'Assign at least one scorer before creating the match.',
      ),
    ).toBeInTheDocument()
  })
})
