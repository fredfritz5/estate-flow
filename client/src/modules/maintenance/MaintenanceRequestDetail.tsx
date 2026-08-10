import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  BadgeCheck, Banknote, CheckCircle2, ClipboardCheck, FileText, ImageIcon, Pencil, ReceiptText, Wrench, X,
} from 'lucide-react'
import { toast } from 'sonner'
import { FormModal } from '../../components/FormModal'
import { ConfirmModal } from '../../components/ConfirmModal'
import { apiAssetUrl } from '../../api/http'
import { apiErrorMessage, formWithLookups, lookupsApi, resolveMaintenanceRequest, workflowsApi } from '../../api'
import type { WorkflowRecord } from '../../api'
import type { LookupCatalog } from '../../api/lookups'
import { documentsApi } from '../documents/documents.api'
import type { UploadedDocument } from '../../api/documents'
import { uploadDocuments } from '../../api/documents'
import { maintenanceWorkflowForms, type MaintenanceWorkflowAction } from '../../config/maintenanceWorkflowForms'
import type { DataTableRow, FormValues, User } from '../../types'

function money(value: unknown) {
  const number = Number(value || 0)
  return `KES ${new Intl.NumberFormat('en-KE').format(Number.isFinite(number) ? number : 0)}`
}

function stringPayload(values: FormValues) {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => typeof value === 'string')) as Record<string, string>
}

function files(values: FormValues) {
  return Object.values(values).flatMap((value) => Array.isArray(value) ? value : [])
}

const today = new Date().toISOString().slice(0, 10)

export function MaintenanceRequestDetail({
  row,
  onClose,
  onUpdated,
  user,
}: {
  row: DataTableRow | null
  onClose: () => void
  onUpdated: (row: DataTableRow) => void
  user?: User | null
}) {
  const titleId = useId()
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const [lookups, setLookups] = useState<LookupCatalog | null>(null)
  const [quotes, setQuotes] = useState<WorkflowRecord[]>([])
  const [workOrders, setWorkOrders] = useState<WorkflowRecord[]>([])
  const [bills, setBills] = useState<WorkflowRecord[]>([])
  const [payments, setPayments] = useState<WorkflowRecord[]>([])
  const [photos, setPhotos] = useState<UploadedDocument[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [action, setAction] = useState<MaintenanceWorkflowAction | null>(null)
  const [editingQuote, setEditingQuote] = useState<WorkflowRecord | null>(null)
  const [isResolving, setIsResolving] = useState(false)
  const [resolveNote, setResolveNote] = useState('')

  const requestId = row?.id
  const currentWorkOrder = workOrders[0]
  const approvedQuote = quotes.find((quote) => quote.status === 'Approved')
  const bill = currentWorkOrder ? bills.find((candidate) => candidate.workOrderId === currentWorkOrder.id) : undefined
  const currentUserOption = lookups?.users.find((candidate) => candidate.value === String(user?.id))?.option

  // The request's own status can change behind the scenes the moment a work order is
  // completed (syncMaintenanceState closes it server-side) - the row prop passed in when the
  // modal opened won't reflect that, so re-derive it from the work order using the same rule
  // the backend applies, rather than trusting a status that can silently go stale mid-session.
  const displayStatus = currentWorkOrder
    ? (currentWorkOrder.status === 'Completed'
      ? 'Closed'
      : (['Assigned', 'InProgress'].includes(String(currentWorkOrder.status)) ? 'InProgress' : 'Reviewed'))
    : row?.status
  const isClosed = displayStatus === 'Closed' || displayStatus === 'Rejected'

  const load = useCallback(async () => {
    if (!requestId) return
    setIsLoading(true)
    try {
      const [quotesRes, workOrdersRes, billsRes, paymentsRes, lookupsRes, photosRes] = await Promise.all([
        workflowsApi.quotes(),
        workflowsApi.workOrders(),
        workflowsApi.vendorBills(),
        workflowsApi.vendorPayments(),
        lookupsApi.list(),
        documentsApi.list({ entityType: 'Maintenance', entityId: String(requestId) }),
      ])
      const ownQuotes = quotesRes.data.data.filter((quote) => String(quote.maintenanceRequestId) === String(requestId))
      const ownWorkOrders = workOrdersRes.data.data.filter((wo) => String(wo.maintenanceRequestId) === String(requestId))
      const ownWorkOrderIds = new Set(ownWorkOrders.map((wo) => wo.id))
      const ownBills = billsRes.data.data.filter((candidate) => ownWorkOrderIds.has(candidate.workOrderId))
      const ownBillIds = new Set(ownBills.map((candidate) => candidate.id))
      setQuotes(ownQuotes)
      setWorkOrders(ownWorkOrders)
      setBills(ownBills)
      setPayments(paymentsRes.data.data.filter((payment) => ownBillIds.has(payment.vendorBillId)))
      setLookups(lookupsRes.data)
      setPhotos(photosRes.data.data as unknown as UploadedDocument[])
    } catch {
      toast.warning('This request’s work history could not be loaded.')
    } finally {
      setIsLoading(false)
    }
  }, [requestId])

  useEffect(() => {
    if (!row) return
    const timer = window.setTimeout(() => {
      load()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [row, load])

  useEffect(() => {
    if (!row) return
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
  }, [row, onClose])

  if (!row) return null

  // Completing a work order auto-closes its request (syncMaintenanceState), but billing and
  // paying for that already-completed work still needs to happen afterward - so these stay
  // gated on the work order/bill's own state, not on whether the request itself has closed.
  const canCreateWorkOrder = !isClosed && (!currentWorkOrder || currentWorkOrder.status === 'Cancelled')
  const canComplete = !isClosed && Boolean(currentWorkOrder)
    && !['Completed', 'Cancelled'].includes(String(currentWorkOrder?.status))
  const canBill = currentWorkOrder?.status === 'Completed' && !bill
  const canPay = Boolean(bill) && Number(bill?.balance || 0) > 0

  function formConfigForAction(current: MaintenanceWorkflowAction) {
    let config = maintenanceWorkflowForms[current]
    if (current === 'workOrder') {
      const hiddenFields = approvedQuote ? ['quoteId', 'vendorId', 'approvedCost'] : ['quoteId']
      config = { ...config, fields: config.fields.filter((field) => !hiddenFields.includes(field.name)) }
    }
    return formWithLookups(config, lookups)
  }

  function initialValuesForAction(current: MaintenanceWorkflowAction | null): Record<string, string> {
    if (current === 'quote') {
      if (editingQuote) {
        return {
          vendorId: lookups?.vendors.find((item) => item.value === String(editingQuote.vendorId))?.option || '',
          amount: String(editingQuote.amount || ''),
          submittedAt: String(editingQuote.submittedAt || '').slice(0, 10),
          validUntil: String(editingQuote.validUntil || '').slice(0, 10),
          status: String(editingQuote.status || 'Submitted'),
          notes: String(editingQuote.notes || ''),
        }
      }
      return { submittedAt: today, status: 'Submitted' }
    }
    if (current === 'workOrder') return { status: 'Assigned', assignedUserId: currentUserOption || '' }
    if (current === 'complete') return { completedAt: `${today}T09:00`, completedByUserId: currentUserOption || '' }
    if (current === 'bill') return { invoiceDate: today, status: 'Approved' }
    if (current === 'payment') return { paidAt: today, status: 'Completed' }
    return {}
  }

  async function submit(values: FormValues) {
    if (!action || !requestId) return
    const payload = stringPayload(values)
    let record: WorkflowRecord
    let entityType = ''
    if (action === 'vendor') {
      record = (await workflowsApi.createVendor(payload)).data
    } else if (action === 'quote') {
      record = editingQuote?.id
        ? (await workflowsApi.updateQuote(String(editingQuote.id), { ...payload, maintenanceRequestId: String(requestId) })).data
        : (await workflowsApi.createQuote({ ...payload, maintenanceRequestId: String(requestId) })).data
      entityType = 'Quote'
    } else if (action === 'workOrder') {
      const injected = approvedQuote ? { quoteId: String(approvedQuote.id) } : {}
      record = (await workflowsApi.createWorkOrder({ ...payload, ...injected, maintenanceRequestId: String(requestId) })).data
      entityType = 'WorkOrder'
    } else if (action === 'complete') {
      if (!currentWorkOrder) return
      record = (await workflowsApi.updateWorkOrder(String(currentWorkOrder.id), { ...payload, status: 'Completed' })).data
      entityType = 'WorkOrder'
    } else if (action === 'bill') {
      if (!currentWorkOrder) return
      record = (await workflowsApi.createVendorBill({ ...payload, workOrderId: String(currentWorkOrder.id) })).data
      entityType = 'VendorBill'
    } else {
      if (!bill) return
      record = (await workflowsApi.createVendorPayment({ ...payload, vendorBillId: String(bill.id) })).data
      entityType = 'VendorPayment'
    }
    if (entityType && record.id && files(values).length) {
      await uploadDocuments({ entityType, entityId: String(record.id), files: files(values) })
    }
    await load()
    toast.success(`${maintenanceWorkflowForms[action].title} saved.`)
  }

  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) onClose()
      }}
    >
      <section aria-labelledby={titleId} aria-modal="true" className="record-detail-modal maintenance-detail-modal" role="dialog">
        <header className="record-detail-header">
          <div className="record-detail-icon"><Wrench size={21} /></div>
          <div>
            <span>{row.secondary}</span>
            <h2 id={titleId}>{row.primary}</h2>
          </div>
          <button
            aria-label="Close request details"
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
          <dl className="record-detail-grid">
            <div><dt>Status</dt><dd><span className={`status-pill status-${String(displayStatus).toLowerCase()}`}>{displayStatus}</span></dd></div>
            <div><dt>Priority</dt><dd>{row.meta}</dd></div>
            <div><dt>Description</dt><dd>{row.formValues?.description || 'No description.'}</dd></div>
            {row.formValues?.preferredAccessDate ? (
              <div><dt>Preferred access date</dt><dd>{row.formValues.preferredAccessDate}</dd></div>
            ) : null}
          </dl>

          {photos.length ? (
            <section className="maintenance-photo-gallery">
              <h3><ImageIcon size={16} /> Issue photos</h3>
              <div className="maintenance-photo-grid">
                {photos.map((photo) => (
                  <a href={apiAssetUrl(photo.publicUrl)} key={photo.id} rel="noreferrer" target="_blank">
                    <img alt={photo.fileName} src={apiAssetUrl(photo.publicUrl)} />
                  </a>
                ))}
              </div>
            </section>
          ) : null}

          {isLoading ? <p className="api-status">Loading work history...</p> : (
            <div className="maintenance-stage-list">
              <article className="maintenance-stage-card">
                <div className="maintenance-stage-heading">
                  <FileText size={17} />
                  <div><h3>Quotes</h3><p>Vendor quotations submitted against this request.</p></div>
                  {!isClosed ? (
                    <button className="text-button" onClick={() => { setEditingQuote(null); setAction('quote') }} type="button">
                      Add quote
                    </button>
                  ) : null}
                </div>
                {quotes.length ? (
                  <ul className="maintenance-quote-list">
                    {quotes.map((quote) => (
                      <li key={String(quote.id)}>
                        <span className={`status-pill status-${String(quote.status).toLowerCase()}`}>{quote.status}</span>
                        <span>{quote.vendor} &middot; {money(quote.amount)}</span>
                        {quote.status === 'Submitted' ? (
                          <button
                            aria-label={`Decide on quote from ${quote.vendor}`}
                            onClick={() => { setEditingQuote(quote); setAction('quote') }}
                            title="Approve or reject"
                            type="button"
                          >
                            <Pencil size={14} />
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : <p className="maintenance-stage-empty">No quotes yet.</p>}
              </article>

              <article className="maintenance-stage-card">
                <div className="maintenance-stage-heading">
                  <Wrench size={17} />
                  <div><h3>Work order</h3><p>{approvedQuote ? 'An approved quote is ready to assign.' : 'Assign a vendor directly, with or without a quote.'}</p></div>
                  {canCreateWorkOrder ? (
                    <button className="text-button" onClick={() => setAction('workOrder')} type="button">
                      Create work order
                    </button>
                  ) : null}
                </div>
                {currentWorkOrder ? (
                  <dl className="property-facts maintenance-fact-grid">
                    <div><dt>Status</dt><dd><span className={`status-pill status-${String(currentWorkOrder.status).toLowerCase()}`}>{currentWorkOrder.status}</span></dd></div>
                    <div><dt>Vendor</dt><dd>{currentWorkOrder.vendor || 'Not assigned'}</dd></div>
                    <div><dt>Assigned to</dt><dd>{currentWorkOrder.assignedUser || 'Unassigned'}</dd></div>
                    <div><dt>Cost</dt><dd>{money(currentWorkOrder.costAmount || currentWorkOrder.approvedCost)}</dd></div>
                    {canComplete ? (
                      <div className="wide-fact">
                        <button className="secondary-action" onClick={() => setAction('complete')} type="button">
                          <BadgeCheck size={16} /> Complete work order
                        </button>
                      </div>
                    ) : null}
                  </dl>
                ) : <p className="maintenance-stage-empty">No work order yet.</p>}
              </article>

              {currentWorkOrder ? (
                <article className="maintenance-stage-card">
                  <div className="maintenance-stage-heading">
                    <ReceiptText size={17} />
                    <div><h3>Vendor bill</h3><p>Property expense and vendor-payable entry.</p></div>
                    {canBill ? (
                      <button className="text-button" onClick={() => setAction('bill')} type="button">
                        Approve vendor bill
                      </button>
                    ) : null}
                  </div>
                  {bill ? (
                    <dl className="property-facts maintenance-fact-grid">
                      <div><dt>Invoice</dt><dd>{bill.invoiceNumber}</dd></div>
                      <div><dt>Amount</dt><dd>{money(bill.amount)}</dd></div>
                      <div><dt>Balance</dt><dd>{money(bill.balance)}</dd></div>
                      <div><dt>Status</dt><dd><span className={`status-pill status-${String(bill.status).toLowerCase()}`}>{bill.status}</span></dd></div>
                      {canPay ? (
                        <div className="wide-fact">
                          <button className="secondary-action" onClick={() => setAction('payment')} type="button">
                            <Banknote size={16} /> Pay vendor
                          </button>
                        </div>
                      ) : null}
                    </dl>
                  ) : <p className="maintenance-stage-empty">{currentWorkOrder.status === 'Completed' ? 'No bill approved yet.' : 'Available once the work order is completed.'}</p>}
                  {payments.length ? (
                    <ul className="maintenance-quote-list">
                      {payments.map((payment) => (
                        <li key={String(payment.id)}>
                          <span className={`status-pill status-${String(payment.status).toLowerCase()}`}>{payment.status}</span>
                          <span>{money(payment.amount)} &middot; {payment.channel} &middot; {String(payment.paidAt || '').slice(0, 10)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </article>
              ) : null}
            </div>
          )}
        </div>

        <footer className="record-detail-actions">
          {!isClosed ? (
            <button className="primary-button" onClick={() => setIsResolving(true)} type="button">
              <CheckCircle2 size={17} /> Mark resolved
            </button>
          ) : null}
          <button className="secondary-action" onClick={onClose} type="button">Close</button>
        </footer>
      </section>

      <FormModal
        config={{
          ...(action ? formConfigForAction(action) : formConfigForAction('vendor')),
          ...(action === 'quote' && editingQuote ? { title: 'Review submitted quote', submitLabel: 'Save decision' } : {}),
        }}
        initialValues={initialValuesForAction(action)}
        isOpen={Boolean(action)}
        onClose={() => { setAction(null); setEditingQuote(null) }}
        onSubmit={(values) => { submit(values).catch(() => toast.error('That action could not be saved.')) }}
      />

      <ConfirmModal
        confirmLabel="Mark resolved"
        icon={ClipboardCheck}
        isOpen={isResolving}
        itemName={row.primary}
        message="This closes the request and, if it's no longer under an open work order, frees up the unit."
        note={resolveNote}
        notePlaceholder="What was done (optional)"
        onNoteChange={setResolveNote}
        title="Mark resolved?"
        tone="default"
        onCancel={() => { setIsResolving(false); setResolveNote('') }}
        onConfirm={() => {
          resolveMaintenanceRequest(row.id!, resolveNote)
            .then((data) => {
              onUpdated(data)
              toast.success(`${row.primary} marked resolved.`)
              onClose()
            })
            .catch((error) => toast.error(apiErrorMessage(error, 'Could not mark this request resolved.')))
          setIsResolving(false)
          setResolveNote('')
        }}
      />
    </div>,
    document.body,
  )
}
