import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Eye, Printer, X } from 'lucide-react'
import { toast } from 'sonner'
import type { DataTableRow } from '../types'

const printableModules = new Set([
  'Rent collection',
  'Payment management',
  'Lease management',
  'Tenant management',
  'Owner management',
  'Maintenance',
  'Documents',
  'Sales management',
])

function printableLabel(moduleName: string) {
  if (moduleName === 'Rent collection') return 'Invoice'
  if (moduleName === 'Payment management') return 'Payment receipt'
  if (moduleName === 'Lease management') return 'Lease summary'
  if (moduleName === 'Tenant management') return 'Tenant statement'
  if (moduleName === 'Owner management') return 'Owner statement'
  if (moduleName === 'Maintenance') return 'Work order'
  return `${moduleName} record`
}

function formatFieldName(name: string) {
  return name
    .replace(/Id$/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (letter) => letter.toUpperCase())
}

function money(value: number) {
  return `KES ${new Intl.NumberFormat('en-KE').format(value || 0)}`
}

export function RecordDetailModal({
  isOpen,
  moduleName,
  onClose,
  row,
}: {
  isOpen: boolean
  moduleName: string
  onClose: () => void
  row: DataTableRow | null
}) {
  const titleId = useId()
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!isOpen) return

    const previousOverflow = document.body.style.overflow
    const previouslyFocusedElement = document.activeElement as HTMLElement | null
    document.body.style.overflow = 'hidden'
    closeButtonRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
      previouslyFocusedElement?.focus()
    }
  }, [isOpen, onClose])

  if (!isOpen || !row) return null
  const canPrint = printableModules.has(moduleName)
  const generatedAt = new Intl.DateTimeFormat('en-KE', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date())
  const extraFields = Object.entries(row.formValues || {}).filter(([, value]) => value)
  const statement = moduleName === 'Owner management' ? row.ownerStatement : undefined

  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) onClose()
      }}
    >
      <section aria-labelledby={titleId} aria-modal="true" className="record-detail-modal" role="dialog">
        <header className="record-detail-header">
          <div className="record-detail-icon"><Eye size={21} /></div>
          <div>
            <span>{moduleName}</span>
            <h2 id={titleId}>{row.primary}</h2>
          </div>
          <button
            aria-label="Close record details"
            className="icon-button"
            onClick={onClose}
            ref={closeButtonRef}
            title="Close"
            type="button"
          >
            <X size={19} />
          </button>
        </header>

        <div className="record-detail-body">
          <div className="print-document-heading">
            <div>
              <span>RazzoProperty</span>
              <h1>{printableLabel(moduleName)}</h1>
            </div>
            <div>
              <span>Generated</span>
              <strong>{generatedAt}</strong>
            </div>
          </div>

          <dl className="record-detail-grid">
            <div><dt>Record</dt><dd>{row.primary}</dd></div>
            <div><dt>Status</dt><dd><span className="status-pill">{row.status}</span></dd></div>
            <div><dt>Detail</dt><dd>{row.secondary}</dd></div>
            <div><dt>Summary</dt><dd>{row.meta}</dd></div>
          </dl>

          {statement ? (
            <section className="owner-statement">
              <div className="owner-statement-heading">
                <div>
                  <span>Owner portfolio</span>
                  <h3>Financial summary</h3>
                </div>
                <strong>{statement.propertyCount} properties</strong>
              </div>

              <div className="owner-summary-grid">
                <div><span>Units</span><strong>{statement.unitCount}</strong></div>
                <div><span>Occupied</span><strong>{statement.occupiedUnits}</strong></div>
                <div><span>Vacant</span><strong>{statement.vacantUnits}</strong></div>
                <div><span>Open maintenance</span><strong>{statement.openMaintenance}</strong></div>
                <div><span>Expected monthly rent</span><strong>{money(statement.expectedMonthlyRent)}</strong></div>
                <div><span>Billed</span><strong>{money(statement.billedAmount)}</strong></div>
                <div><span>Collected</span><strong>{money(statement.collectedAmount)}</strong></div>
                <div><span>Outstanding</span><strong>{money(statement.outstandingAmount)}</strong></div>
              </div>

              {statement.portfolio.length ? (
                <div className="owner-property-list">
                  {statement.portfolio.map((property) => (
                    <article key={property.id}>
                      <div>
                        <span>{property.id}</span>
                        <h4>{property.title}</h4>
                        <p>{property.location || 'No location'} · {property.status || 'No status'}</p>
                      </div>
                      <dl>
                        <div><dt>Units</dt><dd>{property.unitCount}</dd></div>
                        <div><dt>Occupied</dt><dd>{property.occupiedUnits}</dd></div>
                        <div><dt>Expected</dt><dd>{money(property.expectedMonthlyRent)}</dd></div>
                        <div><dt>Outstanding</dt><dd>{money(property.outstandingAmount)}</dd></div>
                      </dl>
                    </article>
                  ))}
                </div>
              ) : null}
            </section>
          ) : null}

          {extraFields.length ? (
            <dl className="record-detail-grid print-field-grid">
              {extraFields.map(([key, value]) => (
                <div key={key}>
                  <dt>{formatFieldName(key)}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>

        <footer className="record-detail-actions">
          {canPrint ? (
            <button
              className="secondary-action print-action"
              onClick={() => {
                toast.info('Opening print dialog.')
                window.print()
              }}
              type="button"
            >
              <Printer size={17} />
              Print
            </button>
          ) : null}
          <button className="primary-button" onClick={onClose} type="button">Done</button>
        </footer>
      </section>
    </div>,
    document.body,
  )
}
