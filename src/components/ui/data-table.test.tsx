import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { DataTable, type DataTableColumn } from './data-table'

interface Person {
  id: string
  name: string
  score: number
}

const people: Person[] = [
  { id: '1', name: 'Beena', score: 30 },
  { id: '2', name: 'Aarav', score: 50 },
  { id: '3', name: 'Chloe', score: 10 },
  { id: '4', name: 'Divya', score: 40 },
  { id: '5', name: 'Eshan', score: 20 },
]

const columns: Array<DataTableColumn<Person>> = [
  {
    key: 'name',
    header: 'Name',
    sortable: true,
    sortValue: (row) => row.name,
    cell: (row) => row.name,
  },
  {
    key: 'score',
    header: 'Score',
    sortable: true,
    sortValue: (row) => row.score,
    cell: (row) => row.score,
  },
]

function renderTable() {
  return render(
    <DataTable
      label="People"
      rows={people}
      columns={columns}
      getRowId={(row) => row.id}
      searchAccessors={[(row) => row.name]}
      searchPlaceholder="Search people"
      pageSizeOptions={[2, 10]}
      defaultPageSize={2}
      noMatchesState={<p>No matching people</p>}
    />,
  )
}

function getTable(): HTMLElement {
  return screen.getByRole('table', { name: 'People' })
}

function bodyRows(table: HTMLElement): string[][] {
  const rows = within(table).getAllByRole('row').slice(1)
  return rows.map((row) =>
    within(row)
      .getAllByRole('cell')
      .map((cell) => cell.textContent ?? ''),
  )
}

describe('DataTable', () => {
  it('renders the first page of rows with headers and a live range', () => {
    renderTable()
    const table = getTable()

    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((el) => el.textContent),
    ).toEqual(['Name', 'Score'])
    expect(bodyRows(table)).toEqual([
      ['Beena', '30'],
      ['Aarav', '50'],
    ])
    expect(screen.getByText('Showing 1–2 of 5')).toBeInTheDocument()
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()
  })

  it('filters rows through the search box', async () => {
    const user = userEvent.setup()
    renderTable()

    await user.type(
      screen.getByRole('searchbox', { name: 'Search people' }),
      'chloe',
    )
    const table = getTable()

    expect(bodyRows(table)).toEqual([['Chloe', '10']])
    expect(screen.getByText('Showing 1–1 of 1')).toBeInTheDocument()
  })

  it('shows the no-matches state when nothing matches', async () => {
    const user = userEvent.setup()
    renderTable()

    await user.type(
      screen.getByRole('searchbox', { name: 'Search people' }),
      'zzz',
    )
    expect(screen.getByText('No matching people')).toBeInTheDocument()
    expect(bodyRows(getTable())).toEqual([])
  })

  it('sorts ascending then descending and announces via aria-sort', async () => {
    const user = userEvent.setup()
    renderTable()
    const table = getTable()
    const nameHeader = within(table).getByRole('button', { name: 'Name' })

    await user.click(nameHeader)
    expect(
      within(table).getByRole('columnheader', { name: /Name/ }),
    ).toHaveAttribute('aria-sort', 'ascending')
    expect(bodyRows(table)[0][0]).toBe('Aarav')

    await user.click(nameHeader)
    expect(
      within(table).getByRole('columnheader', { name: /Name/ }),
    ).toHaveAttribute('aria-sort', 'descending')
    expect(bodyRows(table)[0][0]).toBe('Eshan')
  })

  it('paginates forward and back', async () => {
    const user = userEvent.setup()
    renderTable()

    const next = screen.getByRole('button', { name: 'Next page' })
    const prev = screen.getByRole('button', { name: 'Previous page' })
    expect(prev).toBeDisabled()

    await user.click(next)
    expect(bodyRows(getTable())).toEqual([
      ['Chloe', '10'],
      ['Divya', '40'],
    ])
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument()
    expect(prev).toBeEnabled()

    await user.click(next)
    expect(bodyRows(getTable())).toEqual([['Eshan', '20']])
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
  })
})
