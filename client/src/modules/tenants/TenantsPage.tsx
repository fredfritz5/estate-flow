import { useEffect, useState } from 'react'
import { Plus, Users } from 'lucide-react'
import { toast } from 'sonner'
import { DataTable } from '../../components/DataTable'
import { FormModal } from '../../components/FormModal'
import { ConfirmModal } from '../../components/ConfirmModal'
import { PageHeader } from '../../components/PageHeader'
import { CreateTenantModal } from './CreateTenantModal'
import { ImportModal } from '../import/ImportModal'
import { tenantsPageConfig } from './tenants.config'
import { apiErrorMessage, formWithLookups, lookupsApi, rentalsApi } from '../../api'
import type { LookupCatalog } from '../../api/lookups'
import { hasPermission } from '../../auth/permissions'
import type { DataTableRow, User } from '../../types'

export function TenantsPage({ user }: { user: User | null }) {
  const canCreate = hasPermission(user, 'tenant:create') && hasPermission(user, 'lease:create')
  const canDelete = hasPermission(user, 'data:delete')
  const [tenants, setTenants] = useState<DataTableRow[]>([])
  const [lookups, setLookups] = useState<LookupCatalog | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [view, setView] = useState<'current' | 'history'>('current')
  const [propertyFilter, setPropertyFilter] = useState('')
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [isImportOpen, setIsImportOpen] = useState(false)
  const [editingRow, setEditingRow] = useState<DataTableRow | null>(null)
  const [pendingDelete, setPendingDelete] = useState<DataTableRow | null>(null)

  function load() {
    return rentalsApi.list('tenants')
      .then(({ data }) => setTenants(data))
      .catch(() => toast.warning('Tenants could not be loaded.'))
      .finally(() => setIsLoading(false))
  }

  useEffect(() => {
    load()
    lookupsApi.list().then(({ data }) => setLookups(data)).catch(() => undefined)
  }, [])

  const isCurrent = (row: DataTableRow) => Boolean(row.formValues?.activeLeaseId)
  const propertyOptions = Array.from(
    new Set(tenants.map((row) => row.formValues?.currentProperty).filter((value): value is string => Boolean(value))),
  )
  const visibleTenants = tenants
    .filter((row) => (view === 'current' ? isCurrent(row) : !isCurrent(row)))
    .filter((row) => !propertyFilter || row.formValues?.currentProperty === propertyFilter)

  const editFormConfig = formWithLookups(tenantsPageConfig.form, lookups)

  return (
    <>
      <PageHeader
        eyebrow={tenantsPageConfig.eyebrow}
        title={tenantsPageConfig.title}
        summary={tenantsPageConfig.summary}
        icon={Users}
        action={canCreate ? (
          <div className="page-header-actions">
            <button className="secondary-button page-header-action" onClick={() => setIsImportOpen(true)} type="button">
              Import from Excel
            </button>
            <button className="primary-button page-header-action" onClick={() => setIsCreateOpen(true)} type="button">
              <Plus size={18} />
              Add tenant
            </button>
          </div>
        ) : undefined}
      />

      <ImportModal
        isOpen={isImportOpen}
        moduleKey="tenants-leases"
        onClose={() => setIsImportOpen(false)}
        onImported={() => load()}
      />

      <div className="view-toggle page-section" role="tablist">
        <button
          aria-selected={view === 'current'}
          className={view === 'current' ? 'is-active' : ''}
          onClick={() => setView('current')}
          role="tab"
          type="button"
        >
          Current ({tenants.filter(isCurrent).length})
        </button>
        <button
          aria-selected={view === 'history'}
          className={view === 'history' ? 'is-active' : ''}
          onClick={() => setView('history')}
          role="tab"
          type="button"
        >
          History ({tenants.filter((row) => !isCurrent(row)).length})
        </button>
      </div>

      {propertyOptions.length ? (
        <div className="property-filter-bar page-section">
          <span className="field-label">Property</span>
          <select onChange={(event) => setPropertyFilter(event.target.value)} value={propertyFilter}>
            <option value="">All properties</option>
            {propertyOptions.map((property) => <option key={property} value={property}>{property}</option>)}
          </select>
          {propertyFilter ? (
            <button className="text-button" onClick={() => setPropertyFilter('')} type="button">
              Clear
            </button>
          ) : null}
        </div>
      ) : null}

      <section className="module-page-grid page-section">
        <div className="panel module-table-panel">
          <div className="panel-heading">
            <div>
              <h2>{view === 'current' ? 'Currently housed' : 'Tenant history'}</h2>
              <p>{view === 'current' ? 'Tenants with an active lease on file, searchable by name or email.' : 'Former tenants whose lease has ended - kept for the record.'}</p>
            </div>
          </div>
          {isLoading ? <p className="api-status">Loading tenants...</p> : null}
          <DataTable
            rows={isLoading ? [] : visibleTenants}
            onDelete={canDelete ? setPendingDelete : undefined}
            onEdit={setEditingRow}
            onView={setEditingRow}
          />
        </div>
      </section>

      <CreateTenantModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={load}
      />

      <FormModal
        config={editingRow ? { ...editFormConfig, title: `Edit ${editingRow.primary}`, submitLabel: 'Save changes' } : editFormConfig}
        initialValues={editingRow?.formValues}
        isOpen={Boolean(editingRow)}
        onClose={() => setEditingRow(null)}
        onSubmit={(values) => {
          if (!editingRow?.id) return
          rentalsApi.update('tenants', editingRow.id, values)
            .then(() => {
              toast.success('Tenant updated.')
              load()
            })
            .catch((error) => toast.error(apiErrorMessage(error, 'Update failed.')))
        }}
      />

      <ConfirmModal
        isOpen={Boolean(pendingDelete)}
        itemName={pendingDelete?.primary || ''}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete?.id) return
          rentalsApi.remove('tenants', pendingDelete.id)
            .then(() => {
              toast.success(`${pendingDelete.primary} deleted.`)
              load()
            })
            .catch((error) => toast.error(apiErrorMessage(error, 'Delete failed.')))
          setPendingDelete(null)
        }}
      />
    </>
  )
}
