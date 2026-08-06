import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Building2, DoorOpen, FileText, Mail, Phone, Plus, Pencil, Trash2, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { apiClient } from '../../api/http'
import { PageHeader } from '../../components/PageHeader'
import { DataTable } from '../../components/DataTable'
import { FormModal } from '../../components/FormModal'
import { ConfirmModal } from '../../components/ConfirmModal'
import { apiErrorMessage, formWithLookups, getLatestMeterReading, lookupsApi, recordMeterReading, rentalsApi } from '../../api'
import type { MeterReading } from '../../api/rentals'
import type { LookupCatalog } from '../../api/lookups'
import { hasPermission } from '../../auth/permissions'
import { moduleFormConfigs } from '../../config/moduleForms'
import type { DataTableRow, FormConfig, FormValues, User } from '../../types'

type UnitOccupancy = {
  id: number
  propertyId: string
  property: string
  unitType: string
  listingType: 'ForRent' | 'ForSale'
  unitNumber: string
  bedrooms: number
  bathrooms: number
  rentAmount: number
  securityDeposit: number | null
  billingFrequency: string
  salePrice: number | null
  availabilityStatus: string
  isActive: boolean
  currentTenantId: number | null
  currentTenant: string | null
  currentTenantEmail: string | null
  currentTenantPhone: string | null
  currentTenantNationalId: string | null
  activeLeaseId: number | null
  waterMeterNumber: string | null
  electricityMeterNumber: string | null
  waterPricingMode: 'Flat' | 'Metered'
  waterRatePerUnit: number | null
}

type ReservationRecord = {
  id: number
  leadId: number | null
  lead: string | null
  unitId: number
  reservationAmount: number
  reservedUntil: string
  status: string
}

type SaleRecord = {
  id: number
  reservationId: number | null
  unitId: number
  buyerName: string
  buyerEmail: string | null
  buyerPhone: string | null
  saleAmount: number
  commissionAmount: number
  status: string
  closedAt: string | null
}

const endLeaseFormConfig: FormConfig = {
  title: 'End lease',
  description: 'Move the tenant out and mark this unit vacant. This does not delete any records.',
  submitLabel: 'End lease',
  fields: [
    { name: 'moveOutDate', label: 'Move-out date', type: 'date', required: true },
  ],
}

const reservationFormConfig: FormConfig = {
  title: 'Reserve unit',
  description: 'Hold this unit for a prospective buyer ahead of a full sale.',
  submitLabel: 'Reserve unit',
  fields: [
    { name: 'reservationAmount', label: 'Reservation amount', type: 'number', required: true, min: 0 },
    { name: 'reservedUntil', label: 'Reserved until', type: 'date', required: true },
  ],
}

function saleForm(title: string, submitLabel: string): FormConfig {
  return {
    title,
    description: 'Capture the buyer and sale terms for this unit.',
    submitLabel,
    fields: [
      { name: 'buyerName', label: 'Buyer name', type: 'text', required: true },
      { name: 'buyerEmail', label: 'Buyer email', type: 'email' },
      { name: 'buyerPhone', label: 'Buyer phone', type: 'tel' },
      { name: 'saleAmount', label: 'Sale amount', type: 'number', required: true, min: 0 },
      { name: 'commissionAmount', label: 'Commission amount', type: 'number', min: 0 },
      { name: 'status', label: 'Status', type: 'select', required: true, options: ['Draft', 'PendingPayment', 'Completed'] },
    ],
  }
}

function money(value: number | null | undefined) {
  if (!value) return 'KES 0'
  return `KES ${new Intl.NumberFormat('en-KE').format(value)}`
}

function fieldValue(values: FormValues, key: string) {
  const value = values[key]
  return typeof value === 'string' ? value : ''
}

function lockUnitField(config: FormConfig, unit: UnitOccupancy): FormConfig {
  return {
    ...config,
    fields: config.fields.map((field) => field.name === 'unitId'
      ? { ...field, readOnly: true, options: [`${unit.id} - ${unit.property} ${unit.unitNumber}`] }
      : field),
  }
}

function lockLeaseField(config: FormConfig, leaseId: number, label: string): FormConfig {
  return {
    ...config,
    fields: config.fields.map((field) => field.name === 'leaseId'
      ? { ...field, readOnly: true, options: [`${leaseId} - ${label}`] }
      : field),
  }
}

export function UnitDetailPage({ user }: { user: User | null }) {
  const { propertyId, unitId } = useParams<{ propertyId?: string; unitId: string }>()
  const navigate = useNavigate()
  const canReadSales = hasPermission(user, 'sales:read')
  const canWriteSales = hasPermission(user, 'sales:write')
  const canDelete = hasPermission(user, 'data:delete')

  const [unit, setUnit] = useState<UnitOccupancy | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [lookups, setLookups] = useState<LookupCatalog | null>(null)

  const [invoices, setInvoices] = useState<DataTableRow[]>([])
  const [reservation, setReservation] = useState<ReservationRecord | null>(null)
  const [sale, setSale] = useState<SaleRecord | null>(null)

  const [isLeaseFormOpen, setIsLeaseFormOpen] = useState(false)
  const [isTenantFormOpen, setIsTenantFormOpen] = useState(false)
  const [isEditTenantFormOpen, setIsEditTenantFormOpen] = useState(false)
  const [isEndLeaseFormOpen, setIsEndLeaseFormOpen] = useState(false)
  const [leaseTenantPrefill, setLeaseTenantPrefill] = useState<string>('')
  const [leaseFormKey, setLeaseFormKey] = useState(0)

  const [isInvoiceFormOpen, setIsInvoiceFormOpen] = useState(false)
  const [editingInvoice, setEditingInvoice] = useState<DataTableRow | null>(null)
  const [pendingDelete, setPendingDelete] = useState<{ type: 'invoice' | 'reservation' | 'unit'; id: string | number; label: string } | null>(null)

  const [isReservationFormOpen, setIsReservationFormOpen] = useState(false)
  const [isSaleFormOpen, setIsSaleFormOpen] = useState(false)
  const [isConvertFormOpen, setIsConvertFormOpen] = useState(false)

  const [latestReading, setLatestReading] = useState<MeterReading | null>(null)
  const [isMeterFormOpen, setIsMeterFormOpen] = useState(false)
  const [currentReadingInput, setCurrentReadingInput] = useState('')
  const [isSavingReading, setIsSavingReading] = useState(false)

  function loadUnit() {
    if (!unitId) return
    apiClient.get<UnitOccupancy>(`/rentals/units/${unitId}/occupancy`)
      .then(({ data }) => setUnit(data))
      .catch(() => toast.error('Unit could not be loaded.'))
      .finally(() => setIsLoading(false))
  }

  function loadInvoices() {
    if (!unitId) return
    rentalsApi.list('invoices', { unitId })
      .then(({ data }) => setInvoices(data))
      .catch(() => toast.error('Invoices could not be loaded.'))
  }

  function loadSalesActivity() {
    if (!unitId) return
    Promise.all([
      apiClient.get<{ data: ReservationRecord[] }>('/sales/reservations', { params: { unitId } }),
      apiClient.get<{ data: SaleRecord[] }>('/sales/transactions', { params: { unitId } }),
    ]).then(([reservationsResponse, salesResponse]) => {
      setReservation(reservationsResponse.data.data.find((row) => row.status === 'Active') || null)
      setSale(salesResponse.data.data.find((row) => row.status !== 'Cancelled') || null)
    }).catch(() => toast.error('Sales activity could not be loaded.'))
  }

  useEffect(() => {
    loadUnit()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitId])

  useEffect(() => {
    if (!unit) return
    if (unit.listingType === 'ForRent') loadInvoices()
    else if (canReadSales) loadSalesActivity()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit?.id, unit?.listingType, canReadSales])

  useEffect(() => {
    if (!unit || unit.waterPricingMode !== 'Metered' || !unitId) return
    getLatestMeterReading(unitId)
      .then(({ data }) => setLatestReading(data))
      .catch(() => toast.error('Latest meter reading could not be loaded.'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unit?.id, unit?.waterPricingMode])

  function handleRecordReading() {
    if (!unitId) return
    const reading = Number(currentReadingInput)
    if (!Number.isFinite(reading) || reading < 0) {
      toast.error('Enter a valid current reading.')
      return
    }
    setIsSavingReading(true)
    recordMeterReading(unitId, reading)
      .then(({ data }) => {
        setLatestReading(data)
        setCurrentReadingInput('')
        setIsMeterFormOpen(false)
        toast.success('Meter reading recorded.')
      })
      .catch((error) => toast.error(apiErrorMessage(error, 'Meter reading could not be saved.')))
      .finally(() => setIsSavingReading(false))
  }

  useEffect(() => {
    lookupsApi.list().then(({ data }) => setLookups(data)).catch(() => undefined)
  }, [])

  const backPath = propertyId ? `/properties/${propertyId}/units` : '/units'

  if (isLoading) {
    return <p className="api-status page-section">Loading unit...</p>
  }

  if (!unit) {
    return (
      <>
        <PageHeader eyebrow="Unit" icon={Building2} title="Unit not found" summary="This unit may have been removed." />
        <button className="secondary-action" type="button" onClick={() => navigate(backPath)}>
          <ArrowLeft size={17} /> Back to units
        </button>
      </>
    )
  }

  const leaseConfig = lockUnitField(formWithLookups(moduleFormConfigs.leases, lookups), unit)
  const tenantConfig = formWithLookups(moduleFormConfigs.tenants, lookups)

  return (
    <>
      <PageHeader
        eyebrow={unit.property}
        icon={Building2}
        title={`Unit ${unit.unitNumber}`}
        summary={`${unit.unitType} • ${unit.listingType === 'ForSale' ? 'For sale' : 'For rent'} • ${unit.availabilityStatus}`}
        action={
          <div className="record-actions">
            <button className="secondary-action" type="button" onClick={() => navigate(backPath)}>
              <ArrowLeft size={17} /> Back to units
            </button>
            {canDelete ? (
              <button
                className="secondary-action danger-action"
                type="button"
                onClick={() => setPendingDelete({ type: 'unit', id: unit.id, label: `Unit ${unit.unitNumber}` })}
              >
                <Trash2 size={17} /> Delete unit
              </button>
            ) : null}
          </div>
        }
      />

      <section className="content-grid page-section">
        <div className="panel property-detail-panel">
          <div className="panel-heading compact">
            <div>
              <h2>Unit details</h2>
              <p>Occupancy and pricing summary.</p>
            </div>
          </div>
          <dl className="property-facts">
            <div><dt>Bedrooms</dt><dd>{unit.bedrooms}</dd></div>
            <div><dt>Bathrooms</dt><dd>{unit.bathrooms}</dd></div>
            <div><dt>{unit.listingType === 'ForSale' ? 'Sale price' : 'Monthly rent'}</dt><dd>{money(unit.listingType === 'ForSale' ? unit.salePrice : unit.rentAmount)}</dd></div>
            <div><dt>Status</dt><dd><span className="status-pill">{unit.availabilityStatus}</span></dd></div>
            <div><dt>Water meter number</dt><dd>{unit.waterMeterNumber || '—'}</dd></div>
            <div><dt>Electricity meter number</dt><dd>{unit.electricityMeterNumber || '—'}</dd></div>
          </dl>
        </div>

        {unit.waterPricingMode === 'Metered' ? (
          <div className="panel property-detail-panel">
            <div className="panel-heading compact">
              <div>
                <h2>Water metering</h2>
                <p>Billed from actual consumption at KES {unit.waterRatePerUnit ?? '—'} per unit.</p>
              </div>
            </div>
            <dl className="property-facts">
              <div><dt>Last reading</dt><dd>{latestReading ? latestReading.currentReading : 'None recorded yet'}</dd></div>
              <div><dt>Last period&apos;s amount</dt><dd>{latestReading ? money(latestReading.amount) : '—'}</dd></div>
            </dl>
            {isMeterFormOpen ? (
              <div className="detail-stack">
                <label className="field-label">
                  Previous reading (read-only)
                  <input disabled value={latestReading ? latestReading.currentReading : 0} />
                </label>
                <label className="field-label">
                  Current reading
                  <input
                    autoFocus
                    min={latestReading ? latestReading.currentReading : 0}
                    onChange={(event) => setCurrentReadingInput(event.target.value)}
                    type="number"
                    value={currentReadingInput}
                  />
                </label>
                {currentReadingInput && Number(currentReadingInput) >= (latestReading?.currentReading ?? 0) ? (
                  <p className="field-help">
                    Usage: {Number(currentReadingInput) - (latestReading?.currentReading ?? 0)} units &middot; Amount: {money((Number(currentReadingInput) - (latestReading?.currentReading ?? 0)) * (unit.waterRatePerUnit ?? 0))}
                  </p>
                ) : null}
                <div className="form-actions">
                  <button className="text-button" onClick={() => setIsMeterFormOpen(false)} type="button">Cancel</button>
                  <button className="primary-button form-action-button" disabled={isSavingReading} onClick={handleRecordReading} type="button">
                    Save reading
                  </button>
                </div>
              </div>
            ) : (
              <button className="secondary-action" onClick={() => setIsMeterFormOpen(true)} type="button">
                Record meter reading
              </button>
            )}
          </div>
        ) : null}

        {unit.listingType === 'ForRent' ? (
          <div className="panel property-detail-panel">
            <div className="panel-heading compact">
              <div>
                <h2>Tenancy</h2>
                <p>{unit.currentTenant ? 'Current tenant on an active lease.' : 'This unit is vacant.'}</p>
              </div>
            </div>
            {unit.currentTenant ? (
              <div className="detail-stack">
                <div>
                  <span className="status-pill">Occupied</span>
                  <h3>{unit.currentTenant}</h3>
                  <dl className="property-facts">
                    <div>
                      <dt><Mail size={14} /> Email</dt>
                      <dd>{unit.currentTenantEmail || 'Not on file'}</dd>
                    </div>
                    <div>
                      <dt><Phone size={14} /> Phone</dt>
                      <dd>{unit.currentTenantPhone || 'Not on file'}</dd>
                    </div>
                    <div>
                      <dt>National ID</dt>
                      <dd>{unit.currentTenantNationalId || 'Not on file'}</dd>
                    </div>
                  </dl>
                </div>
                {hasPermission(user, 'tenant:create') || hasPermission(user, 'lease:create') ? (
                  <div className="record-actions">
                    {hasPermission(user, 'tenant:create') ? (
                      <button
                        className="secondary-action"
                        type="button"
                        onClick={() => setIsEditTenantFormOpen(true)}
                      >
                        <Pencil size={17} /> Edit tenant details
                      </button>
                    ) : null}
                    {hasPermission(user, 'lease:create') ? (
                      <button
                        className="secondary-action"
                        type="button"
                        onClick={() => setIsEndLeaseFormOpen(true)}
                      >
                        <DoorOpen size={17} /> End lease
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : hasPermission(user, 'lease:create') ? (
              <div className="record-actions">
                <button
                  className="secondary-action"
                  type="button"
                  onClick={() => {
                    setLeaseTenantPrefill('')
                    setIsLeaseFormOpen(true)
                  }}
                >
                  <Plus size={17} /> Lease to tenant
                </button>
                <button
                  className="secondary-action"
                  type="button"
                  onClick={() => setIsTenantFormOpen(true)}
                >
                  <UserPlus size={17} /> New tenant &amp; lease
                </button>
              </div>
            ) : null}
          </div>
        ) : !canReadSales ? (
          <div className="panel property-detail-panel">
            <div className="panel-heading compact">
              <div>
                <h2>Sale activity</h2>
                <p>You don&apos;t have permission to view sales activity for this unit.</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="panel property-detail-panel">
            <div className="panel-heading compact">
              <div>
                <h2>Sale activity</h2>
                <p>{sale ? 'Sale on record for this unit.' : reservation ? 'Unit is currently reserved.' : 'This unit is available for sale.'}</p>
              </div>
            </div>
            {sale ? (
              <div className="detail-stack">
                <div>
                  <span className="status-pill">{sale.status}</span>
                  <h3>{sale.buyerName}</h3>
                  <p>{money(sale.saleAmount)}{sale.commissionAmount ? ` • Commission ${money(sale.commissionAmount)}` : ''}</p>
                </div>
              </div>
            ) : reservation ? (
              <div className="detail-stack">
                <div>
                  <span className="status-pill">Reserved</span>
                  <h3>{money(reservation.reservationAmount)}</h3>
                  <p>Reserved until {reservation.reservedUntil?.slice(0, 10)}</p>
                </div>
                {canWriteSales || canDelete ? (
                  <div className="record-actions">
                    {canWriteSales ? (
                      <button className="secondary-action" type="button" onClick={() => setIsConvertFormOpen(true)}>
                        Convert to sale
                      </button>
                    ) : null}
                    {canDelete ? (
                      <button
                        className="secondary-action"
                        type="button"
                        onClick={() => setPendingDelete({ type: 'reservation', id: reservation.id, label: `Reservation ${reservation.id}` })}
                      >
                        Cancel reservation
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : canWriteSales ? (
              <div className="record-actions">
                <button className="secondary-action" type="button" onClick={() => setIsReservationFormOpen(true)}>
                  <Plus size={17} /> Reserve unit
                </button>
                <button className="secondary-action" type="button" onClick={() => setIsSaleFormOpen(true)}>
                  <Plus size={17} /> Record sale directly
                </button>
              </div>
            ) : null}
          </div>
        )}
      </section>

      {unit.listingType === 'ForRent' ? (
        <section className="module-page-grid page-section">
          <div className="panel module-table-panel">
            <div className="panel-heading">
              <div>
                <h2>Invoice history</h2>
                <p>Rent, water, garbage, and other charges billed for this unit.</p>
              </div>
              {unit.activeLeaseId ? (
                <button
                  className="text-button"
                  type="button"
                  onClick={() => {
                    setEditingInvoice(null)
                    setIsInvoiceFormOpen(true)
                  }}
                >
                  <FileText size={16} /> Create invoice
                </button>
              ) : null}
            </div>
            <DataTable
              rows={invoices}
              onEdit={(row) => {
                setEditingInvoice(row)
                setIsInvoiceFormOpen(true)
              }}
              onView={(row) => {
                setEditingInvoice(row)
                setIsInvoiceFormOpen(true)
              }}
              onDelete={canDelete ? (row) => setPendingDelete({ type: 'invoice', id: row.id || '', label: row.primary }) : undefined}
            />
          </div>
        </section>
      ) : null}

      {/* Lease to tenant */}
      <FormModal
        key={`lease-${leaseFormKey}`}
        config={leaseConfig}
        initialValues={{
          unitId: `${unit.id} - ${unit.property} ${unit.unitNumber}`,
          tenantId: leaseTenantPrefill,
          status: 'Active',
          rentAmount: String(unit.rentAmount ?? ''),
          securityDeposit: String(unit.securityDeposit ?? ''),
          billingFrequency: unit.billingFrequency || 'Monthly',
        }}
        isOpen={isLeaseFormOpen}
        onClose={() => setIsLeaseFormOpen(false)}
        onSubmit={(values) => {
          rentalsApi.create('leases', values)
            .then(() => {
              toast.success('Lease created and unit marked occupied.')
              loadUnit()
            })
            .catch(() => toast.error('Lease could not be created.'))
        }}
      />

      {/* Inline tenant quick-create, then reopen the lease form pre-filled */}
      <FormModal
        config={tenantConfig}
        isOpen={isTenantFormOpen}
        onClose={() => setIsTenantFormOpen(false)}
        onSubmit={(values) => {
          rentalsApi.create('tenants', values)
            .then((tenant) => {
              toast.success('Tenant created. Complete the lease details.')
              setLeaseTenantPrefill(`${tenant.id} - ${fieldValue(values, 'fullName')}`)
              setLeaseFormKey((current) => current + 1)
              setIsLeaseFormOpen(true)
            })
            .catch(() => toast.error('Tenant could not be created.'))
        }}
      />

      {/* Edit current tenant's details while occupied */}
      <FormModal
        config={tenantConfig}
        initialValues={{
          fullName: unit.currentTenant || '',
          email: unit.currentTenantEmail || '',
          phone: unit.currentTenantPhone || '',
          nationalIdNumber: unit.currentTenantNationalId || '',
        }}
        isOpen={isEditTenantFormOpen}
        onClose={() => setIsEditTenantFormOpen(false)}
        onSubmit={(values) => {
          if (!unit.currentTenantId) return
          rentalsApi.update('tenants', unit.currentTenantId, values)
            .then(() => {
              toast.success('Tenant details updated.')
              setIsEditTenantFormOpen(false)
              loadUnit()
            })
            .catch((error) => toast.error(apiErrorMessage(error, 'Tenant details could not be updated.')))
        }}
      />

      {/* End lease: move the tenant out without deleting any records */}
      <FormModal
        config={endLeaseFormConfig}
        initialValues={{ moveOutDate: new Date().toISOString().slice(0, 10) }}
        isOpen={isEndLeaseFormOpen}
        onClose={() => setIsEndLeaseFormOpen(false)}
        onSubmit={(values) => {
          if (!unit.activeLeaseId) return
          rentalsApi.terminateLease(unit.activeLeaseId, fieldValue(values, 'moveOutDate'))
            .then(() => {
              toast.success('Lease ended. Unit is now vacant.')
              setIsEndLeaseFormOpen(false)
              loadUnit()
            })
            .catch((error) => toast.error(apiErrorMessage(error, 'Lease could not be ended.')))
        }}
      />

      {/* Invoices */}
      <FormModal
        config={unit.activeLeaseId ? lockLeaseField(formWithLookups(moduleFormConfigs.rent, lookups), unit.activeLeaseId, unit.currentTenant || 'Active lease') : formWithLookups(moduleFormConfigs.rent, lookups)}
        initialValues={editingInvoice ? editingInvoice.formValues : { leaseId: unit.activeLeaseId ? String(unit.activeLeaseId) : '', chargeType: 'Rent', status: 'Unpaid' }}
        isOpen={isInvoiceFormOpen}
        onClose={() => {
          setIsInvoiceFormOpen(false)
          setEditingInvoice(null)
        }}
        onSubmit={(values) => {
          const request = editingInvoice
            ? rentalsApi.update('invoices', editingInvoice.id || '', values)
            : rentalsApi.create('invoices', values)
          request
            .then(() => {
              toast.success(editingInvoice ? 'Invoice updated.' : 'Invoice created.')
              loadInvoices()
            })
            .catch(() => toast.error('Invoice could not be saved.'))
        }}
      />

      {/* Sales: reserve */}
      <FormModal
        config={reservationFormConfig}
        isOpen={isReservationFormOpen}
        onClose={() => setIsReservationFormOpen(false)}
        onSubmit={(values) => {
          apiClient.post('/sales/reservations', {
            unitId: unit.id,
            reservationAmount: Number(fieldValue(values, 'reservationAmount')),
            reservedUntil: fieldValue(values, 'reservedUntil'),
            status: 'Active',
          })
            .then(() => {
              toast.success('Unit reserved.')
              loadUnit()
              loadSalesActivity()
            })
            .catch(() => toast.error('Reservation could not be created.'))
        }}
      />

      {/* Sales: direct sale */}
      <FormModal
        config={saleForm('Record sale', 'Save sale')}
        isOpen={isSaleFormOpen}
        onClose={() => setIsSaleFormOpen(false)}
        onSubmit={(values) => {
          apiClient.post('/sales/transactions', {
            unitId: unit.id,
            buyerName: fieldValue(values, 'buyerName'),
            buyerEmail: fieldValue(values, 'buyerEmail'),
            buyerPhone: fieldValue(values, 'buyerPhone'),
            saleAmount: Number(fieldValue(values, 'saleAmount')),
            commissionAmount: Number(fieldValue(values, 'commissionAmount') || 0),
            status: fieldValue(values, 'status') || 'PendingPayment',
          })
            .then(() => {
              toast.success('Sale recorded.')
              loadUnit()
              loadSalesActivity()
            })
            .catch(() => toast.error('Sale could not be recorded.'))
        }}
      />

      {/* Sales: convert reservation */}
      <FormModal
        config={saleForm('Convert to sale', 'Complete sale')}
        initialValues={{ status: 'PendingPayment' }}
        isOpen={isConvertFormOpen}
        onClose={() => setIsConvertFormOpen(false)}
        onSubmit={(values) => {
          if (!reservation) return
          apiClient.post(`/sales/reservations/${reservation.id}/convert`, {
            buyerName: fieldValue(values, 'buyerName'),
            buyerEmail: fieldValue(values, 'buyerEmail'),
            buyerPhone: fieldValue(values, 'buyerPhone'),
            saleAmount: Number(fieldValue(values, 'saleAmount')),
            commissionAmount: Number(fieldValue(values, 'commissionAmount') || 0),
            status: fieldValue(values, 'status') || 'PendingPayment',
          })
            .then(() => {
              toast.success('Reservation converted to a sale.')
              loadUnit()
              loadSalesActivity()
            })
            .catch(() => toast.error('Reservation could not be converted.'))
        }}
      />

      <ConfirmModal
        isOpen={Boolean(pendingDelete)}
        itemName={pendingDelete?.label || ''}
        warning={pendingDelete?.type === 'unit'
          ? 'If this unit has ever had a lease or sale on record - even one that already ended - the delete will fail, since that history is kept rather than erased. Set its availability to "Archived" or "OffMarket" instead if you want to retire it.'
          : undefined}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return
          const request = pendingDelete.type === 'invoice'
            ? rentalsApi.remove('invoices', pendingDelete.id)
            : pendingDelete.type === 'unit'
              ? rentalsApi.remove('units', pendingDelete.id)
              : apiClient.delete(`/sales/reservations/${pendingDelete.id}`)
          request
            .then(() => {
              toast.success('Record deleted.')
              if (pendingDelete.type === 'invoice') loadInvoices()
              else if (pendingDelete.type === 'unit') navigate(backPath)
              else {
                loadUnit()
                loadSalesActivity()
              }
            })
            .catch((error) => toast.error(apiErrorMessage(error, 'Delete failed.')))
            .finally(() => setPendingDelete(null))
        }}
      />
    </>
  )
}
