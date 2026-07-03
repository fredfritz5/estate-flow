import { useEffect, useState } from 'react'
import { Building2, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { FormModal } from '../../components/FormModal'
import { PageHeader } from '../../components/PageHeader'
import { MetricGrid } from '../dashboard/MetricGrid'
import { FeaturedInventory, PropertySnapshot } from './PropertyPanels'
import { pipeline } from '../../config/moduleCatalog'
import { propertyFormConfig } from './properties.config'
import { formWithLookups, lookupsApi } from '../../api'
import type { LookupCatalog } from '../../api/lookups'
import type { PropertyRecord } from '../../types'
import type { FormValues } from '../../types'

type PropertiesPageProps = {
  properties: PropertyRecord[]
  selectedProperty: PropertyRecord
  onSelectProperty: (propertyId: string) => void
  onSaveProperty: (values: FormValues, propertyId?: string) => void
}

export function PropertiesPage({
  properties,
  selectedProperty,
  onSelectProperty,
  onSaveProperty,
}: PropertiesPageProps) {
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [lookups, setLookups] = useState<LookupCatalog | null>(null)
  const formConfig = formWithLookups(propertyFormConfig, lookups)
  const initialValues: Record<string, string> = isEditing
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

      <MetricGrid />

      <section className="property-management-grid">
        <div className="panel">
          <div className="panel-heading compact">
            <div>
              <h2>Leasing pipeline</h2>
              <p>Inquiry conversion by stage.</p>
            </div>
          </div>
          <div className="pipeline-list">
            {pipeline.map(([label, count, width]) => (
              <div className="pipeline-row" key={label}>
                <div>
                  <span>{label}</span>
                  <strong>{count}</strong>
                </div>
                <div className="progress-track">
                  <span style={{ width }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="content-grid page-section">
        <FeaturedInventory
          properties={properties}
          selectedPropertyId={selectedProperty.id}
          onSelectProperty={onSelectProperty}
        />
        <PropertySnapshot
          onEdit={() => {
            setIsEditing(true)
            setIsFormOpen(true)
          }}
          property={selectedProperty}
        />
      </section>

      <FormModal
        config={isEditing ? { ...formConfig, title: `Edit ${selectedProperty.title}`, submitLabel: 'Save changes' } : formConfig}
        initialValues={initialValues}
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false)
          setIsEditing(false)
        }}
        onSubmit={(values) => onSaveProperty(values, isEditing ? selectedProperty.id : undefined)}
      />
    </>
  )
}
