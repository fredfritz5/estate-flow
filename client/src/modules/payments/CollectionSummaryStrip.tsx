import { useEffect, useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Droplet, Home, Receipt, ShieldCheck, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { workflowsApi } from '../../api'
import { useCountUpMetrics } from '../../utils/motion'
import type { CollectionSummaryRow } from '../../api/workflows'

const chargeTypeIcons: Record<string, LucideIcon> = {
  Rent: Home,
  Water: Droplet,
  Garbage: Trash2,
  Security: ShieldCheck,
  Other: Receipt,
}

function money(value: number) {
  return `KES ${new Intl.NumberFormat('en-KE').format(value)}`
}

export function CollectionSummaryStrip() {
  const [rows, setRows] = useState<CollectionSummaryRow[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const gridRef = useCountUpMetrics<HTMLElement>('.metric-card strong', { dependencies: [rows] })

  useEffect(() => {
    let active = true
    workflowsApi.collectionSummary()
      .then(({ data }) => {
        if (active) setRows(data.data)
      })
      .catch(() => toast.warning('Collection summary could not be loaded.'))
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  if (isLoading) return <p className="api-status">Loading collection summary...</p>

  return (
    <section className="collection-summary-grid" aria-label="Collections by charge type" ref={gridRef}>
      {rows.map((row) => {
        const Icon = chargeTypeIcons[row.chargeType] || Receipt
        return (
          <article className="metric-card collection-summary-card" key={row.chargeType}>
            <div className="metric-icon">
              <Icon size={21} />
            </div>
            <span>{row.chargeType}</span>
            <strong>{money(row.collectedAmount)}</strong>
            <small>
              of {money(row.billedAmount)} billed &middot; {row.collectionRate}% collected
            </small>
            {row.outstandingAmount > 0 ? (
              <small className="collection-summary-outstanding">{money(row.outstandingAmount)} outstanding</small>
            ) : null}
          </article>
        )
      })}
    </section>
  )
}
