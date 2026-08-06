import { Router } from 'express'
import { requireAuth, requirePermission, resolveOrgScope } from '../middleware/auth.js'
import { validateBody } from '../middleware/validate.js'
import { permissions } from '../security/permissions.js'
import {
  allocatePayment,
  createInvoice,
  createLease,
  createTenant,
  createTenantWithLease,
  createUnit,
  createUnitsBulk,
  deleteInvoice,
  deleteLease,
  deletePayment,
  deleteTenant,
  deleteUnit,
  findUnitOccupancy,
  getTenantPaymentStatus,
  listInvoices,
  listLeases,
  listPayments,
  listTenants,
  listUnits,
  listVisibleVacancies,
  recordPayment,
  terminateLease,
  updateInvoice,
  updateLease,
  updatePayment,
  updateTenant,
  updateUnit,
} from '../repositories/rental.repository.js'
import { getLatestReading, recordReading } from '../repositories/meterReading.repository.js'

export const rentalRouter = Router()
rentalRouter.use(requireAuth)

rentalRouter.get('/vacancies', requirePermission(permissions.VACANCY_READ), async (req, res) => {
  res.json(await listVisibleVacancies(resolveOrgScope(req), req.user, req.query))
})

rentalRouter.get('/units', requirePermission(permissions.UNIT_READ), async (req, res) => {
  const units = await listUnits(resolveOrgScope(req), req.query)
  res.json({ data: units, total: units.length })
})

rentalRouter.post('/units', requirePermission(permissions.UNIT_CREATE), validateBody({ required: ['propertyId', 'unitType', 'unitNumber'], nonNegative: ['rentAmount', 'salePrice', 'bedrooms', 'bathrooms'] }), async (req, res) => {
  const unit = await createUnit(resolveOrgScope(req), req.body)
  res.status(201).json(unit)
})

rentalRouter.post('/units/bulk', requirePermission(permissions.UNIT_CREATE), async (req, res) => {
  const { template, rows } = req.body || {}
  if (!template || typeof template !== 'object') {
    return res.status(400).json({ message: 'A shared unit template is required.' })
  }
  if (!Array.isArray(rows) || !rows.length) {
    return res.status(400).json({ message: 'At least one unit row is required.' })
  }
  if (!template.propertyId || !template.unitType) {
    return res.status(400).json({ message: 'The template must include a property and unit type.' })
  }
  const invalidRow = rows.find((row) => !row?.unitNumber)
  if (invalidRow) {
    return res.status(400).json({ message: 'Every row needs a unit number.' })
  }
  try {
    const created = await createUnitsBulk(resolveOrgScope(req), { template, rows })
    return res.status(201).json({ created })
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ message: 'One of these unit numbers already exists for this property. No units were created.' })
    }
    throw error
  }
})

rentalRouter.put('/units/:id', requirePermission(permissions.UNIT_UPDATE), validateBody({ required: ['propertyId', 'unitType', 'unitNumber'], nonNegative: ['rentAmount', 'salePrice', 'bedrooms', 'bathrooms'] }), async (req, res) => {
  const unit = await updateUnit(resolveOrgScope(req), req.params.id, req.body)
  if (!unit) return res.status(404).json({ message: 'Unit not found.' })
  return res.json(unit)
})

rentalRouter.delete('/units/:id', requirePermission(permissions.DATA_DELETE), async (req, res, next) => {
  try {
    if (!await deleteUnit(resolveOrgScope(req), req.params.id)) return res.status(404).json({ message: 'Unit not found.' })
    return res.status(204).end()
  } catch (error) {
    // A unit that has ever had a lease or sale (active or ended/terminated - ending a lease
    // only changes its status, it doesn't remove the row) is protected by ON DELETE RESTRICT
    // so tenancy/financial/sales history can never be silently wiped out. The generic
    // "related records" message doesn't say why ending the lease didn't help, or that
    // marking the unit "Archived"/"Off Market" is the real way to retire it.
    if (error.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(400).json({
        message:
          'This unit has lease or sale history on file, so it can’t be permanently deleted - that includes ended leases, since ending one keeps the record rather than erasing it. Set the unit’s availability to “Archived” or “OffMarket” instead to retire it while keeping its history intact.',
      })
    }
    return next(error)
  }
})

rentalRouter.get('/units/:id/occupancy', requirePermission(permissions.UNIT_READ), async (req, res) => {
  const occupancy = await findUnitOccupancy(resolveOrgScope(req), req.params.id)
  if (!occupancy) return res.status(404).json({ message: 'Unit not found.' })
  return res.json(occupancy)
})

rentalRouter.get('/units/:id/meter-readings/latest', requirePermission(permissions.UNIT_READ), async (req, res) => {
  const reading = await getLatestReading(resolveOrgScope(req), req.params.id)
  return res.json(reading)
})

rentalRouter.post('/units/:id/meter-readings', requirePermission(permissions.UNIT_UPDATE), async (req, res, next) => {
  try {
    const reading = await recordReading(resolveOrgScope(req), {
      unitId: req.params.id,
      currentReading: req.body.currentReading,
      recordedByUserId: req.user?.id,
    })
    return res.status(201).json(reading)
  } catch (error) {
    return next(error)
  }
})

rentalRouter.get('/tenants', requirePermission(permissions.TENANT_READ), async (req, res) => {
  const tenants = await listTenants(resolveOrgScope(req), req.query)
  res.json({ data: tenants, total: tenants.length })
})

rentalRouter.post(
  '/tenants/with-lease',
  requirePermission(permissions.TENANT_CREATE),
  requirePermission(permissions.LEASE_CREATE),
  validateBody({
    required: ['fullName', 'unitId', 'startDate', 'endDate', 'rentAmount'],
    nonNegative: ['rentAmount', 'securityDeposit'],
    dates: ['startDate', 'endDate'],
  }),
  async (req, res) => {
    const tenant = await createTenantWithLease(resolveOrgScope(req), req.body)
    res.status(201).json(tenant)
  },
)

rentalRouter.post('/tenants', requirePermission(permissions.TENANT_CREATE), validateBody({ required: ['fullName'] }), async (req, res) => {
  const tenant = await createTenant(resolveOrgScope(req), req.body)
  res.status(201).json(tenant)
})

rentalRouter.put('/tenants/:id', requirePermission(permissions.TENANT_CREATE), validateBody({ required: ['fullName'] }), async (req, res) => {
  const tenant = await updateTenant(resolveOrgScope(req), req.params.id, req.body)
  if (!tenant) return res.status(404).json({ message: 'Tenant not found.' })
  return res.json(tenant)
})

rentalRouter.delete('/tenants/:id', requirePermission(permissions.DATA_DELETE), async (req, res) => {
  if (!await deleteTenant(resolveOrgScope(req), req.params.id)) return res.status(404).json({ message: 'Tenant not found.' })
  return res.status(204).end()
})

rentalRouter.get('/tenants/:id/payment-status', requirePermission(permissions.PAYMENT_READ), async (req, res) => {
  const status = await getTenantPaymentStatus(resolveOrgScope(req), req.params.id)
  if (!status) return res.status(404).json({ message: 'Tenant not found.' })
  return res.json(status)
})

rentalRouter.get('/properties/:id/tenants', requirePermission(permissions.TENANT_READ), async (req, res) => {
  const tenants = await listTenants(resolveOrgScope(req), { ...req.query, propertyId: req.params.id })
  res.json({ data: tenants, total: tenants.length })
})

rentalRouter.get('/leases', requirePermission(permissions.LEASE_READ), async (req, res) => {
  const leases = await listLeases(resolveOrgScope(req), req.query)
  res.json({ data: leases, total: leases.length })
})

rentalRouter.post('/leases', requirePermission(permissions.LEASE_CREATE), validateBody({ required: ['tenantId', 'unitId', 'startDate', 'endDate', 'rentAmount'], positive: ['rentAmount'], nonNegative: ['securityDeposit'], dates: ['startDate', 'endDate'] }), async (req, res) => {
  const lease = await createLease(resolveOrgScope(req), req.body)
  res.status(201).json(lease)
})

rentalRouter.put('/leases/:id', requirePermission(permissions.LEASE_CREATE), validateBody({ required: ['tenantId', 'unitId', 'startDate', 'endDate', 'rentAmount'], positive: ['rentAmount'], nonNegative: ['securityDeposit'], dates: ['startDate', 'endDate'] }), async (req, res) => {
  const lease = await updateLease(resolveOrgScope(req), req.params.id, req.body)
  if (!lease) return res.status(404).json({ message: 'Lease not found.' })
  return res.json(lease)
})

rentalRouter.delete('/leases/:id', requirePermission(permissions.DATA_DELETE), async (req, res) => {
  if (!await deleteLease(resolveOrgScope(req), req.params.id)) return res.status(404).json({ message: 'Lease not found.' })
  return res.status(204).end()
})

rentalRouter.post('/leases/:id/terminate', requirePermission(permissions.LEASE_CREATE), validateBody({ dates: ['moveOutDate'] }), async (req, res) => {
  const lease = await terminateLease(resolveOrgScope(req), req.params.id, req.body)
  if (!lease) return res.status(404).json({ message: 'Lease not found.' })
  return res.json(lease)
})

rentalRouter.get('/invoices', requirePermission(permissions.RENT_READ), async (req, res) => {
  const invoices = await listInvoices(resolveOrgScope(req), req.query)
  res.json({ data: invoices, total: invoices.length })
})

rentalRouter.post('/invoices', requirePermission(permissions.RENT_WRITE), validateBody({ required: ['leaseId', 'periodStart', 'periodEnd', 'amountDue', 'dueDate'], positive: ['amountDue'], nonNegative: ['amountPaid'], dates: ['periodStart', 'periodEnd', 'dueDate'] }), async (req, res) => {
  const invoice = await createInvoice(resolveOrgScope(req), req.body)
  res.status(201).json(invoice)
})

rentalRouter.put('/invoices/:id', requirePermission(permissions.RENT_WRITE), validateBody({ required: ['leaseId', 'periodStart', 'periodEnd', 'amountDue', 'dueDate'], positive: ['amountDue'], nonNegative: ['amountPaid'], dates: ['periodStart', 'periodEnd', 'dueDate'] }), async (req, res) => {
  const invoice = await updateInvoice(resolveOrgScope(req), req.params.id, req.body)
  if (!invoice) return res.status(404).json({ message: 'Invoice not found.' })
  return res.json(invoice)
})

rentalRouter.delete('/invoices/:id', requirePermission(permissions.DATA_DELETE), async (req, res) => {
  if (!await deleteInvoice(resolveOrgScope(req), req.params.id)) return res.status(404).json({ message: 'Invoice not found.' })
  return res.status(204).end()
})

rentalRouter.get('/payments', requirePermission(permissions.PAYMENT_READ), async (req, res) => {
  const payments = await listPayments(resolveOrgScope(req), req.query)
  res.json({ data: payments, total: payments.length })
})

rentalRouter.post('/payments', requirePermission(permissions.PAYMENT_WRITE), validateBody({ required: ['amount', 'channel'], positive: ['amount'], dates: ['paidAt'] }), async (req, res) => {
  const result = await recordPayment(resolveOrgScope(req), req.body, req.user?.id)
  res.status(201).json(result)
})

rentalRouter.post('/payments/allocate', requirePermission(permissions.PAYMENT_WRITE), validateBody({ required: ['tenantId', 'amount', 'channel'], positive: ['amount'] }), async (req, res, next) => {
  try {
    const result = await allocatePayment(resolveOrgScope(req), req.body, req.user?.id)
    return res.status(201).json(result)
  } catch (error) {
    return next(error)
  }
})

rentalRouter.put('/payments/:id', requirePermission(permissions.PAYMENT_WRITE), validateBody({ required: ['amount', 'channel'], positive: ['amount'], dates: ['paidAt'] }), async (req, res) => {
  const payment = await updatePayment(resolveOrgScope(req), req.params.id, req.body, req.user?.id)
  if (!payment) return res.status(404).json({ message: 'Payment not found.' })
  return res.json(payment)
})

rentalRouter.delete('/payments/:id', requirePermission(permissions.DATA_DELETE), async (req, res) => {
  if (!await deletePayment(resolveOrgScope(req), req.params.id)) return res.status(404).json({ message: 'Payment not found.' })
  return res.status(204).end()
})
