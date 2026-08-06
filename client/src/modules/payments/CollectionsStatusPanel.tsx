import { useEffect, useState } from 'react'
import { MessageSquare } from 'lucide-react'
import { toast } from 'sonner'
import { workflowsApi } from '../../api'
import type { CollectionsStatusTenant } from '../../api/workflows'
import { AllocatePaymentModal } from './AllocatePaymentModal'

function money(value: number) {
  return `KES ${new Intl.NumberFormat('en-KE').format(value)}`
}

function dueLabel(daysUntilDue: number | null) {
  if (daysUntilDue === null) return 'No due date'
  if (daysUntilDue > 0) return `Due in ${daysUntilDue} day${daysUntilDue === 1 ? '' : 's'}`
  if (daysUntilDue === 0) return 'Due today'
  return `${Math.abs(daysUntilDue)} day${Math.abs(daysUntilDue) === 1 ? '' : 's'} overdue`
}

function stageLabel(stage: string) {
  if (stage === 'due_today') return 'Due-today reminder sent'
  if (stage === 'final_warning') return 'Final warning sent'
  if (stage.startsWith('before_due_')) return `Reminder sent (${stage.replace('before_due_', '')}d before due)`
  if (stage.startsWith('overdue_')) return `Overdue nudge sent (${stage.replace('overdue_', '')}d overdue)`
  return stage
}

export function CollectionsStatusPanel() {
  const [tenants, setTenants] = useState<CollectionsStatusTenant[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [payingTenant, setPayingTenant] = useState<CollectionsStatusTenant | null>(null)

  function load() {
    return workflowsApi.collectionsStatus()
      .then(({ data }) => setTenants(data.data))
      .catch(() => toast.warning('Collections status could not be loaded.'))
  }

  useEffect(() => {
    let active = true
    load().finally(() => {
      if (active) setIsLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="panel module-table-panel">
      <div className="panel-heading">
        <div>
          <h2>Collections status</h2>
          <p>Every outstanding charge per tenant — rent, water, garbage, security, and other fees — with SMS reminder stage.</p>
        </div>
      </div>

      {isLoading ? <p className="api-status">Loading collections status...</p> : null}
      {!isLoading && !tenants.length ? <p className="api-status">No outstanding balances right now.</p> : null}

      <div className="collections-tenant-list">
        {tenants.map((tenant) => (
          <div className="collections-tenant-group" key={tenant.tenantId}>
            <div className="collections-tenant-header">
              <strong>{tenant.tenantName}</strong>
              <span>{tenant.unit}</span>
              <strong className="collections-tenant-total">{money(tenant.totalBalance)} owed</strong>
              <button className="text-button" onClick={() => setPayingTenant(tenant)} type="button">Record payment</button>
            </div>
            <div className="settings-list">
              {tenant.charges.map((charge) => {
                const latestReminder = charge.remindersSent[0]
                return (
                  <div className="settings-list-row" key={charge.invoiceId}>
                    <MessageSquare size={18} />
                    <div>
                      <strong>{charge.chargeType}</strong>
                      <span>{charge.invoiceNumber} &middot; {money(charge.balance)}</span>
                    </div>
                    <div className="collections-status-meta">
                      <span className={`status-pill status-${charge.status.toLowerCase()}`}>{dueLabel(charge.daysUntilDue)}</span>
                      <small>{latestReminder ? stageLabel(latestReminder.stage) : 'No reminder sent yet'}</small>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>

      {payingTenant ? (
        <AllocatePaymentModal
          key={payingTenant.tenantId}
          onAllocated={() => load()}
          onClose={() => setPayingTenant(null)}
          tenantId={payingTenant.tenantId}
          tenantName={payingTenant.tenantName}
          totalBalance={payingTenant.totalBalance}
        />
      ) : null}
    </div>
  )
}
