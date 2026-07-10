import { useCallback, useEffect, useMemo, useState } from 'react'
import { BadgeCheck, Banknote, Building2, ClipboardCheck, FileText, Pencil, Plus, ReceiptText, Trash2, Wrench } from 'lucide-react'
import { toast } from 'sonner'
import { apiErrorMessage, formWithLookups, lookupsApi, optionId, uploadDocuments, workflowsApi } from '../api'
import type { WorkflowRecord } from '../api'
import type { LookupCatalog } from '../api/lookups'
import type { FormConfig, FormValues, User } from '../types'
import { hasPermission } from '../auth/permissions'
import { FormModal } from './FormModal'
import { ConfirmModal } from './ConfirmModal'

type WorkflowBlock = {
  title: string
  description: string
  rows: WorkflowRecord[]
  columns: [string, string][]
  canEdit?: (row: WorkflowRecord) => boolean
  canDelete?: (row: WorkflowRecord) => boolean
  onEdit?: (row: WorkflowRecord) => void
  onDelete?: (row: WorkflowRecord) => void
}

function money(value: unknown) {
  const number = Number(value || 0)
  return `KES ${new Intl.NumberFormat('en-KE').format(Number.isFinite(number) ? number : 0)}`
}

function text(key: string, value: unknown) {
  if (value === null || value === undefined || value === '') return 'None'
  if (/amount|income|expense|fee|payout|debit|credit|cost|billed|collected|outstanding/i.test(key)) return money(value)
  return String(value)
}

function statusClass(value: unknown) {
  return String(value || 'unknown').toLowerCase().replace(/\s+/g, '-')
}

const workflowIcons: Record<string, typeof Wrench> = {
  Vendors: Building2,
  Quotes: FileText,
  'Work orders': Wrench,
  'Vendor bills': ReceiptText,
  'Vendor payments': Banknote,
}

function WorkflowTable({ block }: { block: WorkflowBlock }) {
  const Icon = workflowIcons[block.title]
  const blockClass = block.title.toLowerCase().replace(/\s+/g, '-')
  return (
    <article className={`workflow-card workflow-card-${blockClass}`}>
      <div className="workflow-card-heading">
        {Icon ? <span className="workflow-card-icon"><Icon size={17} /></span> : null}
        <div className="workflow-card-title">
          <h3>{block.title}</h3>
          <p>{block.description}</p>
        </div>
        <span className="workflow-count">{block.rows.length}</span>
      </div>
      <div className="workflow-table">
        <table>
          <thead>
            <tr>
              {block.columns.map(([, label]) => <th key={label}>{label}</th>)}
              {block.onEdit || block.onDelete ? <th><span className="sr-only">Actions</span></th> : null}
            </tr>
          </thead>
          <tbody>
            {block.rows.slice(0, 5).map((row, index) => (
              <tr key={String(row.id || `${block.title}-${index}`)}>
                {block.columns.map(([key]) => (
                  <td key={key}>
                    {key === 'status'
                      ? <span className={`workflow-status workflow-status-${statusClass(row[key])}`}>{text(key, row[key])}</span>
                      : text(key, row[key])}
                  </td>
                ))}
                {block.onEdit || block.onDelete ? (
                  <td>
                    <div className="workflow-row-actions">
                      {block.onEdit && block.canEdit?.(row) ? (
                        <button aria-label={`Edit quote ${row.id}`} onClick={() => block.onEdit?.(row)} title="Edit decision" type="button"><Pencil size={15} /></button>
                      ) : null}
                      {block.onDelete && block.canDelete?.(row) ? (
                        <button aria-label={`Delete quote ${row.id}`} className="danger-action" onClick={() => block.onDelete?.(row)} title="Delete rejected quote" type="button"><Trash2 size={15} /></button>
                      ) : null}
                    </div>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
        {!block.rows.length ? <div className="workflow-empty">No workflow records yet.</div> : null}
        {block.rows.length > 5 ? <div className="workflow-more">Showing 5 most recent of {block.rows.length}</div> : null}
      </div>
    </article>
  )
}

type MaintenanceAction = 'vendor' | 'quote' | 'workOrder' | 'complete' | 'bill' | 'payment'

const maintenanceForms: Record<MaintenanceAction, FormConfig> = {
  vendor: {
    title: 'Add maintenance vendor', description: 'Register a service provider for quotations and assignments.', submitLabel: 'Save vendor',
    fields: [
      { name: 'name', label: 'Vendor name', type: 'text', required: true },
      { name: 'serviceCategory', label: 'Service category', type: 'select', required: true, options: ['Plumbing', 'Electrical', 'Appliance repair', 'Structural', 'Security', 'Cleaning', 'Landscaping', 'Painting', 'Pest control', 'General maintenance'] },
      { name: 'kraPin', label: 'KRA PIN (optional)', type: 'text', placeholder: 'A123456789B' },
      { name: 'phone', label: 'Phone', type: 'tel' }, { name: 'email', label: 'Email', type: 'email' },
      { name: 'performanceRating', label: 'Rating', type: 'number', min: 0, max: 5 },
    ],
  },
  quote: {
    title: 'Record vendor quote', description: 'Capture and approve a quotation against a maintenance request.', submitLabel: 'Save quote',
    fields: [
      { name: 'maintenanceRequestId', label: 'Maintenance request', type: 'searchable-select', required: true },
      { name: 'vendorId', label: 'Vendor', type: 'searchable-select', required: true },
      { name: 'amount', label: 'Quoted amount', type: 'number', required: true, min: 0.01 },
      { name: 'submittedAt', label: 'Submitted date', type: 'date', required: true },
      { name: 'validUntil', label: 'Valid until', type: 'date' },
      { name: 'status', label: 'Decision', type: 'select', required: true, options: ['Submitted', 'Approved', 'Rejected'] },
      { name: 'notes', label: 'Quote notes', type: 'textarea', wide: true },
      { name: 'attachment', label: 'Quotation document', type: 'file', accept: '.pdf,image/*' },
    ],
  },
  workOrder: {
    title: 'Create work order', description: 'Assign approved work to a vendor and responsible staff member.', submitLabel: 'Create work order',
    fields: [
      { name: 'maintenanceRequestId', label: 'Maintenance request', type: 'searchable-select', required: true },
      { name: 'quoteId', label: 'Approved quote', type: 'searchable-select' },
      { name: 'vendorId', label: 'Vendor', type: 'searchable-select', required: true },
      { name: 'assignedUserId', label: 'Assigned staff', type: 'searchable-select', required: true },
      { name: 'scheduledFor', label: 'Scheduled for', type: 'datetime-local' },
      { name: 'approvedCost', label: 'Approved cost', type: 'number', min: 0 },
      { name: 'status', label: 'Status', type: 'select', required: true, options: ['Open', 'Assigned', 'InProgress'] },
      { name: 'notes', label: 'Instructions', type: 'textarea', wide: true },
    ],
  },
  complete: {
    title: 'Complete and inspect work', description: 'Record actual cost, completion responsibility, and inspection approval.', submitLabel: 'Complete work',
    fields: [
      { name: 'workOrderId', label: 'Work order', type: 'searchable-select', required: true },
      { name: 'completedByUserId', label: 'Completed by', type: 'searchable-select', required: true },
      { name: 'inspectedByUserId', label: 'Inspected by', type: 'searchable-select', required: true },
      { name: 'completedAt', label: 'Completed at', type: 'datetime-local', required: true },
      { name: 'costAmount', label: 'Actual cost', type: 'number', required: true, min: 0 },
      { name: 'notes', label: 'Completion and inspection notes', type: 'textarea', wide: true },
      { name: 'photos', label: 'Completion photos', type: 'file', accept: 'image/*', multiple: true },
    ],
  },
  bill: {
    title: 'Approve vendor bill', description: 'Create the property expense and vendor-payable accounting entry.', submitLabel: 'Approve bill',
    fields: [
      { name: 'workOrderId', label: 'Completed work order', type: 'searchable-select', required: true },
      { name: 'vendorId', label: 'Vendor', type: 'searchable-select' },
      { name: 'invoiceNumber', label: 'Vendor invoice number', type: 'text', required: true },
      { name: 'invoiceDate', label: 'Invoice date', type: 'date', required: true },
      { name: 'dueDate', label: 'Due date', type: 'date' },
      { name: 'amount', label: 'Approved amount', type: 'number', required: true, min: 0.01 },
      { name: 'status', label: 'Status', type: 'select', required: true, options: ['Draft', 'Approved'] },
      { name: 'notes', label: 'Approval notes', type: 'textarea', wide: true },
      { name: 'invoiceFile', label: 'Vendor invoice', type: 'file', accept: '.pdf,image/*' },
    ],
  },
  payment: {
    title: 'Pay vendor', description: 'Settle an approved vendor bill and post the bank/cash journal.', submitLabel: 'Save vendor payment',
    fields: [
      { name: 'vendorBillId', label: 'Vendor bill', type: 'searchable-select', required: true },
      { name: 'amount', label: 'Amount to pay', type: 'number', required: true, min: 0.01 },
      { name: 'channel', label: 'Channel', type: 'select', required: true, options: ['Cash', 'BankTransfer', 'MobileMoney', 'Cheque', 'Online'] },
      { name: 'paidAt', label: 'Payment date', type: 'date', required: true },
      { name: 'referenceNumber', label: 'Reference number', type: 'text' },
      { name: 'status', label: 'Status', type: 'select', required: true, options: ['Completed', 'Pending'] },
      { name: 'notes', label: 'Payment notes', type: 'textarea', wide: true },
      { name: 'proof', label: 'Payment proof', type: 'file', accept: '.pdf,image/*' },
    ],
  },
}

function stringPayload(values: FormValues) {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => typeof value === 'string')) as Record<string, string>
}

function files(values: FormValues) {
  return Object.values(values).flatMap((value) => Array.isArray(value) ? value : [])
}

function MaintenanceOperations({ canDelete }: { canDelete: boolean }) {
  const [blocks, setBlocks] = useState<WorkflowBlock[]>([])
  const [lookups, setLookups] = useState<LookupCatalog | null>(null)
  const [action, setAction] = useState<MaintenanceAction | null>(null)
  const [editingQuote, setEditingQuote] = useState<WorkflowRecord | null>(null)
  const [pendingQuoteDelete, setPendingQuoteDelete] = useState<WorkflowRecord | null>(null)
  const today = new Date().toISOString().slice(0, 10)
  const load = useCallback(async () => {
    const [vendors, quotes, workOrders, bills, payments, lookupResponse] = await Promise.all([
      workflowsApi.vendors(), workflowsApi.quotes(), workflowsApi.workOrders(),
      workflowsApi.vendorBills(), workflowsApi.vendorPayments(), lookupsApi.list(),
    ])
    setLookups(lookupResponse.data)
    setBlocks([
      { title: 'Vendors', description: 'Approved service providers.', rows: vendors.data.data, columns: [['name', 'Vendor'], ['serviceCategory', 'Category'], ['phone', 'Phone']] },
      {
        title: 'Quotes', description: 'Submitted and approved quotations.', rows: quotes.data.data,
        columns: [['unit', 'Unit'], ['vendor', 'Vendor'], ['amount', 'Quote'], ['status', 'Status']],
        canEdit: (row) => row.status === 'Submitted', canDelete: (row) => canDelete && row.status === 'Rejected',
        onEdit: (row) => { setEditingQuote(row); setAction('quote') }, onDelete: setPendingQuoteDelete,
      },
      { title: 'Work orders', description: 'Assignments, responsibility, actual cost, and completion.', rows: workOrders.data.data, columns: [['unit', 'Unit'], ['assignedUser', 'Assigned'], ['completedBy', 'Completed by'], ['costAmount', 'Cost'], ['status', 'Status']] },
      { title: 'Vendor bills', description: 'Property expenses and amounts payable.', rows: bills.data.data, columns: [['invoiceNumber', 'Invoice'], ['vendor', 'Vendor'], ['amount', 'Amount'], ['paidAmount', 'Paid'], ['status', 'Status']] },
      { title: 'Vendor payments', description: 'Vendor settlements posted to accounting.', rows: payments.data.data, columns: [['vendor', 'Vendor'], ['referenceNumber', 'Reference'], ['amount', 'Paid'], ['paidAt', 'Date'], ['status', 'Status']] },
    ])
  }, [canDelete])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      load().catch(() => toast.warning('Maintenance operations could not be loaded.'))
    }, 0)
    return () => window.clearTimeout(timer)
  }, [load])

  const initialValues: Record<string, string> = action === 'quote'
    ? editingQuote
      ? {
          maintenanceRequestId: lookups?.maintenanceRequests.find((item) => item.value === String(editingQuote.maintenanceRequestId))?.option || String(editingQuote.maintenanceRequestId || ''),
          vendorId: lookups?.vendors.find((item) => item.value === String(editingQuote.vendorId))?.option || String(editingQuote.vendorId || ''),
          amount: String(editingQuote.amount || ''), submittedAt: String(editingQuote.submittedAt || '').slice(0, 10),
          validUntil: String(editingQuote.validUntil || '').slice(0, 10), status: String(editingQuote.status || 'Submitted'),
          notes: String(editingQuote.notes || ''),
        }
      : { submittedAt: today, status: 'Submitted' }
    : action === 'workOrder' ? { status: 'Assigned' }
      : action === 'complete' ? { completedAt: `${today}T09:00` }
        : action === 'bill' ? { invoiceDate: today, status: 'Approved' }
          : action === 'payment' ? { paidAt: today, status: 'Completed' }
            : {}

  async function submit(values: FormValues) {
    if (!action) return
    const payload = stringPayload(values)
    let record: WorkflowRecord
    let entityType = ''
    if (action === 'vendor') record = (await workflowsApi.createVendor(payload)).data
    else if (action === 'quote') {
      record = editingQuote?.id
        ? (await workflowsApi.updateQuote(String(editingQuote.id), payload)).data
        : (await workflowsApi.createQuote(payload)).data
      entityType = 'Quote'
    }
    else if (action === 'workOrder') { record = (await workflowsApi.createWorkOrder(payload)).data; entityType = 'WorkOrder' }
    else if (action === 'complete') {
      record = (await workflowsApi.updateWorkOrder(optionId(payload.workOrderId), { ...payload, status: 'Completed' })).data
      entityType = 'WorkOrder'
    } else if (action === 'bill') { record = (await workflowsApi.createVendorBill(payload)).data; entityType = 'VendorBill' }
    else { record = (await workflowsApi.createVendorPayment(payload)).data; entityType = 'VendorPayment' }
    if (entityType && record.id && files(values).length) {
      await uploadDocuments({ entityType, entityId: String(record.id), files: files(values) })
    }
    await load()
    toast.success(`${maintenanceForms[action].title} saved.`)
  }

  const actions: [MaintenanceAction, string, typeof Plus][] = [
    ['vendor', 'Vendor', Plus], ['quote', 'Quote', FileText], ['workOrder', 'Work order', Wrench],
    ['complete', 'Complete', BadgeCheck], ['bill', 'Vendor bill', ClipboardCheck], ['payment', 'Pay vendor', Banknote],
  ]

  return (
    <section className="workflow-panel maintenance-operations page-section" aria-label="Maintenance operations">
      <div className="panel-heading maintenance-workflow-heading">
        <div><span className="maintenance-kicker">Operational workflow</span><h2>Maintenance control center</h2><p>Move requests from quotation through completion, billing, and payment.</p></div>
      </div>
      <ol className="maintenance-flow" aria-label="Maintenance workflow stages">
        {[
          [FileText, 'Request'], [ClipboardCheck, 'Quote'], [Wrench, 'Work order'],
          [BadgeCheck, 'Complete'], [ReceiptText, 'Vendor bill'], [Banknote, 'Payment'],
        ].map(([StageIcon, label], index) => (
          <li key={String(label)}><span>{index + 1}</span><StageIcon size={18} /><strong>{String(label)}</strong></li>
        ))}
      </ol>
      <div className="workflow-action-bar" aria-label="Maintenance commands">
        <span>Quick actions</span>
        <div className="workflow-actions">
          {actions.map(([key, label, Icon]) => <button className="workflow-action-button" key={key} onClick={() => setAction(key)} type="button"><Icon size={16} /><span>{label}</span></button>)}
        </div>
      </div>
      <div className="workflow-grid maintenance-workflow-grid">{blocks.map((block) => <WorkflowTable block={block} key={block.title} />)}</div>
      <FormModal
        config={{
          ...formWithLookups(action ? maintenanceForms[action] : maintenanceForms.vendor, lookups),
          ...(action === 'quote' && editingQuote ? { title: 'Review submitted quote', submitLabel: 'Save decision' } : {}),
        }}
        initialValues={initialValues}
        isOpen={Boolean(action)}
        onClose={() => { setAction(null); setEditingQuote(null) }}
        onSubmit={(values) => { submit(values).catch(() => toast.error('Maintenance workflow action failed.')) }}
      />
      <ConfirmModal
        isOpen={Boolean(pendingQuoteDelete)}
        itemName={`Quote ${pendingQuoteDelete?.id || ''}`}
        onCancel={() => setPendingQuoteDelete(null)}
        onConfirm={() => {
          if (!pendingQuoteDelete?.id) return
          workflowsApi.deleteQuote(String(pendingQuoteDelete.id))
            .then(() => load())
            .then(() => toast.success('Rejected quote deleted.'))
            .catch((error) => toast.error(apiErrorMessage(error, 'Quote could not be deleted.')))
          setPendingQuoteDelete(null)
        }}
      />
    </section>
  )
}

export function WorkflowPanel({ moduleName, user }: { moduleName: string; user?: User | null }) {
  const [blocks, setBlocks] = useState<WorkflowBlock[]>([])
  const canDelete = hasPermission(user ?? null, 'data:delete')

  const config = useMemo(() => {
    if (moduleName === 'owners') {
      return {
        title: 'Owner financial workflow',
        load: async () => {
          const [statements, payouts] = await Promise.all([
            workflowsApi.ownerStatements(),
            workflowsApi.ownerPayouts(),
          ])
          return [
            {
              title: 'Monthly statements',
              description: 'Generated owner statement periods and payout amounts.',
              rows: statements.data.data,
              columns: [['owner', 'Owner'], ['periodEnd', 'Period end'], ['payoutAmount', 'Payout'], ['status', 'Status']],
            },
            {
              title: 'Payouts',
              description: 'Approved and paid owner disbursements.',
              rows: payouts.data.data,
              columns: [['owner', 'Owner'], ['payoutDate', 'Date'], ['amount', 'Amount'], ['status', 'Status']],
            },
          ] satisfies WorkflowBlock[]
        },
      }
    }
    if (moduleName === 'maintenance') {
      return null
    }
    if (moduleName === 'sales') {
      return {
        title: 'Sales workflow',
        load: async () => {
          const { data } = await workflowsApi.salesWorkflow()
          return [{
            title: `${data.leads} leads · ${data.reservations} reservations · ${data.sales} sales`,
            description: 'Commercial pipeline from lead to reservation to closing.',
            rows: data.data,
            columns: [['recordType', 'Type'], ['name', 'Name'], ['status', 'Status'], ['amount', 'Amount']],
          }] satisfies WorkflowBlock[]
        },
      }
    }
    if (moduleName === 'accounting') {
      return {
        title: 'Accounting controls',
        load: async () => {
          const { data } = await workflowsApi.trialBalance()
          return [{
            title: `Trial balance · Debit ${money(data.totalDebit)} · Credit ${money(data.totalCredit)}`,
            description: 'Chart of accounts totals from ledger transactions.',
            rows: data.data,
            columns: [['code', 'Account'], ['name', 'Name'], ['debit', 'Debit'], ['credit', 'Credit']],
          }] satisfies WorkflowBlock[]
        },
      }
    }
    if (moduleName === 'reports') {
      return {
        title: 'Generated report preview',
        load: async () => {
          const year = new Date().getFullYear()
          const { data } = await workflowsApi.generateReport({
            reportType: 'Rental income',
            periodStart: `${year}-01-01`,
            periodEnd: `${year}-12-31`,
          })
          return [{
            title: `${data.reportType} report`,
            description: `${data.periodStart} to ${data.periodEnd}`,
            rows: data.data,
            columns: [['property', 'Property'], ['billed', 'Billed'], ['collected', 'Collected'], ['outstanding', 'Outstanding']],
          }] satisfies WorkflowBlock[]
        },
      }
    }
    return null
  }, [moduleName])

  useEffect(() => {
    if (!config) return
    let active = true
    config.load()
      .then((nextBlocks) => {
        if (active) setBlocks(nextBlocks)
      })
      .catch(() => toast.warning(`${config.title} could not be loaded.`))
    return () => {
      active = false
    }
  }, [config])

  if (moduleName === 'maintenance') return <MaintenanceOperations canDelete={canDelete} />
  if (!config) return null

  return (
    <section className="workflow-panel page-section" aria-label={config.title}>
      <div className="panel-heading">
        <div>
          <h2>{config.title}</h2>
          <p>Operational workflow data connected to this module.</p>
        </div>
      </div>
      <div className="workflow-grid">
        {blocks.map((block) => <WorkflowTable block={block} key={block.title} />)}
      </div>
    </section>
  )
}
