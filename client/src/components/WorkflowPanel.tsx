import { useEffect, useMemo, useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { workflowsApi } from '../api'
import type { WorkflowRecord } from '../api'
import type { User } from '../types'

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

function WorkflowTable({ block }: { block: WorkflowBlock }) {
  const blockClass = block.title.toLowerCase().replace(/\s+/g, '-')
  return (
    <article className={`workflow-card workflow-card-${blockClass}`}>
      <div className="workflow-card-heading">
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

export function WorkflowPanel({ moduleName }: { moduleName: string; user?: User | null }) {
  const [blocks, setBlocks] = useState<WorkflowBlock[]>([])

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
