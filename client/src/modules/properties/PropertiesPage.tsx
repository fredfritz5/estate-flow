import { useEffect, useState } from 'react'
import { Building2, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmModal } from '../../components/ConfirmModal'
import { FormModal } from '../../components/FormModal'
import { PageHeader } from '../../components/PageHeader'
import { FeaturedInventory, PropertySnapshot } from './PropertyPanels'
import { propertyFormConfig } from './properties.config'
import { formWithLookups, lookupsApi } from '../../api'
import type { LookupCatalog } from '../../api/lookups'
import type { PropertyRecord } from '../../types'
import type { FormValues } from '../../types'

type PropertiesPageProps = {
  canDeleteProperty: boolean
  properties: PropertyRecord[]
  selectedProperty: PropertyRecord | undefined
  onDeleteProperty: (propertyId: string) => void
  onSelectProperty: (propertyId: string) => void
  onSaveProperty: (values: FormValues, propertyId?: string) => void
}

export function PropertiesPage({
  canDeleteProperty,
  properties,
  selectedProperty,
  onDeleteProperty,
  onSelectProperty,
  onSaveProperty,
}: PropertiesPageProps) {
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)
  const [lookups, setLookups] = useState<LookupCatalog | null>(null)
  const formConfig = formWithLookups(propertyFormConfig, lookups)
  const initialValues: Record<string, string> = isEditing && selectedProperty
    ? {
        name: selectedProperty.title,
        category: selectedProperty.category,
        ownerId: selectedProperty.owner,
        city: selectedProperty.location.split(',').at(-1)?.trim() || '',
        neighborhood: selectedProperty.location.split(',')[0] || '',
        askingPrice: selectedProperty.price.replace(/[^0-9.]/g, ''),
        status: selectedProperty.status,
        description: selectedProperty.notes,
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
        }
      />

      <section className="content-grid page-section">
        <FeaturedInventory
          properties={properties}
          selectedPropertyId={selectedProperty?.id || ''}
          onSelectProperty={onSelectProperty}
        />
        <PropertySnapshot
          onDelete={canDeleteProperty && selectedProperty ? () => setIsConfirmingDelete(true) : undefined}
          onEdit={() => {
            setIsEditing(true)
            setIsFormOpen(true)
          }}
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
        warning={selectedProperty?.units ? `This property still has ${selectedProperty.units} unit${selectedProperty.units === 1 ? '' : 's'} on record. Deleting it will also delete those units if none of them have a lease on file.` : undefined}
        onCancel={() => setIsConfirmingDelete(false)}
        onConfirm={() => {
          if (selectedProperty) onDeleteProperty(selectedProperty.id)
          setIsConfirmingDelete(false)
        }}
      />
    </>
  )
}
