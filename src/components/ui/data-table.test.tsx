import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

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
      urlState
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

  it('marks unsorted sortable columns with aria-sort none', () => {
    renderTable()
    const table = getTable()

    expect(
      within(table).getByRole('columnheader', { name: /Name/ }),
    ).toHaveAttribute('aria-sort', 'none')
    expect(
      within(table).getByRole('columnheader', { name: /Score/ }),
    ).toHaveAttribute('aria-sort', 'none')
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

function LocationProbe() {
  const location = useLocation()
  return <p data-testid="location">{location.search}</p>
}

function renderUrlTable(initialEntries: string[]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <DataTable
        label="People"
        rows={people}
        columns={columns}
        getRowId={(row) => row.id}
        searchAccessors={[(row) => row.name]}
        searchPlaceholder="Search people"
        urlState
      />
      <LocationProbe />
    </MemoryRouter>,
  )
}

describe('DataTable urlState', () => {
  it('reads the search query from the URL', () => {
    renderUrlTable(['/?q=chloe&sort=name&dir=asc'])
    expect(bodyRows(getTable())).toEqual([['Chloe', '10']])
  })

  it('writes the search query to the URL and resets the page', async () => {
    const user = userEvent.setup()
    renderUrlTable(['/?page=3'])

    await user.type(
      screen.getByRole('searchbox', { name: 'Search people' }),
      'div',
    )
    expect(screen.getByTestId('location').textContent).toBe('?q=div')
    expect(bodyRows(getTable())).toEqual([['Divya', '40']])
  })

  it('cycles sort direction through the URL', async () => {
    const user = userEvent.setup()
    renderUrlTable(['/'])

    await user.click(within(getTable()).getByRole('button', { name: 'Name' }))
    expect(screen.getByTestId('location').textContent).toContain('sort=name')
    expect(screen.getByTestId('location').textContent).toContain('dir=asc')
    expect(bodyRows(getTable())[0][0]).toBe('Aarav')

    await user.click(within(getTable()).getByRole('button', { name: 'Name' }))
    expect(screen.getByTestId('location').textContent).toContain('dir=desc')
    expect(bodyRows(getTable())[0][0]).toBe('Eshan')

    await user.click(within(getTable()).getByRole('button', { name: 'Name' }))
    expect(screen.getByTestId('location').textContent).not.toContain('sort=')
  })

  it('toggles column visibility through the hide param', async () => {
    const user = userEvent.setup()
    renderUrlTable(['/'])

    await user.click(screen.getByRole('button', { name: /Columns/ }))
    await user.click(screen.getByRole('checkbox', { name: 'Score' }))

    expect(screen.getByTestId('location').textContent).toContain('hide=score')
    expect(
      within(getTable())
        .getAllByRole('columnheader')
        .map((el) => el.textContent),
    ).toEqual(['Name'])
  })
})

interface SelectionHarnessProps {
  initialSelectedIds?: string[]
  onChange?: (ids: string[]) => void
}

function SelectionHarness({
  initialSelectedIds = [],
  onChange,
}: SelectionHarnessProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(initialSelectedIds)
  return (
    <DataTable
      label="People"
      rows={people}
      columns={columns}
      getRowId={(row) => row.id}
      searchAccessors={[(row) => row.name]}
      searchPlaceholder="Search people"
      pageSizeOptions={[2, 10]}
      defaultPageSize={2}
      selection={{
        selectedIds,
        onChange: (ids) => {
          setSelectedIds(ids)
          onChange?.(ids)
        },
        rowLabel: (row) => `Select ${row.name}`,
      }}
    />
  )
}

describe('DataTable selection', () => {
  it('renders a checkbox per visible row plus a select-all control', () => {
    render(<SelectionHarness />)
    const checkboxes = screen.getAllByRole('checkbox')
    expect(checkboxes).toHaveLength(3)
    expect(
      within(getTable()).getByRole('checkbox', { name: 'Select Beena' }),
    ).toHaveAttribute('aria-checked', 'false')
    expect(
      screen.getByRole('checkbox', { name: 'Select all rows' }),
    ).toHaveAttribute('aria-checked', 'false')
  })

  it('reports the row id when a row checkbox is toggled', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<SelectionHarness onChange={onChange} />)

    await user.click(screen.getByRole('checkbox', { name: 'Select Beena' }))
    expect(onChange).toHaveBeenLastCalledWith(['1'])

    await user.click(screen.getByRole('checkbox', { name: 'Select Beena' }))
    expect(onChange).toHaveBeenLastCalledWith([])
  })

  it('selects every filtered row from select-all and clears on second click', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<SelectionHarness onChange={onChange} />)

    const selectAll = screen.getByRole('checkbox', { name: 'Select all rows' })
    await user.click(selectAll)
    expect(onChange).toHaveBeenLastCalledWith(['1', '2', '3', '4', '5'])

    await user.click(selectAll)
    expect(onChange).toHaveBeenLastCalledWith([])
  })

  it('scopes select-all to the current search results', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<SelectionHarness onChange={onChange} />)

    await user.type(
      screen.getByRole('searchbox', { name: 'Search people' }),
      'chloe',
    )
    await user.click(screen.getByRole('checkbox', { name: 'Select all rows' }))
    expect(onChange).toHaveBeenLastCalledWith(['3'])
  })

  it('shows the indeterminate state when only some rows are selected', () => {
    render(<SelectionHarness initialSelectedIds={['1']} />)
    expect(
      screen.getByRole('checkbox', { name: 'Select all rows' }),
    ).toHaveAttribute('aria-checked', 'mixed')
    expect(
      within(getTable()).getByRole('checkbox', { name: 'Select Beena' }),
    ).toHaveAttribute('aria-checked', 'true')
  })

  it('keeps selections that live on other pages', async () => {
    const user = userEvent.setup()
    render(<SelectionHarness initialSelectedIds={['3']} />)

    await user.click(screen.getByRole('button', { name: 'Next page' }))
    expect(
      within(getTable()).getByRole('checkbox', { name: 'Select Chloe' }),
    ).toHaveAttribute('aria-checked', 'true')
  })
})
