import { useEffect, useState } from 'react'
import { Archive, Building2, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmModal } from '../../components/ConfirmModal'
import { FormModal } from '../../components/FormModal'
import { PageHeader } from '../../components/PageHeader'
import { FeaturedInventory, PropertySnapshot } from './PropertyPanels'
import { ImportModal } from '../import/ImportModal'
import { propertyFormConfig } from './properties.config'
import { formWithLookups, lookupsApi } from '../../api'
import type { LookupCatalog } from '../../api/lookups'
import type { PropertyRecord } from '../../types'
import type { FormValues } from '../../types'

type PropertiesPageProps = {
  canDeleteProperty: boolean
  canUpdateProperty: boolean
  properties: PropertyRecord[]
  selectedProperty: PropertyRecord | undefined
  onDecommissionProperty: (propertyId: string) => void
  onDeleteProperty: (propertyId: string) => void
  onReactivateProperty: (propertyId: string) => void
  onSelectProperty: (propertyId: string) => void
  onSaveProperty: (values: FormValues, propertyId?: string) => void
  onPropertiesImported: () => void
}

export function PropertiesPage({
  canDeleteProperty,
  canUpdateProperty,
  properties,
  selectedProperty,
  onDecommissionProperty,
  onDeleteProperty,
  onReactivateProperty,
  onSelectProperty,
  onSaveProperty,
  onPropertiesImported,
}: PropertiesPageProps) {
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isImportOpen, setIsImportOpen] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)
  const [isConfirmingDecommission, setIsConfirmingDecommission] = useState(false)
  const [view, setView] = useState<'available' | 'decommissioned'>('available')
  const [lookups, setLookups] = useState<LookupCatalog | null>(null)
  const visibleProperties = properties.filter((property) => view === 'decommissioned'
    ? property.status === 'Decommissioned'
    : property.status !== 'Decommissioned')
  const decommissionedCount = properties.length - properties.filter((property) => property.status !== 'Decommissioned').length
  const formConfig = formWithLookups(propertyFormConfig, lookups)
  const initialValues: Record<string, string> = isEditing && selectedProperty
    ? {
        name: selectedProperty.title,
        category: selectedProperty.category,
        // The "category" DB column actually stores the more granular "Property type"
        // value (see handleSaveProperty's `subType || category` precedence) - prefill both
        // fields from it so re-saving an existing property doesn't fail Property type's
        // required check.
        subType: selectedProperty.category,
        ownerId: selectedProperty.owner,
        city: selectedProperty.location.split(',').at(-1)?.trim() || '',
        neighborhood: selectedProperty.location.split(',')[0] || '',
        askingPrice: selectedProperty.price.replace(/[^0-9.]/g, ''),
        status: selectedProperty.status,
        description: selectedProperty.notes,
        internetReady: selectedProperty.internetReady ? 'Yes' : 'No',
        sewerType: selectedProperty.sewerType || '',
        amenityIds: (selectedProperty.amenities || []).map((amenity) => String(amenity.id)).join(','),
        utilityChargeTypes: (selectedProperty.utilityChargeTypes || []).join(','),
        waterPricingMode: selectedProperty.waterPricingMode || 'Flat',
        waterPrice: String(selectedProperty.utilityPrices?.Water ?? ''),
        garbagePrice: String(selectedProperty.utilityPrices?.Garbage ?? ''),
        securityPrice: String(selectedProperty.utilityPrices?.Security ?? ''),
        otherPrice: String(selectedProperty.utilityPrices?.Other ?? ''),
      }
    : {}

  useEffect(() => {
    let active = true
    lookupsApi.list()
      .then(({ data }) => {
        if (active) setLookups(data)
      })
      .catch(() => toast.warning('Property dropdown options could not be loaded from the database.'))
    return () => {
      active = false
    }
  }, [])

  return (
    <>
      <PageHeader
        eyebrow="Property management"
        title="Inventory records"
        summary="Create property profiles, review ownership details, and keep every listing tied to its units, files, leases, and reporting."
        icon={Building2}
        action={
          <div className="page-header-actions">
            <button className="secondary-button page-header-action" onClick={() => setIsImportOpen(true)} type="button">
              Import from Excel
            </button>
            <button
              className="primary-button page-header-action"
              onClick={() => {
                setIsEditing(false)
                setIsFormOpen(true)
              }}
              type="button"
            >
              <Plus size={18} />
              Add property
            </button>
          </div>
        }
      />

      <ImportModal
        isOpen={isImportOpen}
        moduleKey="properties"
        onClose={() => setIsImportOpen(false)}
        onImported={onPropertiesImported}
      />

      <div className="view-toggle page-section" role="tablist">
        <button
          aria-selected={view === 'available'}
          className={view === 'available' ? 'is-active' : ''}
          onClick={() => setView('available')}
          role="tab"
          type="button"
        >
          Available
        </button>
        <button
          aria-selected={view === 'decommissioned'}
          className={view === 'decommissioned' ? 'is-active' : ''}
          onClick={() => setView('decommissioned')}
          role="tab"
          type="button"
        >
          Decommissioned ({decommissionedCount})
        </button>
      </div>

      <section className="content-grid page-section">
        <FeaturedInventory
          properties={visibleProperties}
          selectedPropertyId={selectedProperty?.id || ''}
          onSelectProperty={onSelectProperty}
        />
        <PropertySnapshot
          onDecommission={canUpdateProperty && selectedProperty ? () => setIsConfirmingDecommission(true) : undefined}
          onDelete={canDeleteProperty && selectedProperty ? () => setIsConfirmingDelete(true) : undefined}
          onEdit={() => {
            setIsEditing(true)
            setIsFormOpen(true)
          }}
          onReactivate={canUpdateProperty && selectedProperty ? () => onReactivateProperty(selectedProperty.id) : undefined}
          property={selectedProperty}
        />
      </section>

      <FormModal
        config={isEditing && selectedProperty ? { ...formConfig, title: `Edit ${selectedProperty.title}`, submitLabel: 'Save changes' } : formConfig}
        initialValues={initialValues}
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false)
          setIsEditing(false)
        }}
        onSubmit={(values) => onSaveProperty(values, isEditing ? selectedProperty?.id : undefined)}
      />

      <ConfirmModal
        isOpen={isConfirmingDelete}
        itemName={selectedProperty?.title || ''}
        warning={selectedProperty?.units ? `This property still has ${selectedProperty.units} unit${selectedProperty.units === 1 ? '' : 's'} on record. Units with no lease history delete along with it, but any unit that has ever had a lease (even an ended one) will block the delete entirely. Set the property's status to "Decommissioned" instead if it has real history you want to keep.` : undefined}
        onCancel={() => setIsConfirmingDelete(false)}
        onConfirm={() => {
          if (selectedProperty) onDeleteProperty(selectedProperty.id)
          setIsConfirmingDelete(false)
        }}
      />

      <ConfirmModal
        confirmLabel="Decommission"
        icon={Archive}
        isOpen={isConfirmingDecommission}
        itemName={selectedProperty?.title || ''}
        message={`This retires ${selectedProperty?.title || 'this property'} and every one of its units from active use. It stops appearing among available properties, and all its units move to "Archived" availability. Nothing is deleted - you can reactivate it later.`}
        title="Decommission property?"
        tone="default"
        onCancel={() => setIsConfirmingDecommission(false)}
        onConfirm={() => {
          if (selectedProperty) onDecommissionProperty(selectedProperty.id)
          setIsConfirmingDecommission(false)
        }}
      />
    </>
  )
}
