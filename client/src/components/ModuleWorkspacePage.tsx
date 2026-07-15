import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import { FormModal } from '../components/FormModal'
import { PageHeader } from '../components/PageHeader'
import { DataTable } from './DataTable'
import { ConfirmModal } from './ConfirmModal'
import { RecordDetailModal } from './RecordDetailModal'
import { WorkflowPanel } from './WorkflowPanel'
import type { DataTableRow, FormValues, ModulePageConfig, User } from '../types'
import { hasPermission } from '../auth/permissions'
import {
  apiErrorMessage,
  formWithLookups,
  lookupsApi,
  modulesApi,
  ownersTableApi,
  realModules,
  rentalModules,
  rentalsApi,
  uploadDocuments,
} from '../api'
import type { LookupCatalog } from '../api/lookups'
import type { RealModule } from '../api/modules'
import type { RentalModule } from '../api/rentals'
import { moduleFormConfigs } from '../config/moduleForms'

const primaryFields = ['name', 'fullName', 'unitNumber', 'reportType', 'entryDate', 'email']
const statusFields = ['status', 'stage', 'availabilityStatus', 'isActive']
const secondaryFields = ['propertyId', 'unitId', 'tenantId', 'leaseId', 'category', 'entityType', 'sourceType', 'roleId']
const metaFields = ['amount', 'amountDue', 'rentAmount', 'salePrice', 'debitAmount', 'dueDate', 'phone', 'email']
const documentEntityTypes: Record<string, string> = {
  units: 'Unit',
  tenants: 'Tenant',
  owners: 'Owner',
  leases: 'Lease',
  sales: 'Sale',
  invoices: 'Invoice',
  payments: 'Payment',
  maintenance: 'Maintenance',
  documents: 'Property',
}
const printableModuleNames = new Set(['leases', 'tenants', 'owners', 'invoices', 'payments', 'maintenance', 'documents', 'sales'])

function stringValues(values: FormValues) {
  return Object.fromEntries(
    Object.entries(values).flatMap(([key, value]) => typeof value === 'string' ? [[key, value]] : []),
  )
}

function firstValue(values: Record<string, string>, fields: string[], fallback: string) {
  return fields.map((field) => values[field]).find(Boolean) || fallback
}

function valuesForRow(page: ModulePageConfig, row: DataTableRow) {
  if (row.formValues) return row.formValues
  const values: Record<string, string> = {}
  const fieldNames = page.form.fields.map((field) => field.name)
  const primary = primaryFields.find((field) => fieldNames.includes(field))
  const status = statusFields.find((field) => fieldNames.includes(field))
  const secondary = secondaryFields.find((field) => fieldNames.includes(field))
  const meta = metaFields.find((field) => fieldNames.includes(field))
  if (primary) values[primary] = row.primary
  if (status) values[status] = row.status
  if (secondary) values[secondary] = row.secondary
  if (meta) values[meta] = row.meta.replace(/^KES\s?/i, '')
  return values
}

function rowFromValues(page: ModulePageConfig, values: FormValues, fallback?: DataTableRow): DataTableRow {
  const strings = stringValues(values)
  return {
    id: fallback?.id || crypto.randomUUID(),
    primary: firstValue(strings, primaryFields, fallback?.primary || `New ${page.eyebrow} record`),
    status: firstValue(strings, statusFields, fallback?.status || 'Active'),
    secondary: firstValue(strings, secondaryFields, fallback?.secondary || 'Newly added'),
    meta: firstValue(strings, metaFields, fallback?.meta || 'Updated now'),
    formValues: strings,
  }
}

function filesFromValues(values: FormValues) {
  return Object.values(values).flatMap((value) => Array.isArray(value) ? value : [])
}

function stringFormValue(values: FormValues, key: string) {
  const value = values[key]
  return typeof value === 'string' ? value : ''
}

function uploadLinkedFiles(moduleName: string, values: FormValues, row: DataTableRow) {
  if (moduleName === 'documents') return Promise.resolve()
  const files = filesFromValues(values)
  if (!files.length) return Promise.resolve()

  const entityType = moduleName === 'documents'
    ? stringFormValue(values, 'entityType') || 'Property'
    : documentEntityTypes[moduleName]
  const entityId = moduleName === 'documents'
    ? stringFormValue(values, 'entityId') || row.id || row.primary
    : row.id || row.primary

  if (!entityType || !entityId) return Promise.resolve()
  return uploadDocuments({ entityType, entityId, files }).then(({ data }) => {
    toast.success(`${data.total} file${data.total === 1 ? '' : 's'} uploaded.`)
  })
}

export function ModuleWorkspacePage({
  page,
  currentUserName,
  filters,
  onRowClick,
  user,
}: {
  page: ModulePageConfig
  currentUserName?: string
  filters?: Record<string, string | number | undefined>
  onRowClick?: (row: DataTableRow) => void
  user?: User | null
}) {
  const canDelete = hasPermission(user ?? null, 'data:delete')
  const Icon = page.icon
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingRow, setEditingRow] = useState<DataTableRow | null>(null)
  const [pendingDelete, setPendingDelete] = useState<DataTableRow | null>(null)
  const [viewingRow, setViewingRow] = useState<DataTableRow | null>(null)
  const [payingInvoice, setPayingInvoice] = useState<DataTableRow | null>(null)
  const [rows, setRows] = useState<DataTableRow[]>([])
  const [lookups, setLookups] = useState<LookupCatalog | null>(null)
  const [apiError, setApiError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const moduleName = page.path === '/rent' ? 'invoices' : page.path.slice(1)
  const isRentalModule = rentalModules.has(moduleName as RentalModule)
  const isOwnersModule = moduleName === 'owners'
  const isRealModule = realModules.has(moduleName as RealModule)
  const baseFormConfig = formWithLookups(page.form, lookups)
  const authenticatedFormConfig = moduleName === 'payments' && currentUserName
    ? {
        ...baseFormConfig,
        fields: baseFormConfig.fields.map((field) => field.name === 'recordedByUserId'
          ? { ...field, defaultValue: currentUserName, options: [currentUserName] }
          : field),
      }
    : baseFormConfig
  const formConfig = editingRow
    ? {
        ...authenticatedFormConfig,
        title: `Edit ${editingRow.primary}`,
        description: `Update this ${page.eyebrow.toLowerCase()} record.`,
        submitLabel: 'Save changes',
      }
    : authenticatedFormConfig
  const initialValues = editingRow ? valuesForRow(page, editingRow) : {}
  const paymentBaseConfig = formWithLookups(moduleFormConfigs.payments, lookups)
  const paymentConfig = {
    ...paymentBaseConfig,
    fields: paymentBaseConfig.fields.map((field) => field.name === 'recordedByUserId' && currentUserName
      ? { ...field, defaultValue: currentUserName, options: [currentUserName] }
      : field),
    title: payingInvoice ? `Pay ${payingInvoice.primary}` : 'Record payment',
    description: 'Record a full or partial payment against this invoice.',
    submitLabel: 'Save payment',
  }
  const paymentInitialValues: Record<string, string> = payingInvoice
    ? {
        invoiceId: lookups?.invoices.find((invoice) =>
          invoice.value === payingInvoice.id || invoice.label.includes(payingInvoice.primary),
        )?.option || payingInvoice.primary,
        amount: String(Math.max(
          Number(payingInvoice.formValues?.amountDue || 0) - Number(payingInvoice.formValues?.amountPaid || 0),
          0,
        )),
        paymentDate: new Date().toISOString().slice(0, 10),
        status: 'Completed',
      }
    : {}

  const filtersKey = filters ? JSON.stringify(filters) : ''

  useEffect(() => {
    let active = true
    const request = isOwnersModule
      ? ownersTableApi.list()
      : isRentalModule
        ? rentalsApi.list(moduleName as RentalModule, filters)
        : isRealModule
          ? modulesApi.list(moduleName as RealModule)
          : Promise.reject(new Error(`No real API is configured for ${moduleName}.`))

    request
      .then((data) => {
        if (active) {
          setRows(data.data)
          setApiError('')
        }
      })
      .catch(() => {
        if (active) {
          setApiError('The API could not load this module.')
          toast.warning(`${page.title} could not be loaded.`)
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOwnersModule, isRealModule, isRentalModule, moduleName, page.title, filtersKey])

  useEffect(() => {
    let active = true
    lookupsApi.list()
      .then(({ data }) => {
        if (active) setLookups(data)
      })
      .catch(() => toast.warning('Dropdown options could not be loaded from the database.'))
    return () => {
      active = false
    }
  }, [])

  function closeForm() {
    setIsFormOpen(false)
    setEditingRow(null)
  }

  function handleDelete(row: DataTableRow) {
    setPendingDelete(row)
  }

  function exportRows() {
    const headers = ['Record', 'Detail', 'Status', 'Summary']
    const escapeCell = (value: string) => `"${value.replace(/"/g, '""')}"`
    const csv = [
      headers.join(','),
      ...rows.map((row) => [row.primary, row.secondary, row.status, row.meta].map(escapeCell).join(',')),
    ].join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `${page.path.replace('/', '') || 'records'}.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast.info(`${page.title} export started.`)
  }

  function printRow(row: DataTableRow) {
    setViewingRow(row)
    toast.info('Print preview opened. Use Print in the modal when ready.')
  }

  return (
    <>
      <PageHeader
        eyebrow={page.eyebrow}
        title={page.title}
        summary={page.summary}
        icon={Icon}
        action={
          <button
            className="primary-button page-header-action"
            onClick={() => {
              setEditingRow(null)
              setIsFormOpen(true)
            }}
            type="button"
          >
            <Plus size={18} />
            {page.form.title}
          </button>
        }
      />

      <section className="module-page-grid">
        <div className="panel module-table-panel">
          <div className="panel-heading">
            <div>
              <h2>Active records</h2>
              <p>High-priority items for this module.</p>
            </div>
            <button className="text-button" onClick={exportRows} type="button">
              Export
            </button>
          </div>

          {apiError ? <p className="api-status api-error">{apiError}</p> : null}
          {isLoading ? <p className="api-status">Loading records...</p> : null}
          <DataTable
            rows={isLoading ? [] : rows}
            onDelete={canDelete ? handleDelete : undefined}
            onEdit={(row) => {
              setEditingRow(row)
              setIsFormOpen(true)
            }}
            onPay={moduleName === 'invoices' ? setPayingInvoice : undefined}
            onPrint={printableModuleNames.has(moduleName) ? printRow : undefined}
            onView={onRowClick || setViewingRow}
          />
        </div>
      </section>

      <WorkflowPanel moduleName={moduleName} user={user} />

      <FormModal
        config={formConfig}
        initialValues={initialValues}
        isOpen={isFormOpen}
        onClose={closeForm}
        onSubmit={(values) => {
          if (editingRow) {
            const updated = rowFromValues(page, values, editingRow)
            setRows((current) => current.map((row) => row === editingRow ? updated : row))
            const request = isRentalModule && updated.id
              ? rentalsApi.update(moduleName as RentalModule, updated.id, values)
              : isOwnersModule && updated.id
                ? ownersTableApi.update(updated.id, values)
                : isRealModule && updated.id
                  ? modulesApi.update(moduleName as RealModule, updated.id, values)
                  : Promise.reject(new Error(`No real API is configured for ${moduleName}.`))
            request
              .then((data) => {
                setRows((current) => current.map((row) => row.id === updated.id ? data : row))
                return uploadLinkedFiles(moduleName, values, data)
              })
              .then(() => {
                setApiError('')
                toast.success(`${page.eyebrow} record updated.`)
              })
              .catch(() => {
              setRows((current) => current.map((row) => row.id === updated.id ? editingRow : row))
              setApiError('Update failed. Your previous record was restored.')
              toast.error('Update failed. Previous record was restored.')
            })
          } else {
            const created = rowFromValues(page, values)
            setRows((current) => [created, ...current])
            const request = isRentalModule
              ? rentalsApi.create(moduleName as RentalModule, values)
              : isOwnersModule
                ? ownersTableApi.create(values)
                : isRealModule
                  ? modulesApi.create(moduleName as RealModule, values)
                  : Promise.reject(new Error(`No real API is configured for ${moduleName}.`))
            request
              .then((data) => {
                setRows((current) => current.map((row) => row.id === created.id ? data : row))
                return uploadLinkedFiles(moduleName, values, data)
              })
              .then(() => {
                setApiError('')
                toast.success(`${page.eyebrow} record created.`)
              })
              .catch(() => {
                setRows((current) => current.filter((row) => row.id !== created.id))
                setApiError('Create failed. The temporary record was removed.')
                toast.error('Create failed. Temporary record was removed.')
              })
          }
        }}
      />
      <FormModal
        config={paymentConfig}
        initialValues={paymentInitialValues}
        isOpen={Boolean(payingInvoice)}
        onClose={() => setPayingInvoice(null)}
        onSubmit={(values) => {
          rentalsApi.create('payments', values)
            .then((payment) => uploadLinkedFiles('payments', values, payment))
            .then(() => Promise.all([
              rentalsApi.list('invoices'),
              lookupsApi.list(),
            ]))
            .then(([invoiceData, lookupData]) => {
              setRows(invoiceData.data)
              setLookups(lookupData.data)
              setApiError('')
              toast.success('Payment recorded and invoice balance updated.')
            })
            .catch(() => {
              setApiError('Payment failed. The invoice was not changed.')
              toast.error('Payment failed. Please check the details and try again.')
            })
        }}
      />
      <ConfirmModal
        isOpen={Boolean(pendingDelete)}
        itemName={pendingDelete?.primary || ''}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            setRows((current) => current.filter((candidate) => candidate !== pendingDelete))
            if (pendingDelete.id) {
              const request = isRentalModule
                ? rentalsApi.remove(moduleName as RentalModule, pendingDelete.id)
                : isOwnersModule
                  ? ownersTableApi.remove(pendingDelete.id)
                  : isRealModule
                    ? modulesApi.remove(moduleName as RealModule, pendingDelete.id)
                    : Promise.reject(new Error(`No real API is configured for ${moduleName}.`))
              request.catch((error) => {
                const message = apiErrorMessage(error, 'Delete failed. The record was restored.')
                setRows((current) => [pendingDelete, ...current])
                setApiError(message)
                toast.error(message)
              })
              request.then(() => toast.success(`${pendingDelete.primary} deleted.`))
            }
          }
          setPendingDelete(null)
        }}
      />
      <RecordDetailModal
        isOpen={Boolean(viewingRow)}
        moduleName={page.eyebrow}
        onClose={() => setViewingRow(null)}
        row={viewingRow}
      />
    </>
  )
}
