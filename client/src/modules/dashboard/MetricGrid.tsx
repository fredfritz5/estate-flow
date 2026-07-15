import { Building2, CircleDollarSign, ShieldCheck, Wrench } from 'lucide-react'
import { useCountUpMetrics } from '../../utils/motion'
import type { DashboardMetric } from '../../api'

const metricIcons = {
  portfolioValue: CircleDollarSign,
  activeListings: Building2,
  occupancyRate: ShieldCheck,
  openWorkOrders: Wrench,
}

export function MetricGrid({ metrics }: { metrics?: DashboardMetric[] }) {
  const gridRef = useCountUpMetrics<HTMLElement>('.metric-card strong', { dependencies: [metrics] })

  if (!metrics) {
    return <p className="api-status">Loading metrics...</p>
  }

  if (!metrics.length) {
    return <p className="api-status">No metrics yet. Add a property to get started.</p>
  }

  return (
    <section className="metric-grid" aria-label="Portfolio metrics" ref={gridRef}>
      {metrics.map((metric) => {
        const Icon = metricIcons[metric.key]
        return (
          <article className="metric-card" key={metric.label}>
            <div className="metric-icon">
              <Icon size={21} />
            </div>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
            <small>{metric.helper}</small>
          </article>
        )
      })}
    </section>
  )
}
