import { Router } from 'express'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import { validateBody } from '../middleware/validate.js'
import { permissions } from '../security/permissions.js'
import {
  createInvoice,
  createLease,
  createTenant,
  createUnit,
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

export const rentalRouter = Router()
rentalRouter.use(requireAuth)

rentalRouter.get('/vacancies', requirePermission(permissions.VACANCY_READ), async (req, res) => {
  res.json(await listVisibleVacancies(req.user, req.query))
})

rentalRouter.get('/units', requirePermission(permissions.UNIT_READ), async (req, res) => {
  const units = await listUnits(req.query)
  res.json({ data: units, total: units.length })
})

rentalRouter.post('/units', requirePermission(permissions.UNIT_CREATE), validateBody({ required: ['propertyId', 'unitType', 'unitNumber'], nonNegative: ['rentAmount', 'salePrice', 'bedrooms', 'bathrooms'] }), async (req, res) => {
  const unit = await createUnit(req.body)
  res.status(201).json(unit)
})

rentalRouter.put('/units/:id', requirePermission(permissions.UNIT_UPDATE), validateBody({ required: ['propertyId', 'unitType', 'unitNumber'], nonNegative: ['rentAmount', 'salePrice', 'bedrooms', 'bathrooms'] }), async (req, res) => {
  const unit = await updateUnit(req.params.id, req.body)
  if (!unit) return res.status(404).json({ message: 'Unit not found.' })
  return res.json(unit)
})

rentalRouter.delete('/units/:id', requirePermission(permissions.UNIT_UPDATE), async (req, res) => {
  if (!await deleteUnit(req.params.id)) return res.status(404).json({ message: 'Unit not found.' })
  return res.status(204).end()
})

rentalRouter.get('/units/:id/occupancy', requirePermission(permissions.UNIT_READ), async (req, res) => {
  const occupancy = await findUnitOccupancy(req.params.id)
  if (!occupancy) return res.status(404).json({ message: 'Unit not found.' })
  return res.json(occupancy)
})

rentalRouter.get('/tenants', requirePermission(permissions.TENANT_READ), async (req, res) => {
  const tenants = await listTenants(req.query)
  res.json({ data: tenants, total: tenants.length })
})

rentalRouter.post('/tenants', requirePermission(permissions.TENANT_CREATE), validateBody({ required: ['fullName'] }), async (req, res) => {
  const tenant = await createTenant(req.body)
  res.status(201).json(tenant)
})

rentalRouter.put('/tenants/:id', requirePermission(permissions.TENANT_CREATE), validateBody({ required: ['fullName'] }), async (req, res) => {
  const tenant = await updateTenant(req.params.id, req.body)
  if (!tenant) return res.status(404).json({ message: 'Tenant not found.' })
  return res.json(tenant)
})

rentalRouter.delete('/tenants/:id', requirePermission(permissions.TENANT_CREATE), async (req, res) => {
  if (!await deleteTenant(req.params.id)) return res.status(404).json({ message: 'Tenant not found.' })
  return res.status(204).end()
})

rentalRouter.get('/tenants/:id/payment-status', requirePermission(permissions.PAYMENT_READ), async (req, res) => {
  const status = await getTenantPaymentStatus(req.params.id)
  if (!status) return res.status(404).json({ message: 'Tenant not found.' })
  return res.json(status)
})

rentalRouter.get('/properties/:id/tenants', requirePermission(permissions.TENANT_READ), async (req, res) => {
  const tenants = await listTenants({ ...req.query, propertyId: req.params.id })
  res.json({ data: tenants, total: tenants.length })
})

rentalRouter.get('/leases', requirePermission(permissions.LEASE_READ), async (req, res) => {
  const leases = await listLeases(req.query)
  res.json({ data: leases, total: leases.length })
})

rentalRouter.post('/leases', requirePermission(permissions.LEASE_CREATE), validateBody({ required: ['tenantId', 'unitId', 'startDate', 'endDate', 'rentAmount'], positive: ['rentAmount'], nonNegative: ['securityDeposit'], dates: ['startDate', 'endDate'] }), async (req, res) => {
  const lease = await createLease(req.body)
  res.status(201).json(lease)
})

rentalRouter.put('/leases/:id', requirePermission(permissions.LEASE_CREATE), validateBody({ required: ['tenantId', 'unitId', 'startDate', 'endDate', 'rentAmount'], positive: ['rentAmount'], nonNegative: ['securityDeposit'], dates: ['startDate', 'endDate'] }), async (req, res) => {
  const lease = await updateLease(req.params.id, req.body)
  if (!lease) return res.status(404).json({ message: 'Lease not found.' })
  return res.json(lease)
})

rentalRouter.delete('/leases/:id', requirePermission(permissions.LEASE_CREATE), async (req, res) => {
  if (!await deleteLease(req.params.id)) return res.status(404).json({ message: 'Lease not found.' })
  return res.status(204).end()
})

rentalRouter.post('/leases/:id/terminate', requirePermission(permissions.LEASE_CREATE), validateBody({ dates: ['moveOutDate'] }), async (req, res) => {
  const lease = await terminateLease(req.params.id, req.body)
  if (!lease) return res.status(404).json({ message: 'Lease not found.' })
  return res.json(lease)
})

rentalRouter.get('/invoices', requirePermission(permissions.RENT_READ), async (req, res) => {
  const invoices = await listInvoices(req.query)
  res.json({ data: invoices, total: invoices.length })
})

rentalRouter.post('/invoices', requirePermission(permissions.RENT_WRITE), validateBody({ required: ['leaseId', 'periodStart', 'periodEnd', 'amountDue', 'dueDate'], positive: ['amountDue'], nonNegative: ['amountPaid'], dates: ['periodStart', 'periodEnd', 'dueDate'] }), async (req, res) => {
  const invoice = await createInvoice(req.body)
  res.status(201).json(invoice)
})

rentalRouter.put('/invoices/:id', requirePermission(permissions.RENT_WRITE), validateBody({ required: ['leaseId', 'periodStart', 'periodEnd', 'amountDue', 'dueDate'], positive: ['amountDue'], nonNegative: ['amountPaid'], dates: ['periodStart', 'periodEnd', 'dueDate'] }), async (req, res) => {
  const invoice = await updateInvoice(req.params.id, req.body)
  if (!invoice) return res.status(404).json({ message: 'Invoice not found.' })
  return res.json(invoice)
})

rentalRouter.delete('/invoices/:id', requirePermission(permissions.RENT_WRITE), async (req, res) => {
  if (!await deleteInvoice(req.params.id)) return res.status(404).json({ message: 'Invoice not found.' })
  return res.status(204).end()
})

rentalRouter.get('/payments', requirePermission(permissions.PAYMENT_READ), async (req, res) => {
  const payments = await listPayments(req.query)
  res.json({ data: payments, total: payments.length })
})

rentalRouter.post('/payments', requirePermission(permissions.PAYMENT_WRITE), validateBody({ required: ['amount', 'channel'], positive: ['amount'], dates: ['paidAt'] }), async (req, res) => {
  const result = await recordPayment(req.body, req.user?.id)
  res.status(201).json(result)
})

rentalRouter.put('/payments/:id', requirePermission(permissions.PAYMENT_WRITE), validateBody({ required: ['amount', 'channel'], positive: ['amount'], dates: ['paidAt'] }), async (req, res) => {
  const payment = await updatePayment(req.params.id, req.body, req.user?.id)
  if (!payment) return res.status(404).json({ message: 'Payment not found.' })
  return res.json(payment)
})

rentalRouter.delete('/payments/:id', requirePermission(permissions.PAYMENT_WRITE), async (req, res) => {
  if (!await deletePayment(req.params.id)) return res.status(404).json({ message: 'Payment not found.' })
  return res.status(204).end()
})
