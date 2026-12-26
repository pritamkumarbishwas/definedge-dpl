import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Search,
} from 'lucide-react'
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useInRouterContext, useSearchParams } from 'react-router'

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
  /**
   * Syncs search (`q`), sort (`sort` + `dir`), page (`page`), page size
   * (`size`) and hidden columns (`hide`, comma-separated keys) into the URL
   * search params. Falls back to local state when rendered outside a router.
   */
  urlState?: boolean
  /** Accessible name for the table. */
  label: string
}

type SortState = { key: string; direction: 'asc' | 'desc' } | null

const DEFAULT_PAGE_SIZE_OPTIONS = [10, 25, 50]

interface TableState<T> {
  search: string
  setSearch: (value: string) => void
  sort: SortState
  toggleSort: (column: DataTableColumn<T>) => void
  page: number
  setPage: (page: number) => void
  pageSize: number
  setPageSize: (pageSize: number) => void
  hiddenColumns: ReadonlySet<string>
  toggleColumn: (key: string) => void
}

/**
 * A sortable, paginated, searchable table built on the app's table
 * primitives. Sorting is client-side via column `sortValue` accessors and
 * announced through aria-sort plus a live region.
 */
export function DataTable<T>(props: DataTableProps<T>) {
  const inRouter = useInRouterContext()
  if (props.urlState && inRouter) return <UrlStateTable<T> {...props} />
  return <LocalStateTable<T> {...props} />
}

function LocalStateTable<T>(props: DataTableProps<T>) {
  const state = useLocalTableState<T>(props)
  return <TableCore<T> {...props} state={state} />
}

function UrlStateTable<T>(props: DataTableProps<T>) {
  const state = useUrlTableState<T>(props)
  return <TableCore<T> {...props} state={state} />
}

type StateProps<T> = Pick<
  DataTableProps<T>,
  'initialSort' | 'defaultPageSize' | 'pageSizeOptions'
>

function useLocalTableState<T>({
  initialSort = null,
  defaultPageSize = 10,
}: Pick<StateProps<T>, 'initialSort' | 'defaultPageSize'>): TableState<T> {
  const [sort, setSort] = useState<SortState>(initialSort)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(defaultPageSize)
  const [hiddenColumns, setHiddenColumns] = useState<ReadonlySet<string>>(
    () => new Set(),
  )

  useEffect(() => {
    setPage(1)
  }, [search, pageSize, sort])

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

  const toggleColumn = (key: string) => {
    setHiddenColumns((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  return {
    search,
    setSearch,
    sort,
    toggleSort,
    page,
    setPage,
    pageSize,
    setPageSize,
    hiddenColumns,
    toggleColumn,
  }
}

function readHiddenColumns(params: URLSearchParams): Set<string> {
  const raw = params.get('hide') ?? ''
  return new Set(
    raw
      .split(',')
      .map((key) => key.trim())
      .filter(Boolean),
  )
}

function useUrlTableState<T>({
  initialSort = null,
  defaultPageSize = 10,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
}: StateProps<T>): TableState<T> {
  const [searchParams, setSearchParams] = useSearchParams()

  const search = searchParams.get('q') ?? ''
  const sortKey = searchParams.get('sort')
  const sort: SortState = sortKey
    ? {
        key: sortKey,
        direction: searchParams.get('dir') === 'desc' ? 'desc' : 'asc',
      }
    : initialSort
  const page = Math.max(1, Number(searchParams.get('page')) || 1)
  const sizeParam = Number(searchParams.get('size'))
  const pageSize = pageSizeOptions.includes(sizeParam)
    ? sizeParam
    : defaultPageSize
  const hiddenColumns = useMemo(
    () => readHiddenColumns(searchParams),
    [searchParams],
  )

  const updateParams = (mutate: (params: URLSearchParams) => void) => {
    const params = new URLSearchParams(searchParams)
    mutate(params)
    setSearchParams(params, { replace: true })
  }

  const setSearch = (value: string) => {
    updateParams((params) => {
      if (value === '') params.delete('q')
      else params.set('q', value)
      params.delete('page')
    })
  }

  const toggleSort = (column: DataTableColumn<T>) => {
    if (!column.sortable || !column.sortValue) return
    updateParams((params) => {
      const currentKey = params.get('sort')
      const currentDir = params.get('dir')
      const next: SortState =
        currentKey !== column.key
          ? { key: column.key, direction: 'asc' }
          : currentDir === 'desc'
            ? null
            : { key: column.key, direction: 'desc' }
      if (!next) {
        params.delete('sort')
        params.delete('dir')
      } else {
        params.set('sort', next.key)
        params.set('dir', next.direction)
      }
      params.delete('page')
    })
  }

  const setPage = (value: number) => {
    updateParams((params) => {
      if (value <= 1) params.delete('page')
      else params.set('page', String(value))
    })
  }

  const setPageSize = (value: number) => {
    updateParams((params) => {
      if (value === defaultPageSize) params.delete('size')
      else params.set('size', String(value))
      params.delete('page')
    })
  }

  const toggleColumn = (key: string) => {
    updateParams((params) => {
      const hidden = readHiddenColumns(params)
      if (hidden.has(key)) hidden.delete(key)
      else hidden.add(key)
      if (hidden.size === 0) params.delete('hide')
      else params.set('hide', [...hidden].join(','))
    })
  }

  return {
    search,
    setSearch,
    sort,
    toggleSort,
    page,
    setPage,
    pageSize,
    setPageSize,
    hiddenColumns,
    toggleColumn,
  }
}

interface ColumnsControlProps {
  columns: Array<{ key: string; header: string }>
  hiddenColumns: ReadonlySet<string>
  onToggle: (key: string) => void
}

function ColumnsControl({
  columns,
  hiddenColumns,
  onToggle,
}: ColumnsControlProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const hiddenCount = columns.filter((column) =>
    hiddenColumns.has(column.key),
  ).length

  return (
    <div ref={containerRef} className="relative">
      <Button
        ref={triggerRef}
        variant="outline"
        size="sm"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Columns3 className="size-4" aria-hidden="true" />
        Columns
        {hiddenCount > 0 ? (
          <span
            className="rounded-full bg-divider px-1.5 text-caption font-semibold text-muted"
            aria-label={`${hiddenCount} columns hidden`}
          >
            {hiddenCount}
          </span>
        ) : null}
      </Button>
      {open ? (
        <div
          id={menuId}
          role="group"
          aria-label="Visible columns"
          className="absolute right-0 top-full z-50 mt-1 w-56 rounded-card border border-border bg-surface p-3 shadow-lg"
        >
          <div className="flex flex-col gap-2">
            {columns.map((column) => (
              <Checkbox
                key={column.key}
                label={column.header}
                checked={!hiddenColumns.has(column.key)}
                onCheckedChange={() => onToggle(column.key)}
              />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function TableCore<T>(props: DataTableProps<T> & { state: TableState<T> }) {
  const {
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
    pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
    label,
    state,
  } = props
  const {
    search,
    setSearch,
    sort,
    toggleSort,
    page,
    setPage,
    pageSize,
    setPageSize,
    hiddenColumns,
    toggleColumn,
  } = state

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

  const visibleColumns = useMemo(
    () => columns.filter((column) => !hiddenColumns.has(column.key)),
    [columns, hiddenColumns],
  )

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
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {toolbar}
          <ColumnsControl
            columns={columns}
            hiddenColumns={hiddenColumns}
            onToggle={toggleColumn}
          />
        </div>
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
            {visibleColumns.map((column) => {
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
                {visibleColumns.map((column) => (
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
