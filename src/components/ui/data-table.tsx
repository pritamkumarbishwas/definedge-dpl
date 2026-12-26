import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
} from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Menu, type MenuItem } from '@/components/ui/menu'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Select } from '@/components/ui/select'
import { cn } from '@/lib/utils'

export interface DataTableColumn<T> {
  key: string
  header: string
  /** Enable sorting; requires sortValue. */
  sortable?: boolean
  sortValue?: (row: T) => string | number
  align?: 'left' | 'right' | 'center'
  /** Extra classes for both head and body cells of this column. */
  className?: string
  cell: (row: T) => ReactNode
}

export interface DataTableRowActions {
  /** Human-readable subject for the menu trigger, e.g. "Row actions for Titans CC". */
  label: string
  items: MenuItem[]
}

/**
 * Row selection state, owned by the caller so bulk actions can survive
 * pagination, search and refetches.
 */
export interface DataTableSelection<T> {
  selectedIds: string[]
  onChange: (ids: string[]) => void
  /** Accessible name for each row checkbox, e.g. "Select Titans CC vs Falcons CC". */
  rowLabel: (row: T) => string
}

export interface DataTableProps<T> {
  columns: Array<DataTableColumn<T>>
  rows: T[]
  getRowId: (row: T) => string
  /** Optional trailing actions column rendered as a menu. */
  actions?: (row: T) => DataTableRowActions
  /** Enables the leading checkbox column when provided. */
  selection?: DataTableSelection<T>
  /** Accessors used by the built-in search box; omit to hide it. */
  searchAccessors?: Array<(row: T) => string>
  searchPlaceholder?: string
  /** Extra toolbar content (filters, export, create buttons). */
  toolbar?: ReactNode
  /** Shown when there are no rows at all (vs. no search matches). */
  emptyState?: ReactNode
  /** Shown when rows exist but the search/filter matches nothing. */
  noMatchesState?: ReactNode
  initialSort?: SortState
  pageSizeOptions?: number[]
  defaultPageSize?: number
  /** Accessible name for the table. */
  label: string
}

type SortState = { key: string; direction: 'asc' | 'desc' } | null

const DEFAULT_PAGE_SIZE_OPTIONS = [10, 25, 50]

/**
 * A sortable, paginated, searchable table built on the app's table
 * primitives. Sorting is client-side via column `sortValue` accessors and
 * announced through aria-sort plus a live region.
 */
export function DataTable<T>({
  columns,
  rows,
  getRowId,
  actions,
  selection,
  searchAccessors,
  searchPlaceholder = 'Search…',
  toolbar,
  emptyState,
  noMatchesState,
  initialSort = null,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  defaultPageSize = 10,
  label,
}: DataTableProps<T>) {
  const [sort, setSort] = useState<SortState>(initialSort)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(defaultPageSize)

  useEffect(() => {
    setPage(1)
  }, [search, pageSize, sort])

  const sorted = useMemo(() => {
    if (!sort) return rows
    const column = columns.find((entry) => entry.key === sort.key)
    if (!column?.sortValue) return rows
    const sortValue = column.sortValue
    const direction = sort.direction === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => {
      const va = sortValue(a)
      const vb = sortValue(b)
      let cmp: number
      if (typeof va === 'number' && typeof vb === 'number') {
        cmp = va - vb
      } else {
        cmp = String(va).localeCompare(String(vb), undefined, {
          numeric: true,
          sensitivity: 'base',
        })
      }
      return cmp * direction
    })
  }, [rows, columns, sort])

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (query === '' || !searchAccessors) return sorted
    return sorted.filter((row) =>
      searchAccessors.some((accessor) =>
        String(accessor(row)).toLowerCase().includes(query),
      ),
    )
  }, [sorted, search, searchAccessors])

  const selectedSet = useMemo(
    () => new Set(selection?.selectedIds ?? []),
    [selection?.selectedIds],
  )
  const filteredIds = useMemo(
    () => filtered.map(getRowId),
    [filtered, getRowId],
  )
  const allFilteredSelected =
    filteredIds.length > 0 && filteredIds.every((id) => selectedSet.has(id))
  const someFilteredSelected = filteredIds.some((id) => selectedSet.has(id))

  const toggleSelectAll = () => {
    if (!selection) return
    if (allFilteredSelected) {
      const removing = new Set(filteredIds)
      selection.onChange(
        selection.selectedIds.filter((id) => !removing.has(id)),
      )
    } else {
      const merged = new Set(selection.selectedIds)
      for (const id of filteredIds) merged.add(id)
      selection.onChange([...merged])
    }
  }

  const toggleRow = (rowId: string, checked: boolean) => {
    if (!selection) return
    if (checked) {
      if (!selectedSet.has(rowId))
        selection.onChange([...selection.selectedIds, rowId])
    } else {
      selection.onChange(selection.selectedIds.filter((id) => id !== rowId))
    }
  }

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const pageRows = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  )

  const toggleSort = (column: DataTableColumn<T>) => {
    if (!column.sortable || !column.sortValue) return
    setSort((prev) => {
      if (!prev || prev.key !== column.key) {
        return { key: column.key, direction: 'asc' }
      }
      return prev.direction === 'asc'
        ? { key: column.key, direction: 'desc' }
        : null
    })
  }

  const rangeStart =
    filtered.length === 0 ? 0 : (currentPage - 1) * pageSize + 1
  const rangeEnd = Math.min(currentPage * pageSize, filtered.length)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        {searchAccessors ? (
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="pl-9"
            />
          </div>
        ) : null}
        {toolbar ? (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {toolbar}
          </div>
        ) : null}
      </div>

      <Table aria-label={label}>
        <caption className="sr-only">
          {label}. Showing {rangeStart} to {rangeEnd} of {filtered.length}{' '}
          {filtered.length === 1 ? 'row' : 'rows'}.
        </caption>
        <TableHeader>
          <TableRow>
            {selection ? (
              <TableHead className="w-10">
                <Checkbox
                  checked={
                    allFilteredSelected
                      ? true
                      : someFilteredSelected
                        ? 'indeterminate'
                        : false
                  }
                  onCheckedChange={toggleSelectAll}
                  ariaLabel="Select all rows"
                />
              </TableHead>
            ) : null}
            {columns.map((column) => {
              const isSorted = sort?.key === column.key
              const isSortable = Boolean(column.sortable && column.sortValue)
              const ariaSort = isSorted
                ? sort!.direction === 'asc'
                  ? 'ascending'
                  : 'descending'
                : isSortable
                  ? 'none'
                  : undefined
              return (
                <TableHead
                  key={column.key}
                  aria-sort={ariaSort}
                  className={cn(
                    column.align === 'right' && 'text-right',
                    column.align === 'center' && 'text-center',
                    column.className,
                  )}
                >
                  {column.sortable && column.sortValue ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(column)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-control text-caption font-semibold transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                        column.align === 'right' && 'flex-row-reverse',
                      )}
                    >
                      {column.header}
                      {isSorted && sort!.direction === 'asc' ? (
                        <ArrowUp className="size-3.5" aria-hidden="true" />
                      ) : isSorted ? (
                        <ArrowDown className="size-3.5" aria-hidden="true" />
                      ) : (
                        <ArrowUpDown
                          className="size-3.5 opacity-50"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  ) : (
                    column.header
                  )}
                </TableHead>
              )
            })}
            {actions ? (
              <TableHead className="w-12">
                <span className="sr-only">Row actions</span>
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {pageRows.map((row) => {
            const rowId = getRowId(row)
            const rowActions = actions?.(row)
            return (
              <TableRow key={rowId}>
                {selection ? (
                  <TableCell className="w-10 align-middle">
                    <Checkbox
                      checked={selectedSet.has(rowId)}
                      onCheckedChange={(checked) =>
                        toggleRow(rowId, checked === true)
                      }
                      ariaLabel={selection.rowLabel(row)}
                    />
                  </TableCell>
                ) : null}
                {columns.map((column) => (
                  <TableCell
                    key={column.key}
                    className={cn(
                      column.align === 'right' && 'text-right',
                      column.align === 'center' && 'text-center',
                      column.className,
                    )}
                  >
                    {column.cell(row)}
                  </TableCell>
                ))}
                {actions && rowActions ? (
                  <TableCell className="w-12 px-2 text-right">
                    <Menu label={rowActions.label} items={rowActions.items} />
                  </TableCell>
                ) : null}
              </TableRow>
            )
          })}
        </TableBody>
      </Table>

      {filtered.length === 0
        ? (emptyState ?? noMatchesState ?? null)
        : rows.length > 0 && filtered.length !== rows.length
          ? noMatchesState
          : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-caption text-muted" aria-live="polite">
          Showing {rangeStart}–{rangeEnd} of {filtered.length}
        </p>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-caption text-muted">
            Rows per page
            <Select
              className="w-20"
              value={String(pageSize)}
              onValueChange={(value) => setPageSize(Number(value))}
              options={pageSizeOptions.map((option) => ({
                value: String(option),
                label: String(option),
              }))}
            />
          </label>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              className="size-9"
              disabled={currentPage <= 1}
              onClick={() => setPage(currentPage - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </Button>
            <span className="px-2 text-caption text-muted">
              Page {currentPage} of {pageCount}
            </span>
            <Button
              variant="outline"
              size="icon"
              className="size-9"
              disabled={currentPage >= pageCount}
              onClick={() => setPage(currentPage + 1)}
              aria-label="Next page"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
