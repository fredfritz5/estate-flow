import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { workflowsApi } from '../../api'
import type { BillingLedgerRow } from '../../api/workflows'

function money(value: number) {
  return `KES ${new Intl.NumberFormat('en-KE').format(value)}`
}

function periodLabel(periodStart: string) {
  const date = new Date(periodStart)
  return date.toLocaleDateString('en-KE', { month: 'long', year: 'numeric' })
}

type UnitGroup = {
  unitId: number
  unitLabel: string
  tenantName: string
  propertyIsActive: boolean
  unitAvailabilityStatus: string
  rows: BillingLedgerRow[]
}

export function BillingLedgerPanel() {
  const [ledger, setLedger] = useState<BillingLedgerRow[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [propertyView, setPropertyView] = useState<'active' | 'archived'>('active')
  const [unitOccupancy, setUnitOccupancy] = useState<'all' | 'occupied' | 'vacant'>('all')

  useEffect(() => {
    let active = true
    workflowsApi.billingLedger()
      .then(({ data }) => {
        if (active) setLedger(data.data)
      })
      .catch(() => toast.warning('Billing ledger could not be loaded.'))
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const propertyFiltered = ledger.filter((row) => row.propertyIsActive === (propertyView === 'active'))
  const filtered = propertyFiltered.filter((row) => unitOccupancy === 'all'
    || row.unitAvailabilityStatus === (unitOccupancy === 'occupied' ? 'Occupied' : 'Vacant'))

  const groups: UnitGroup[] = []
  const groupByUnit = new Map<number, UnitGroup>()
  filtered.forEach((row) => {
    let group = groupByUnit.get(row.unitId)
    if (!group) {
      group = {
        unitId: row.unitId,
        unitLabel: `${row.propertyTitle} ${row.unitNumber}`,
        tenantName: row.tenantName,
        propertyIsActive: row.propertyIsActive,
        unitAvailabilityStatus: row.unitAvailabilityStatus,
        rows: [],
      }
      groupByUnit.set(row.unitId, group)
      groups.push(group)
    }
    group.rows.push(row)
  })

  return (
    <div className="panel module-table-panel">
      <div className="panel-heading">
        <div>
          <h2>Billing ledger</h2>
          <p>Every unit's expected rent and utility charges by period, and what's actually been received.</p>
        </div>
      </div>

      <div className="view-toggle" role="tablist">
        <button aria-selected={propertyView === 'active'} className={propertyView === 'active' ? 'is-active' : ''} onClick={() => setPropertyView('active')} role="tab" type="button">
          Active properties
        </button>
        <button aria-selected={propertyView === 'archived'} className={propertyView === 'archived' ? 'is-active' : ''} onClick={() => setPropertyView('archived')} role="tab" type="button">
          Archived properties
        </button>
      </div>
      <div className="view-toggle" role="tablist">
        <button aria-selected={unitOccupancy === 'all'} className={unitOccupancy === 'all' ? 'is-active' : ''} onClick={() => setUnitOccupancy('all')} role="tab" type="button">
          All units
        </button>
        <button aria-selected={unitOccupancy === 'occupied'} className={unitOccupancy === 'occupied' ? 'is-active' : ''} onClick={() => setUnitOccupancy('occupied')} role="tab" type="button">
          Occupied
        </button>
        <button aria-selected={unitOccupancy === 'vacant'} className={unitOccupancy === 'vacant' ? 'is-active' : ''} onClick={() => setUnitOccupancy('vacant')} role="tab" type="button">
          Vacant
        </button>
      </div>

      {isLoading ? <p className="api-status">Loading billing ledger...</p> : null}
      {!isLoading && !groups.length ? <p className="api-status">No billed periods match this filter yet.</p> : null}

      <div className="collections-tenant-list">
        {groups.map((group) => (
          <div className="collections-tenant-group" key={group.unitId}>
            <div className="collections-tenant-header">
              <strong>{group.unitLabel}</strong>
              <span>{group.tenantName || 'Vacant'}</span>
            </div>
            <div className="settings-list">
              {group.rows.map((row) => (
                <div className="settings-list-row" key={row.invoiceId}>
                  <div>
                    <strong>{row.chargeType} &middot; {periodLabel(row.periodStart)}</strong>
                    <span>Expected {money(row.amountDue)} &middot; Received {money(row.amountPaid)}</span>
                  </div>
                  <span className={`status-pill status-${row.status.toLowerCase()}`}>{row.status}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
