import { Building2, CircleDollarSign, ShieldCheck, Wrench } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { metrics as fallbackMetrics } from '../../config/moduleCatalog'
import type { DashboardMetric } from '../../api'

type FallbackMetric = {
  label: string
  value: string
  helper: string
  icon: LucideIcon
}

const metricIcons = {
  portfolioValue: CircleDollarSign,
  activeListings: Building2,
  occupancyRate: ShieldCheck,
  openWorkOrders: Wrench,
}

function isDashboardMetric(metric: DashboardMetric | FallbackMetric): metric is DashboardMetric {
  return 'key' in metric
}

export function MetricGrid({ metrics }: { metrics?: DashboardMetric[] }) {
  const displayMetrics: Array<DashboardMetric | FallbackMetric> = metrics || fallbackMetrics

  return (
    <section className="metric-grid" aria-label="Portfolio metrics">
      {displayMetrics.map((metric) => {
        const Icon = isDashboardMetric(metric) ? metricIcons[metric.key] : metric.icon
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
