import { useEffect, useState } from 'react'
import { Edit3, Plus, Trash2, Wrench } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '../../components/PageHeader'
import { FormModal } from '../../components/FormModal'
import { ConfirmModal } from '../../components/ConfirmModal'
import { ImportModal } from '../import/ImportModal'
import { apiErrorMessage, workflowsApi } from '../../api'
import type { WorkflowRecord } from '../../api'
import { maintenanceWorkflowForms } from '../../config/maintenanceWorkflowForms'
import { hasPermission } from '../../auth/permissions'
import type { FormValues, User } from '../../types'

function money(value: unknown) {
  const number = Number(value || 0)
  return `KES ${new Intl.NumberFormat('en-KE').format(Number.isFinite(number) ? number : 0)}`
}

function stringPayload(values: FormValues) {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => typeof value === 'string')) as Record<string, string>
}

export function VendorsPage({ user }: { user: User | null }) {
  const canAddVendor = hasPermission(user, 'maintenance:write')
  const canDelete = hasPermission(user, 'data:delete')
  const [vendors, setVendors] = useState<WorkflowRecord[]>([])
  const [workOrders, setWorkOrders] = useState<WorkflowRecord[]>([])
  const [bills, setBills] = useState<WorkflowRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)
  const [selectedVendorId, setSelectedVendorId] = useState<number | null>(null)
  const [isImportOpen, setIsImportOpen] = useState(false)

  function load() {
    return Promise.all([workflowsApi.vendors(), workflowsApi.workOrders(), workflowsApi.vendorBills()])
      .then(([vendorsRes, workOrdersRes, billsRes]) => {
        setVendors(vendorsRes.data.data)
        setWorkOrders(workOrdersRes.data.data)
        setBills(billsRes.data.data)
      })
      .catch(() => toast.warning('Vendors could not be loaded.'))
      .finally(() => setIsLoading(false))
  }

  useEffect(() => {
    load()
  }, [])

  const selectedVendor = vendors.find((vendor) => vendor.id === selectedVendorId) || vendors[0]
  const jobsFor = (vendorId: unknown) => workOrders.filter((job) => job.vendorId === vendorId)
  const editInitialValues: Record<string, string> = isEditing && selectedVendor
    ? {
        name: String(selectedVendor.name || ''),
        serviceCategory: String(selectedVendor.serviceCategory || ''),
        kraPin: String(selectedVendor.kraPin || ''),
        phone: String(selectedVendor.phone || ''),
        email: String(selectedVendor.email || ''),
        performanceRating: selectedVendor.performanceRating ? String(selectedVendor.performanceRating) : '',
        isActive: selectedVendor.isActive === false ? 'Inactive' : 'Active',
      }
    : {}

  return (
    <>
      <PageHeader
        eyebrow="Maintenance"
        title="Vendors"
        summary="Service providers available for maintenance work, with their job history in one place."
        icon={Wrench}
        action={canAddVendor ? (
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
              Add vendor
            </button>
          </div>
        ) : undefined}
      />

      <ImportModal
        isOpen={isImportOpen}
        moduleKey="vendors"
        onClose={() => setIsImportOpen(false)}
        onImported={() => load()}
      />

      <section className="content-grid page-section">
        <div className="panel large-panel">
          <div className="panel-heading">
            <div>
              <h2>All vendors</h2>
              <p>{vendors.length} registered service provider{vendors.length === 1 ? '' : 's'}.</p>
            </div>
          </div>
          {isLoading ? <p className="api-status">Loading vendors...</p> : null}
          {!isLoading && !vendors.length ? <p className="api-status">No vendors yet. Add your first vendor to get started.</p> : null}
          <div className="vendor-list">
            {vendors.map((vendor) => (
              <button
                className={`vendor-list-item ${vendor.id === selectedVendor?.id ? 'selected-vendor' : ''}`}
                key={String(vendor.id)}
                onClick={() => setSelectedVendorId(Number(vendor.id))}
                type="button"
              >
                <div>
                  <strong>{vendor.name}</strong>
                  <span>{vendor.serviceCategory}</span>
                </div>
                <span className="vendor-list-jobs">{jobsFor(vendor.id).length} job{jobsFor(vendor.id).length === 1 ? '' : 's'}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="panel property-detail-panel">
          <div className="panel-heading compact">
            <div>
              <h2>Vendor profile</h2>
              <p>Contact details and job history.</p>
            </div>
          </div>
          {selectedVendor ? (
            <div className="detail-stack">
              <div>
                <span className="status-pill">{selectedVendor.isActive === false ? 'Inactive' : 'Active'}</span>
                <h3>{selectedVendor.name}</h3>
                <p>{selectedVendor.serviceCategory}</p>
              </div>
              <dl className="property-facts">
                <div><dt>Phone</dt><dd>{selectedVendor.phone || 'Not set'}</dd></div>
                <div><dt>Email</dt><dd>{selectedVendor.email || 'Not set'}</dd></div>
                <div><dt>KRA PIN</dt><dd>{selectedVendor.kraPin || 'Not set'}</dd></div>
                <div><dt>Rating</dt><dd>{selectedVendor.performanceRating ? `${selectedVendor.performanceRating} / 5` : 'Not rated'}</dd></div>
              </dl>
              <div>
                <h3>Job history</h3>
                {jobsFor(selectedVendor.id).length ? (
                  <ul className="maintenance-quote-list">
                    {jobsFor(selectedVendor.id).map((job) => {
                      const bill = bills.find((candidate) => candidate.workOrderId === job.id)
                      return (
                        <li key={String(job.id)}>
                          <span className={`status-pill status-${String(job.status).toLowerCase()}`}>{job.status}</span>
                          <span>
                            {job.unit} &middot; {money(job.costAmount || job.approvedCost)}
                            {bill ? ` · Bill ${bill.status}` : ''}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                ) : <p className="maintenance-stage-empty">No jobs yet for this vendor.</p>}
              </div>
              {canAddVendor || canDelete ? (
                <div className="record-actions">
                  {canAddVendor ? (
                    <button
                      className="secondary-action"
                      onClick={() => {
                        setIsEditing(true)
                        setIsFormOpen(true)
                      }}
                      type="button"
                    >
                      <Edit3 size={17} />
                      Edit vendor
                    </button>
                  ) : null}
                  {canDelete ? (
                    <button
                      className="secondary-action danger-action"
                      onClick={() => setIsConfirmingDelete(true)}
                      type="button"
                    >
                      <Trash2 size={17} />
                      Delete vendor
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : <p className="api-status">No vendor selected yet.</p>}
        </div>
      </section>

      <FormModal
        config={isEditing && selectedVendor ? { ...maintenanceWorkflowForms.vendor, title: `Edit ${selectedVendor.name}`, submitLabel: 'Save changes' } : maintenanceWorkflowForms.vendor}
        initialValues={editInitialValues}
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false)
          setIsEditing(false)
        }}
        onSubmit={(values) => {
          const request = isEditing && selectedVendor
            ? workflowsApi.updateVendor(selectedVendor.id as string | number, stringPayload(values))
            : workflowsApi.createVendor(stringPayload(values))
          request
            .then(() => load())
            .then(() => {
              toast.success(isEditing ? 'Vendor updated.' : 'Vendor added.')
              setIsFormOpen(false)
              setIsEditing(false)
            })
            .catch((error) => toast.error(apiErrorMessage(error, 'Vendor could not be saved.')))
        }}
      />

      <ConfirmModal
        isOpen={isConfirmingDelete}
        itemName={selectedVendor ? String(selectedVendor.name) : ''}
        onCancel={() => setIsConfirmingDelete(false)}
        onConfirm={() => {
          if (!selectedVendor) return
          workflowsApi.deleteVendor(selectedVendor.id as string | number)
            .then(() => {
              toast.success('Vendor deleted.')
              setSelectedVendorId(null)
              return load()
            })
            .catch((error) => toast.error(apiErrorMessage(error, 'Vendor could not be deleted.')))
            .finally(() => setIsConfirmingDelete(false))
        }}
      />
    </>
  )
}
