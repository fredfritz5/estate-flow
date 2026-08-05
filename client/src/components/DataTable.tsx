import { useMemo, useState } from 'react'
import { ArrowUpDown, CheckCircle2, ChevronLeft, ChevronRight, CreditCard, Eye, Pencil, Printer, Search, Trash2 } from 'lucide-react'
import { SearchableSelect } from './SearchableSelect'
import { useStaggerReveal } from '../utils/motion'
import type { DataTableRow } from '../types'

type SortKey = 'primary' | 'secondary' | 'status' | 'meta' | 'date'

const columns = [
  { key: 'primary', label: 'Record' },
  { key: 'secondary', label: 'Detail' },
  { key: 'status', label: 'Status' },
  { key: 'meta', label: 'Summary' },
] as const

function displayDate(value?: string) {
  if (!value) return '-'
  const [year, month, day] = value.slice(0, 10).split('-')
  return year && month && day ? `${day}/${month}/${year}` : value
}

export function DataTable({
  rows,
  onDelete,
  onEdit,
  onPay,
  onPrint,
  onResolve,
  onView,
}: {
  rows: DataTableRow[]
  onDelete?: (row: DataTableRow) => void
  onEdit: (row: DataTableRow) => void
  onPay?: (row: DataTableRow) => void
  onPrint?: (row: DataTableRow) => void
  onResolve?: (row: DataTableRow) => void
  onView: (row: DataTableRow) => void
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('All statuses')
  const [sortKey, setSortKey] = useState<SortKey | null>(null)
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const showDate = rows.some((row) => Boolean(row.date))
  const visibleColumns = showDate
    ? [...columns, { key: 'date' as const, label: 'Payment date' }]
    : columns
  const statuses = ['All statuses', ...new Set(rows.map((row) => row.status))]

  const filteredRows = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    const matches = rows
      .filter((row) => status === 'All statuses' || row.status === status)
      .filter(
        (row) =>
          !normalizedQuery ||
          [row.primary, row.secondary, row.status, row.meta, row.date || '']
            .some((cell) => cell.toLowerCase().includes(normalizedQuery)),
      )
    if (!sortKey) return matches
    return matches.sort((a, b) => {
      const result = String(a[sortKey] || '').localeCompare(String(b[sortKey] || ''), undefined, { numeric: true })
      return sortDirection === 'asc' ? result : -result
    })
  }, [query, rows, sortDirection, sortKey, status])

  const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visibleRows = filteredRows.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const rowsSignature = visibleRows.map((row) => `${row.primary}|${row.status}`).join(',')
  const tbodyRef = useStaggerReveal<HTMLTableSectionElement>('tr', {
    stagger: 0.025,
    y: 10,
    duration: 0.35,
    dependencies: [rowsSignature],
  })

  function sortBy(key: SortKey) {
    if (sortKey === key) setSortDirection((direction) => (direction === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(key)
      setSortDirection('asc')
    }
    setPage(1)
  }

  return (
    <div className={`data-table ${showDate ? 'has-date-column' : ''}`}>
      <div className="data-table-toolbar">
        <label className="table-search">
          <Search size={17} />
          <input
            onChange={(event) => {
              setQuery(event.target.value)
              setPage(1)
            }}
            placeholder="Search records"
            value={query}
          />
        </label>
        <div className="table-filter">
          <SearchableSelect
            label="Status filter"
            name="statusFilter"
            onChange={(nextStatus) => {
              setStatus(nextStatus)
              setPage(1)
            }}
            options={statuses}
            value={status}
          />
        </div>
      </div>

      <div className="data-table-scroll">
        <table>
          <thead>
            <tr>
              {visibleColumns.map((column) => (
                <th className={`${column.key}-column`} key={column.label} scope="col">
                  <button onClick={() => sortBy(column.key)} type="button">
                    {column.label}
                    <ArrowUpDown size={14} />
                  </button>
                </th>
              ))}
              <th className="actions-column" scope="col"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody ref={tbodyRef}>
            {visibleRows.map((row) => (
              <tr key={row.id || `${row.primary}-${row.status}`}>
                <td><strong>{row.primary}</strong></td>
                <td>{row.secondary}</td>
                <td><span className={`status-pill status-${row.status.toLowerCase().replace(/\s+/g, '-')}`}>{row.status}</span></td>
                <td>{row.meta}</td>
                {showDate ? <td className="date-column">{displayDate(row.date)}</td> : null}
                <td className="actions-column">
                  <div className="row-actions">
                    <button
                      aria-label={`View ${row.primary}`}
                      className="table-action"
                      onClick={() => onView(row)}
                      title="View"
                      type="button"
                    >
                      <Eye size={16} />
                    </button>
                    <button
                      aria-label={`Edit ${row.primary}`}
                      className="table-action"
                      onClick={() => onEdit(row)}
                      title="Edit"
                      type="button"
                    >
                      <Pencil size={16} />
                    </button>
                    {onPay && Math.max(
                      Number(row.formValues?.amountDue || 0) - Number(row.formValues?.amountPaid || 0),
                      0,
                    ) > 0 ? (
                      <button
                        aria-label={`Pay ${row.primary}`}
                        className="table-action pay-action"
                        onClick={() => onPay(row)}
                        title="Pay invoice"
                        type="button"
                      >
                        <CreditCard size={16} />
                      </button>
                    ) : null}
                    {onResolve && row.status !== 'Closed' && row.status !== 'Rejected' ? (
                      <button
                        aria-label={`Mark ${row.primary} resolved`}
                        className="table-action resolve-action"
                        onClick={() => onResolve(row)}
                        title="Mark resolved"
                        type="button"
                      >
                        <CheckCircle2 size={16} />
                      </button>
                    ) : null}
                    {onPrint ? (
                      <button
                        aria-label={`Print ${row.primary}`}
                        className="table-action"
                        onClick={() => onPrint(row)}
                        title="Print"
                        type="button"
                      >
                        <Printer size={16} />
                      </button>
                    ) : null}
                    {onDelete ? (
                      <button
                        aria-label={`Delete ${row.primary}`}
                        className="table-action danger-action"
                        onClick={() => onDelete(row)}
                        title="Delete"
                        type="button"
                      >
                        <Trash2 size={16} />
                      </button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!visibleRows.length ? <div className="empty-table">No records match your filters.</div> : null}
      </div>

      <div className="data-table-footer">
        <span>{filteredRows.length} {filteredRows.length === 1 ? 'record' : 'records'}</span>
        <div className="table-pagination">
          <label className="page-size-filter">
            <span>Rows per page</span>
            <select
              aria-label="Rows per page"
              onChange={(event) => {
                setPageSize(Number(event.target.value))
                setPage(1)
              }}
              value={pageSize}
            >
              {[10, 25, 50, 100].map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </label>
          <button aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} title="Previous page" type="button">
            <ChevronLeft size={17} />
          </button>
          <span>Page {currentPage} of {pageCount}</span>
          <button aria-label="Next page" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)} title="Next page" type="button">
            <ChevronRight size={17} />
          </button>
        </div>
      </div>
    </div>
  )
}
