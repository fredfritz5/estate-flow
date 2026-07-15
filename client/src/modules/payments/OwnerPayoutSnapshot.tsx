import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { workflowsApi } from '../../api'
import type { OwnerPayoutSnapshotRow } from '../../api/workflows'

function money(value: number) {
  return `KES ${new Intl.NumberFormat('en-KE').format(value)}`
}

function displayDate(value: string) {
  if (!value) return '-'
  const [year, month, day] = value.slice(0, 10).split('-')
  return year && month && day ? `${day}/${month}/${year}` : value
}

export function OwnerPayoutSnapshot() {
  const [rows, setRows] = useState<OwnerPayoutSnapshotRow[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let active = true
    workflowsApi.ownerPayoutSnapshot()
      .then(({ data }) => {
        if (active) setRows(data.data)
      })
      .catch(() => toast.warning('Owner payout snapshot could not be loaded.'))
      .finally(() => {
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
          <h2>Owner payout snapshot</h2>
          <p>
            What each owner is due this period — rent collected, minus management fee and property
            expenses. This is not what the tenant paid; it's what the owner actually receives.
            {rows[0] ? ` ${displayDate(rows[0].periodStart)} – ${displayDate(rows[0].periodEnd)}.` : ''}
          </p>
        </div>
      </div>

      {isLoading ? <p className="api-status">Loading owner payouts...</p> : null}
      {!isLoading && !rows.length ? <p className="api-status">No active owners to report on yet.</p> : null}

      {!isLoading && rows.length ? (
        <div className="platform-org-table">
          <table>
            <thead>
              <tr>
                <th>Owner</th>
                <th>Rent collected</th>
                <th>Management fee</th>
                <th>Expenses</th>
                <th>Net payout</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.ownerId}>
                  <td><strong>{row.owner}</strong></td>
                  <td>{money(row.rentalIncome)}</td>
                  <td>-{money(row.managementFee)}</td>
                  <td>-{money(row.expenses)}</td>
                  <td><strong>{money(row.payoutAmount)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  )
}
