import { Router } from 'express'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import { validateBody } from '../middleware/validate.js'
import { permissions } from '../security/permissions.js'
import {
  createNotification,
  createOwnerPayout,
  createVendor,
  createVendorBill,
  createVendorPayment,
  createWorkOrderQuote,
  deleteWorkOrderQuote,
  createWorkOrder,
  generateOwnerStatement,
  generateReport,
  getTrialBalance,
  listNotifications,
  listOwnerPayouts,
  listOwnerStatements,
  listSalesWorkflow,
  listVendors,
  listVendorBills,
  listVendorPayments,
  listWorkOrderQuotes,
  listWorkOrders,
  updateWorkOrder,
  updateWorkOrderQuote,
} from '../repositories/workflow.repository.js'

export const workflowRouter = Router()
workflowRouter.use(requireAuth)

workflowRouter.get('/owners/statements', requirePermission(permissions.OWNER_READ), async (req, res) => {
  const data = await listOwnerStatements(req.query)
  res.json({ data, total: data.length })
})

workflowRouter.post('/owners/statements/generate', requirePermission(permissions.OWNER_WRITE), validateBody({ required: ['ownerId'], dates: ['periodStart', 'periodEnd'] }), async (req, res) => {
  const statement = await generateOwnerStatement(req.body, req.user?.id)
  if (!statement) return res.status(404).json({ message: 'Owner not found.' })
  return res.status(201).json(statement)
})

workflowRouter.get('/owners/payouts', requirePermission(permissions.OWNER_READ), async (req, res) => {
  const data = await listOwnerPayouts(req.query)
  res.json({ data, total: data.length })
})

workflowRouter.post('/owners/payouts', requirePermission(permissions.OWNER_WRITE), validateBody({ required: ['ownerId', 'statementId', 'amount', 'payoutDate'], positive: ['amount'], dates: ['payoutDate'] }), async (req, res) => {
  res.status(201).json(await createOwnerPayout(req.body, req.user?.id))
})

workflowRouter.get('/maintenance/vendors', requirePermission(permissions.MAINTENANCE_READ), async (req, res) => {
  const data = await listVendors()
  res.json({ data, total: data.length })
})

workflowRouter.post('/maintenance/vendors', requirePermission(permissions.MAINTENANCE_WRITE), validateBody({ required: ['name', 'serviceCategory'], nonNegative: ['performanceRating'] }), async (req, res) => {
  res.status(201).json(await createVendor(req.body))
})

workflowRouter.get('/maintenance/quotes', requirePermission(permissions.MAINTENANCE_READ), async (req, res) => {
  const data = await listWorkOrderQuotes()
  res.json({ data, total: data.length })
})

workflowRouter.post('/maintenance/quotes', requirePermission(permissions.MAINTENANCE_WRITE), validateBody({ required: ['maintenanceRequestId', 'vendorId', 'amount', 'submittedAt'], positive: ['amount'], dates: ['submittedAt', 'validUntil'] }), async (req, res) => {
  res.status(201).json(await createWorkOrderQuote(req.body, req.user?.id))
})

workflowRouter.put('/maintenance/quotes/:id', requirePermission(permissions.MAINTENANCE_WRITE), validateBody({ required: ['maintenanceRequestId', 'vendorId', 'amount', 'submittedAt', 'status'], positive: ['amount'], dates: ['submittedAt', 'validUntil'], enums: { status: ['Submitted', 'Approved', 'Rejected'] } }), async (req, res) => {
  const quote = await updateWorkOrderQuote(req.params.id, req.body, req.user?.id)
  if (!quote) return res.status(404).json({ message: 'Quote not found.' })
  return res.json(quote)
})

workflowRouter.delete('/maintenance/quotes/:id', requirePermission(permissions.MAINTENANCE_WRITE), async (req, res) => {
  if (!await deleteWorkOrderQuote(req.params.id)) return res.status(404).json({ message: 'Quote not found.' })
  return res.status(204).end()
})

workflowRouter.get('/maintenance/work-orders', requirePermission(permissions.MAINTENANCE_READ), async (req, res) => {
  const data = await listWorkOrders()
  res.json({ data, total: data.length })
})

workflowRouter.post('/maintenance/work-orders', requirePermission(permissions.MAINTENANCE_WRITE), validateBody({ required: ['maintenanceRequestId'], nonNegative: ['costAmount'], dates: ['scheduledFor', 'completedAt'] }), async (req, res) => {
  res.status(201).json(await createWorkOrder(req.body))
})

workflowRouter.put('/maintenance/work-orders/:id', requirePermission(permissions.MAINTENANCE_WRITE), validateBody({ nonNegative: ['costAmount'], dates: ['scheduledFor', 'completedAt'] }), async (req, res) => {
  const workOrder = await updateWorkOrder(req.params.id, req.body)
  if (!workOrder) return res.status(404).json({ message: 'Work order not found.' })
  return res.json(workOrder)
})

workflowRouter.patch('/maintenance/work-orders/:id/assign', requirePermission(permissions.MAINTENANCE_WRITE), async (req, res) => {
  const workOrder = await updateWorkOrder(req.params.id, { ...req.body, status: 'Assigned' })
  if (!workOrder) return res.status(404).json({ message: 'Work order not found.' })
  return res.json(workOrder)
})

workflowRouter.get('/maintenance/vendor-bills', requirePermission(permissions.MAINTENANCE_READ), async (req, res) => {
  const data = await listVendorBills()
  res.json({ data, total: data.length })
})

workflowRouter.post('/maintenance/vendor-bills', requirePermission(permissions.MAINTENANCE_WRITE), validateBody({ required: ['workOrderId', 'invoiceNumber', 'invoiceDate', 'amount'], positive: ['amount'], dates: ['invoiceDate', 'dueDate'] }), async (req, res) => {
  res.status(201).json(await createVendorBill(req.body, req.user?.id))
})

workflowRouter.get('/maintenance/vendor-payments', requirePermission(permissions.MAINTENANCE_READ), async (req, res) => {
  const data = await listVendorPayments()
  res.json({ data, total: data.length })
})

workflowRouter.post('/maintenance/vendor-payments', requirePermission(permissions.MAINTENANCE_WRITE), validateBody({ required: ['vendorBillId', 'amount', 'channel'], positive: ['amount'], dates: ['paidAt'] }), async (req, res) => {
  res.status(201).json(await createVendorPayment(req.body, req.user?.id))
})

workflowRouter.get('/sales/workflow', requirePermission(permissions.SALES_READ), async (req, res) => {
  res.json(await listSalesWorkflow())
})

workflowRouter.get('/accounting/trial-balance', requirePermission(permissions.ACCOUNTING_READ), async (req, res) => {
  res.json(await getTrialBalance())
})

workflowRouter.post('/reports/generate', requirePermission(permissions.REPORT_READ), validateBody({ required: ['reportType'], dates: ['periodStart', 'periodEnd'] }), async (req, res) => {
  res.json(await generateReport(req.body))
})

workflowRouter.get('/notifications', async (req, res) => {
  const data = await listNotifications()
  res.json({ data, total: data.length })
})

workflowRouter.post('/notifications', async (req, res) => {
  res.status(201).json(await createNotification(req.body))
})
