import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeAll, describe, expect, it } from 'vitest'

import { Providers } from '@/app/providers'

import { ScoringConsolePage } from './scoring-console-page'

const FIND_TIMEOUT = { timeout: 5000 }

beforeAll(() => {
  // Radix Select needs pointer-capture and scroll APIs jsdom lacks.
  Element.prototype.setPointerCapture = () => undefined
  Element.prototype.releasePointerCapture = () => undefined
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.scrollIntoView = () => undefined
})

function renderPage(matchId: string) {
  return render(
    <Providers>
      <MemoryRouter initialEntries={[`/app/matches/${matchId}/score`]}>
        <Routes>
          <Route
            path="/app/matches/:matchId/score"
            element={<ScoringConsolePage />}
          />
        </Routes>
      </MemoryRouter>
    </Providers>,
  )
}

function scoreText(): number {
  const nodes = Array.from(document.querySelectorAll('[aria-live="polite"]'))
  const el = nodes.find((node) => /^\d+\/\d+/.test(node.textContent ?? ''))
  return parseInt(el?.textContent ?? 'NaN', 10)
}

describe('ScoringConsolePage', () => {
  it('shows the live context for a live match', async () => {
    renderPage('match-m1')

    expect(
      await screen.findByRole(
        'heading',
        { name: 'Scoring console' },
        FIND_TIMEOUT,
      ),
    ).toBeInTheDocument()
    expect(scoreText()).toBeGreaterThan(0)
    expect(
      screen.getByRole('heading', { name: 'At the crease' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('group', { name: 'Runs off bat' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Extras' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: /Bowler/ })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Record ball' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Undo last ball' }),
    ).toBeInTheDocument()
  })

  it('records a delivery and undoes it', async () => {
    const user = userEvent.setup()
    renderPage('match-m1')
    await screen.findByRole('button', { name: 'Record ball' }, FIND_TIMEOUT)

    const before = scoreText()
    const runsGroup = screen.getByRole('group', { name: 'Runs off bat' })
    await user.click(within(runsGroup).getByRole('button', { name: '1' }))
    await user.click(screen.getByRole('button', { name: 'Record ball' }))

    expect(
      await screen.findByText('Ball recorded', {}, FIND_TIMEOUT),
    ).toBeInTheDocument()
    expect(scoreText()).toBe(before + 1)

    await user.click(screen.getByRole('button', { name: 'Undo last ball' }))
    expect(
      await screen.findByText('Last ball undone', {}, FIND_TIMEOUT),
    ).toBeInTheDocument()
    expect(scoreText()).toBe(before)
  })

  it('voids a recent delivery with a reason', async () => {
    const user = userEvent.setup()
    renderPage('match-m1')
    await screen.findByText('Recent deliveries', {}, FIND_TIMEOUT)

    await user.click(screen.getAllByRole('button', { name: 'Void' })[0])

    const dialog = await screen.findByRole('alertdialog')
    const confirm = within(dialog).getByRole('button', {
      name: 'Void ball',
    })
    expect(confirm).toBeDisabled()

    await user.type(
      within(dialog).getByLabelText('Reason'),
      'Scorer misread the call',
    )
    expect(confirm).toBeEnabled()
    await user.click(confirm)

    expect(
      await screen.findByText('Delivery voided', {}, FIND_TIMEOUT),
    ).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('syncs pending deliveries on demand', async () => {
    const user = userEvent.setup()
    renderPage('match-m1')

    expect(
      await screen.findByText(/3 deliveries pending sync/, {}, FIND_TIMEOUT),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Sync now' }))

    expect(
      await screen.findByText('Deliveries synced', {}, FIND_TIMEOUT),
    ).toBeInTheDocument()
    expect(screen.queryByText(/pending sync/)).not.toBeInTheDocument()
  })

  it('blocks scoring for a match that has not started', async () => {
    renderPage('match-u2')

    expect(
      await screen.findByText(
        /only available for live matches/,
        {},
        FIND_TIMEOUT,
      ),
    ).toBeInTheDocument()
  })

  it('shows the locked banner for a completed match', async () => {
    renderPage('match-c3')

    expect(
      await screen.findByRole(
        'heading',
        { name: 'Scoring console' },
        FIND_TIMEOUT,
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Locked — scoring is closed for this completed match/),
    ).toBeInTheDocument()
  })

  it('selects runs and records with keyboard shortcuts', async () => {
    const user = userEvent.setup()
    renderPage('match-m1')
    await screen.findByRole('button', { name: 'Record ball' }, FIND_TIMEOUT)

    const before = scoreText()
    const runsGroup = screen.getByRole('group', { name: 'Runs off bat' })
    await user.keyboard('3')
    expect(
      within(runsGroup).getByRole('button', { name: '3', pressed: true }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Record ball' }))
    expect(
      await screen.findByText('Ball recorded', {}, FIND_TIMEOUT),
    ).toBeInTheDocument()
    expect(scoreText()).toBe(before + 3)

    await user.keyboard('u')
    expect(
      await screen.findByText('Last ball undone', {}, FIND_TIMEOUT),
    ).toBeInTheDocument()
    expect(scoreText()).toBe(before)
  })

  it('swaps strike with the s shortcut', async () => {
    const user = userEvent.setup()
    renderPage('match-m1')
    await screen.findByRole('button', { name: 'Record ball' }, FIND_TIMEOUT)

    await user.keyboard('s')
    expect(
      await screen.findByText('Strike swapped', {}, FIND_TIMEOUT),
    ).toBeInTheDocument()
  })

  it('shows the next-batter picker when the wicket box is checked', async () => {
    const user = userEvent.setup()
    renderPage('match-m1')
    await screen.findByRole('button', { name: 'Record ball' }, FIND_TIMEOUT)

    expect(
      screen.queryByRole('combobox', { name: /Next batter/ }),
    ).not.toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: /Wicket/ }))

    const picker = await screen.findByRole(
      'combobox',
      { name: /Next batter/ },
      FIND_TIMEOUT,
    )
    await user.click(picker)
    expect(
      await screen.findByRole(
        'option',
        { name: 'Auto (batting order)' },
        FIND_TIMEOUT,
      ),
    ).toBeInTheDocument()
  })

  it('opens the end-of-over dialog and confirms the next bowler', async () => {
    const user = userEvent.setup()
    renderPage('match-m1')
    await screen.findByRole('button', { name: 'Record ball' }, FIND_TIMEOUT)

    let dialog: HTMLElement | undefined
    for (let i = 0; i < 7 && !dialog; i += 1) {
      const runsGroup = screen.getByRole('group', { name: 'Runs off bat' })
      await user.click(within(runsGroup).getByRole('button', { name: '0' }))
      await user.click(screen.getByRole('button', { name: 'Record ball' }))
      dialog = await screen
        .findByRole('dialog', { name: /End of over/ }, { timeout: 2000 })
        .catch(() => undefined)
    }
    expect(dialog).toBeTruthy()
    if (!dialog) return

    const group = within(dialog).getByRole('radiogroup', {
      name: 'Next bowler',
    })
    expect(within(group).getAllByRole('radio').length).toBeGreaterThan(0)

    await user.click(
      within(dialog).getByRole('button', { name: /Start over \d+/ }),
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
