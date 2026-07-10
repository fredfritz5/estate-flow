import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Building2, LayoutGrid } from 'lucide-react'
import { toast } from 'sonner'
import { apiClient } from '../../api/http'
import { propertiesApi } from '../properties'
import { workflowsApi } from '../../api'
import type { CollectionsStatusTenant } from '../../api/workflows'
import type { PropertyRecord } from '../../types'

type UnitSummary = {
  id: number
  unitNumber: string
  availabilityStatus: string
  currentTenant: string | null
  rentAmount: number
  listingType: string
}

function money(value: number) {
  return `KES ${new Intl.NumberFormat('en-KE').format(value)}`
}

export function CollectionsByProperty() {
  const navigate = useNavigate()
  const [properties, setProperties] = useState<PropertyRecord[]>([])
  const [tenants, setTenants] = useState<CollectionsStatusTenant[]>([])
  const [isLoading, setIsLoading] = useState(true)

  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null)
  const [units, setUnits] = useState<UnitSummary[]>([])
  const [isLoadingUnits, setIsLoadingUnits] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([propertiesApi.list(), workflowsApi.collectionsStatus()])
      .then(([propertiesResponse, collectionsResponse]) => {
        if (!active) return
        setProperties(propertiesResponse.data.data)
        setTenants(collectionsResponse.data.data)
      })
      .catch(() => toast.warning('Property collections overview could not be loaded.'))
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const outstandingByProperty = useMemo(() => {
    const map = new Map<string, number>()
    for (const tenant of tenants) {
      map.set(tenant.propertyId, (map.get(tenant.propertyId) || 0) + tenant.totalBalance)
    }
    return map
  }, [tenants])

  function openProperty(propertyId: string) {
    setSelectedPropertyId(propertyId)
    setIsLoadingUnits(true)
    apiClient.get<{ data: UnitSummary[] }>('/rentals/units', { params: { propertyId } })
      .then(({ data }) => setUnits(data.data))
      .catch(() => toast.warning('Units for this property could not be loaded.'))
      .finally(() => setIsLoadingUnits(false))
  }

  const selectedProperty = properties.find((property) => property.id === selectedPropertyId)

  return (
    <div className="panel module-table-panel">
      <div className="panel-heading">
        <div>
          <h2>Collections by property</h2>
          <p>Browse property &rarr; units &rarr; tenant to see exactly who owes what, where.</p>
        </div>
        {selectedPropertyId ? (
          <button className="text-button" onClick={() => setSelectedPropertyId(null)} type="button">
            <ArrowLeft size={16} /> All properties
          </button>
        ) : null}
      </div>

      {isLoading ? <p className="api-status">Loading properties...</p> : null}

      {!isLoading && !selectedPropertyId ? (
        !properties.length ? (
          <p className="api-status">No properties yet.</p>
        ) : (
          <div className="hub-grid">
            {properties.map((property) => {
              const outstanding = outstandingByProperty.get(property.id) || 0
              return (
                <button
                  className="hub-tile collections-property-tile"
                  key={property.id}
                  onClick={() => openProperty(property.id)}
                  type="button"
                >
                  <span className="hub-tile-icon">
                    <Building2 size={22} />
                  </span>
                  <span>
                    <strong>{property.title}</strong>
                    <small>{outstanding > 0 ? `${money(outstanding)} outstanding` : 'Fully collected'}</small>
                  </span>
                </button>
              )
            })}
          </div>
        )
      ) : null}

      {!isLoading && selectedPropertyId ? (
        <>
          <p className="collections-property-heading">{selectedProperty?.title || 'Property'} &mdash; units</p>
          {isLoadingUnits ? <p className="api-status">Loading units...</p> : null}
          {!isLoadingUnits && !units.length ? <p className="api-status">This property has no units yet.</p> : null}
          {!isLoadingUnits && units.length ? (
            <div className="settings-list">
              {units.map((unit) => {
                const tenantEntry = tenants.find((tenant) => tenant.unitId === unit.id)
                return (
                  <button
                    className="settings-list-row collections-unit-row"
                    key={unit.id}
                    onClick={() => navigate(`/properties/${selectedPropertyId}/units/${unit.id}`)}
                    type="button"
                  >
                    <LayoutGrid size={18} />
                    <div>
                      <strong>Unit {unit.unitNumber}</strong>
                      <span>{unit.currentTenant || 'Vacant'} &middot; Expected {money(unit.rentAmount || 0)}/mo</span>
                    </div>
                    <div className="collections-status-meta">
                      {tenantEntry ? (
                        <span className="status-pill status-overdue">{money(tenantEntry.totalBalance)} owed</span>
                      ) : (
                        <span className="status-pill status-paid">{unit.currentTenant ? 'No balance due' : 'Vacant'}</span>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
