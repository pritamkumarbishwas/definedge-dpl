import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

import { Providers } from '@/app/providers'
import { store } from '@/services/demo/store'

import { MatchResultPage } from './match-result-page'

const FIND_TIMEOUT = { timeout: 5000 }

beforeAll(() => {
  // Radix overlays rely on pointer-capture and scroll APIs jsdom lacks.
  Element.prototype.setPointerCapture = () => undefined
  Element.prototype.releasePointerCapture = () => undefined
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.scrollIntoView = () => undefined
})

afterEach(() => {
  vi.restoreAllMocks()
})

beforeEach(() => {
  // Republishing and other mutations persist in the demo store; reseed per test.
  window.localStorage.clear()
  store.reset()
})

function renderPage(matchId: string) {
  return render(
    <Providers>
      <MemoryRouter initialEntries={[`/app/matches/${matchId}/result`]}>
        <Routes>
          <Route
            path="/app/matches/:matchId/result"
            element={<MatchResultPage />}
          />
        </Routes>
      </MemoryRouter>
    </Providers>,
  )
}

describe('MatchResultPage', () => {
  it('shows the published summary and amends the result', async () => {
    const user = userEvent.setup()
    renderPage('match-c3')

    expect(
      await screen.findByRole(
        'heading',
        { name: 'Match result' },
        FIND_TIMEOUT,
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('Titans CC won by 15 runs')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Amend result' }))

    const textarea = await screen.findByLabelText('Result text')
    expect(textarea).toHaveValue('Titans CC won by 15 runs')
    await user.clear(textarea)
    await user.type(textarea, 'Titans CC won by 15 runs (DLS adjusted)')

    await user.click(screen.getByRole('button', { name: 'Republish result' }))

    expect(
      await screen.findByText('Result published', {}, FIND_TIMEOUT),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('Titans CC won by 15 runs (DLS adjusted)'),
    ).toBeInTheDocument()
  })

  it('explains no result can be published for an abandoned match', async () => {
    renderPage('match-c2')

    expect(
      await screen.findByRole(
        'heading',
        { name: 'Match abandoned' },
        FIND_TIMEOUT,
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/no balls available to resume play/),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', {
        name: /Publish result|Republish result/,
      }),
    ).not.toBeInTheDocument()
  })

  it('shows a pending state for a scheduled match', async () => {
    renderPage('match-u2')

    expect(
      await screen.findByRole(
        'heading',
        { name: 'Result pending' },
        FIND_TIMEOUT,
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByText('The result flow opens when the match is complete.'),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Open scoring console' }),
    ).not.toBeInTheDocument()
  })

  it('links to the scoring console for a live match', async () => {
    renderPage('match-m1')

    expect(
      await screen.findByRole(
        'heading',
        { name: 'Result pending' },
        FIND_TIMEOUT,
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Open scoring console' }),
    ).toBeInTheDocument()
  })

  it('offers print and ball correction on the published summary', async () => {
    const user = userEvent.setup()
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {})
    renderPage('match-c3')

    expect(
      await screen.findByText('Titans CC won by 15 runs', {}, FIND_TIMEOUT),
    ).toBeInTheDocument()

    const correction = screen.getByRole('link', { name: 'Correct a ball' })
    expect(correction).toHaveAttribute('href', '/app/matches/match-c3/score')

    await user.click(screen.getByRole('button', { name: 'Print / Save PDF' }))
    expect(printSpy).toHaveBeenCalled()
  })
})
