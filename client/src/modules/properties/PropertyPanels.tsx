import { Archive, ArchiveRestore, CheckCircle2, Edit3, LayoutGrid, MapPin, Trash2 } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { apiAssetUrl } from '../../api/http'
import type { PropertyRecord } from '../../types'

export function FeaturedInventory({
  properties,
  selectedPropertyId,
  onSelectProperty,
}: {
  properties: PropertyRecord[]
  selectedPropertyId: string
  onSelectProperty: (propertyId: string) => void
}) {
  return (
    <div className="panel large-panel">
      <div className="panel-heading">
        <div>
          <h2>Featured inventory</h2>
          <p>Listings that need the team's attention this week.</p>
        </div>
        <NavLink className="text-button" to="/properties">
          View all
        </NavLink>
      </div>

      {!properties.length ? (
        <p className="api-status">No properties yet. Add your first property to get started.</p>
      ) : null}

      <div className="listing-grid">
        {properties.map((listing) => (
          <article
            className={`property-card ${listing.id === selectedPropertyId ? 'selected-property' : ''}`}
            key={listing.id}
          >
            <button
              className="property-select"
              type="button"
              onClick={() => onSelectProperty(listing.id)}
              aria-label={`View ${listing.title}`}
            >
              <img src={apiAssetUrl(listing.image)} alt={listing.title} />
            </button>
            <div className="property-body">
              <span className="status-pill">{listing.status}</span>
              <h3>{listing.title}</h3>
              <p>
                <MapPin size={15} />
                {listing.location}
              </p>
              <div className="property-meta">
                <strong>{listing.price}</strong>
              </div>
              <NavLink className="text-button property-units-link" to={`/properties/${listing.id}/units`}>
                <LayoutGrid size={15} />
                View units
              </NavLink>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}

export function PropertyDetail({
  canUpdateProperty,
  selectedProperty,
  onMarkActive,
}: {
  canUpdateProperty: boolean
  selectedProperty: PropertyRecord | undefined
  onMarkActive: () => void
}) {
  if (!selectedProperty) {
    return (
      <div className="panel property-detail-panel">
        <div className="panel-heading compact">
          <div>
            <h2>Property record</h2>
            <p>Selected inventory profile and quick actions.</p>
          </div>
        </div>
        <p className="api-status">No property selected yet.</p>
      </div>
    )
  }

  return (
    <div className="panel property-detail-panel">
      <div className="panel-heading compact">
        <div>
          <h2>Property record</h2>
          <p>Selected inventory profile and quick actions.</p>
        </div>
      </div>

      <img className="detail-photo" src={apiAssetUrl(selectedProperty.image)} alt={selectedProperty.title} />
      <div className="detail-stack">
        <div>
          <span className="status-pill">{selectedProperty.status}</span>
          <h3>{selectedProperty.title}</h3>
          <p>{selectedProperty.notes}</p>
        </div>
        <PropertyFacts property={selectedProperty} />
        <div className="record-actions">
          <button
            className="secondary-action"
            type="button"
            onClick={onMarkActive}
            disabled={!canUpdateProperty}
          >
            <CheckCircle2 size={17} />
            Mark managed
          </button>
          <NavLink
            aria-disabled={!canUpdateProperty}
            className={`secondary-action ${!canUpdateProperty ? 'is-disabled' : ''}`}
            to="/properties"
          >
            <Edit3 size={17} />
            Edit
          </NavLink>
        </div>
      </div>
    </div>
  )
}

export function PropertySnapshot({
  onDecommission,
  onDelete,
  onEdit,
  onReactivate,
  property,
}: {
  onDecommission?: () => void
  onDelete?: () => void
  onEdit?: () => void
  onReactivate?: () => void
  property: PropertyRecord | undefined
}) {
  if (!property) {
    return (
      <div className="panel property-detail-panel">
        <div className="panel-heading compact">
          <div>
            <h2>Selected property</h2>
            <p>Operational summary and linked records.</p>
          </div>
        </div>
        <p className="api-status">No property selected yet.</p>
      </div>
    )
  }

  return (
    <div className="panel property-detail-panel">
      <div className="panel-heading compact">
        <div>
          <h2>Selected property</h2>
          <p>Operational summary and linked records.</p>
        </div>
      </div>
      <img className="detail-photo" src={apiAssetUrl(property.image)} alt={property.title} />
      <div className="detail-stack">
        <div>
          <span className="status-pill">{property.status}</span>
          <h3>{property.title}</h3>
          <p>{property.notes}</p>
        </div>
        <PropertyFacts property={property} />
        {onEdit || onDelete || onDecommission || onReactivate ? (
          <div className="record-actions">
            {onEdit ? (
              <button className="secondary-action" onClick={onEdit} type="button">
                <Edit3 size={17} />
                Edit property
              </button>
            ) : null}
            {property.status === 'Decommissioned' && onReactivate ? (
              <button className="secondary-action" onClick={onReactivate} type="button">
                <ArchiveRestore size={17} />
                Reactivate
              </button>
            ) : null}
            {property.status !== 'Decommissioned' && onDecommission ? (
              <button className="secondary-action" onClick={onDecommission} type="button">
                <Archive size={17} />
                Decommission
              </button>
            ) : null}
            {onDelete ? (
              <button className="secondary-action danger-action" onClick={onDelete} type="button">
                <Trash2 size={17} />
                Delete property
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function money(value: number) {
  return `KES ${new Intl.NumberFormat('en-KE').format(value)}`
}

export function PropertyFacts({ property }: { property: PropertyRecord }) {
  const billableUtilities = ['Rent', ...(property.utilityChargeTypes || [])]
  const utilityPrices = property.utilityPrices || {}
  const pricedUtilities = Object.entries(utilityPrices).filter(([, amount]) => amount > 0)
  return (
    <dl className="property-facts">
      <div>
        <dt>Category</dt>
        <dd>{property.category}</dd>
      </div>
      <div>
        <dt>Owner</dt>
        <dd>{property.owner}</dd>
      </div>
      <div>
        <dt>Units</dt>
        <dd>{property.units}</dd>
      </div>
      <div>
        <dt>Documents</dt>
        <dd>{property.documents}</dd>
      </div>
      <div>
        <dt>Billable utilities</dt>
        <dd>{billableUtilities.join(', ')}</dd>
      </div>
      {pricedUtilities.length ? (
        <div className="wide-fact">
          <dt>Utility prices (per unit, per period)</dt>
          <dd>{pricedUtilities.map(([chargeType, amount]) => `${chargeType} ${money(amount)}`).join(' · ')}</dd>
        </div>
      ) : null}
      <div>
        <dt>Internet / Sewer</dt>
        <dd>{property.internetReady ? 'Internet ready' : 'No internet'} · {property.sewerType || 'Not set'}</dd>
      </div>
      {property.amenities?.length ? (
        <div className="wide-fact">
          <dt>Amenities</dt>
          <dd>{property.amenities.map((amenity) => amenity.name).join(', ')}</dd>
        </div>
      ) : null}
    </dl>
  )
}
