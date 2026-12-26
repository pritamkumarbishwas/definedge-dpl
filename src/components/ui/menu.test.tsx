import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { Menu, type MenuItem } from './menu'

function defaultItems(): MenuItem[] {
  return [
    { id: 'edit', label: 'Edit', onSelect: vi.fn() },
    { id: 'archive', label: 'Archive', onSelect: vi.fn(), variant: 'danger' },
  ]
}

function renderMenu(items: MenuItem[] = defaultItems()) {
  return render(<Menu label="Row actions" items={items} />)
}

describe('Menu', () => {
  it('renders a collapsed menu button', () => {
    renderMenu()
    const trigger = screen.getByRole('button', { name: 'Row actions' })
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('opens on click and focuses the first item', async () => {
    const user = userEvent.setup()
    renderMenu()
    await user.click(screen.getByRole('button', { name: 'Row actions' }))

    expect(
      screen.getByRole('menu', { name: 'Row actions' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Edit' })).toHaveFocus()
  })

  it('invokes onSelect and closes when an item is chosen', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    renderMenu([{ id: 'edit', label: 'Edit', onSelect }])

    await user.click(screen.getByRole('button', { name: 'Row actions' }))
    await user.click(screen.getByRole('menuitem', { name: 'Edit' }))

    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('moves focus with arrow keys and restores it on Escape', async () => {
    const user = userEvent.setup()
    renderMenu()
    await user.click(screen.getByRole('button', { name: 'Row actions' }))

    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('menuitem', { name: 'Archive' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(screen.getByRole('button', { name: 'Row actions' })).toHaveFocus()
  })
})
