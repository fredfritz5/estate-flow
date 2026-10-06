import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { toast } from 'sonner'
import { DashboardCharts } from './DashboardCharts'
import { TeamInbox, TodayWork } from './DashboardPanels'
import { MetricGrid } from './MetricGrid'
import { OnboardingChecklist } from './OnboardingChecklist'
import { FeaturedInventory, PropertyDetail } from '../properties/PropertyPanels'
import { dashboardApi } from '../../api'
import type { DashboardSummary } from '../../api'
import type { PropertyRecord, User } from '../../types'

type DashboardPageProps = {
  canCreateProperty: boolean
  canUpdateProperty: boolean
  properties: PropertyRecord[]
  selectedProperty: PropertyRecord | undefined
  selectedPropertyId: string
  user: User
  visibleModuleCount: number
  onMarkActive: () => void
  onSelectProperty: (propertyId: string) => void
}

export function DashboardPage({
  canCreateProperty,
  canUpdateProperty,
  properties,
  selectedProperty,
  selectedPropertyId,
  user,
  visibleModuleCount,
  onMarkActive,
  onSelectProperty,
}: DashboardPageProps) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [rentCollectionMonth, setRentCollectionMonth] = useState(() => new Date().toISOString().slice(0, 7))

  useEffect(() => {
    let active = true
    dashboardApi.summary(rentCollectionMonth)
      .then(({ data }) => {
        if (active) setSummary(data)
      })
      .catch(() => toast.warning('Dashboard summary could not be loaded. Showing fallback metrics.'))
    return () => {
      active = false
    }
  }, [rentCollectionMonth])

  return (
    <>
      <section className="hero-band">
        <div>
          <p className="eyebrow">Real estate management</p>
          <h1>Portfolio command center</h1>
          <p className="hero-copy">
            Track listings, leases, viewings, tenant requests, and owner updates from one focused
            workspace.
          </p>
        </div>
        <div className="hero-actions">
          <NavLink className={`primary-button ${!canCreateProperty ? 'is-disabled' : ''}`} to="/properties">
            <Plus size={18} />
            Add property
          </NavLink>
        </div>
      </section>

      {summary ? <OnboardingChecklist summary={summary.onboarding} userName={user.name} /> : null}

      <section className="access-strip" aria-label="Current role access">
        <div>
          <span>Signed in as</span>
          <strong>{user.role}</strong>
        </div>
        <div>
          <span>Granted permissions</span>
          <strong>{user.permissions.length}</strong>
        </div>
        <div>
          <span>Visible modules</span>
          <strong>{visibleModuleCount}</strong>
        </div>
      </section>

      <MetricGrid metrics={summary?.metrics} />
      <DashboardCharts
        selectedMonth={rentCollectionMonth}
        summary={summary}
        onMonthChange={setRentCollectionMonth}
      />

      <section className="content-grid">
        <FeaturedInventory
          properties={properties.filter((property) => property.status !== 'Decommissioned')}
          selectedPropertyId={selectedPropertyId}
          onSelectProperty={onSelectProperty}
        />
        <PropertyDetail
          canUpdateProperty={canUpdateProperty}
          selectedProperty={selectedProperty}
          onMarkActive={onMarkActive}
        />
      </section>

      <section className="bottom-grid">
        <TodayWork items={summary?.activities} />
        <TeamInbox items={summary?.inbox} />
      </section>
    </>
  )
}
