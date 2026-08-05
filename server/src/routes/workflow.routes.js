import { Router } from 'express'
import { requireAuth, requirePermission, resolveOrgScope } from '../middleware/auth.js'
import { validateBody } from '../middleware/validate.js'
import { permissions } from '../security/permissions.js'
import { getCollectionSummaryByChargeType, listCollectionsStatus } from '../repositories/reminder.repository.js'
import { listUnitBillingLedger } from '../repositories/billing.repository.js'
import { createTrigger, deleteTrigger, listTriggers, reorderTriggers, updateTrigger } from '../repositories/automation.repository.js'
import { runReminderSweepForAllOrganizations, runReminderSweepForOrganization } from '../services/smsReminder.service.js'
import {
  createNotification,
  createOwnerPayout,
  createVendor,
  createVendorBill,
  createVendorPayment,
  createWorkOrderQuote,
  deleteVendor,
  deleteWorkOrderQuote,
  createWorkOrder,
  generateOwnerStatement,
  generateReport,
  getOwnerPayoutSnapshot,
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
  sendManualNotification,
  updateVendor,
  updateWorkOrder,
  updateWorkOrderQuote,
} from '../repositories/workflow.repository.js'

export const workflowRouter = Router()
workflowRouter.use(requireAuth)

workflowRouter.get('/owners/statements', requirePermission(permissions.OWNER_READ), async (req, res) => {
  const data = await listOwnerStatements(resolveOrgScope(req), req.query)
  res.json({ data, total: data.length })
})

workflowRouter.post('/owners/statements/generate', requirePermission(permissions.OWNER_WRITE), validateBody({ required: ['ownerId'], dates: ['periodStart', 'periodEnd'] }), async (req, res) => {
  const statement = await generateOwnerStatement(resolveOrgScope(req), req.body, req.user?.id)
  if (!statement) return res.status(404).json({ message: 'Owner not found.' })
  return res.status(201).json(statement)
})

workflowRouter.get('/owners/payout-snapshot', requirePermission(permissions.OWNER_READ), async (req, res) => {
  const data = await getOwnerPayoutSnapshot(resolveOrgScope(req), { periodStart: req.query.periodStart, periodEnd: req.query.periodEnd })
  res.json({ data })
})

workflowRouter.get('/owners/payouts', requirePermission(permissions.OWNER_READ), async (req, res) => {
  const data = await listOwnerPayouts(resolveOrgScope(req), req.query)
  res.json({ data, total: data.length })
})

workflowRouter.post('/owners/payouts', requirePermission(permissions.OWNER_WRITE), validateBody({ required: ['ownerId', 'statementId', 'amount', 'payoutDate'], positive: ['amount'], dates: ['payoutDate'] }), async (req, res) => {
  res.status(201).json(await createOwnerPayout(resolveOrgScope(req), req.body, req.user?.id))
})

workflowRouter.get('/maintenance/vendors', requirePermission(permissions.MAINTENANCE_READ), async (req, res) => {
  const data = await listVendors(resolveOrgScope(req))
  res.json({ data, total: data.length })
})

workflowRouter.post('/maintenance/vendors', requirePermission(permissions.MAINTENANCE_WRITE), validateBody({ required: ['name', 'serviceCategory'], nonNegative: ['performanceRating'] }), async (req, res) => {
  res.status(201).json(await createVendor(resolveOrgScope(req), req.body))
})

workflowRouter.put('/maintenance/vendors/:id', requirePermission(permissions.MAINTENANCE_WRITE), validateBody({ required: ['name', 'serviceCategory'], nonNegative: ['performanceRating'] }), async (req, res) => {
  const vendor = await updateVendor(resolveOrgScope(req), req.params.id, req.body)
  if (!vendor) return res.status(404).json({ message: 'Vendor not found.' })
  return res.json(vendor)
})

workflowRouter.delete('/maintenance/vendors/:id', requirePermission(permissions.MAINTENANCE_WRITE), async (req, res, next) => {
  try {
    const deleted = await deleteVendor(resolveOrgScope(req), req.params.id)
    if (!deleted) return res.status(404).json({ message: 'Vendor not found.' })
    return res.status(204).end()
  } catch (error) {
    // Same "keep history, don't erase it" pattern already used for units/properties -
    // a friendlier message than the generic error handler's for the FK-blocked case.
    if (error.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(400).json({
        message: 'This vendor has work order or bill history on file, so it can’t be permanently deleted. Set the vendor to inactive instead to retire it while keeping its records intact.',
      })
    }
    return next(error)
  }
})

workflowRouter.get('/maintenance/quotes', requirePermission(permissions.MAINTENANCE_READ), async (req, res) => {
  const data = await listWorkOrderQuotes(resolveOrgScope(req))
  res.json({ data, total: data.length })
})

workflowRouter.post('/maintenance/quotes', requirePermission(permissions.MAINTENANCE_WRITE), validateBody({ required: ['maintenanceRequestId', 'vendorId', 'amount', 'submittedAt'], positive: ['amount'], dates: ['submittedAt', 'validUntil'] }), async (req, res) => {
  res.status(201).json(await createWorkOrderQuote(resolveOrgScope(req), req.body, req.user?.id))
})

workflowRouter.put('/maintenance/quotes/:id', requirePermission(permissions.MAINTENANCE_WRITE), validateBody({ required: ['maintenanceRequestId', 'vendorId', 'amount', 'submittedAt', 'status'], positive: ['amount'], dates: ['submittedAt', 'validUntil'], enums: { status: ['Submitted', 'Approved', 'Rejected'] } }), async (req, res) => {
  const quote = await updateWorkOrderQuote(resolveOrgScope(req), req.params.id, req.body, req.user?.id)
  if (!quote) return res.status(404).json({ message: 'Quote not found.' })
  return res.json(quote)
})

workflowRouter.delete('/maintenance/quotes/:id', requirePermission(permissions.DATA_DELETE), async (req, res) => {
  if (!await deleteWorkOrderQuote(resolveOrgScope(req), req.params.id)) return res.status(404).json({ message: 'Quote not found.' })
  return res.status(204).end()
})

workflowRouter.get('/maintenance/work-orders', requirePermission(permissions.MAINTENANCE_READ), async (req, res) => {
  const data = await listWorkOrders(resolveOrgScope(req))
  res.json({ data, total: data.length })
})

workflowRouter.post('/maintenance/work-orders', requirePermission(permissions.MAINTENANCE_WRITE), validateBody({ required: ['maintenanceRequestId'], nonNegative: ['costAmount'], dates: ['scheduledFor', 'completedAt'] }), async (req, res) => {
  res.status(201).json(await createWorkOrder(resolveOrgScope(req), req.body))
})

workflowRouter.put('/maintenance/work-orders/:id', requirePermission(permissions.MAINTENANCE_WRITE), validateBody({ nonNegative: ['costAmount'], dates: ['scheduledFor', 'completedAt'] }), async (req, res) => {
  const workOrder = await updateWorkOrder(resolveOrgScope(req), req.params.id, req.body)
  if (!workOrder) return res.status(404).json({ message: 'Work order not found.' })
  return res.json(workOrder)
})

workflowRouter.patch('/maintenance/work-orders/:id/assign', requirePermission(permissions.MAINTENANCE_WRITE), async (req, res) => {
  const workOrder = await updateWorkOrder(resolveOrgScope(req), req.params.id, { ...req.body, status: 'Assigned' })
  if (!workOrder) return res.status(404).json({ message: 'Work order not found.' })
  return res.json(workOrder)
})

workflowRouter.get('/maintenance/vendor-bills', requirePermission(permissions.MAINTENANCE_READ), async (req, res) => {
  const data = await listVendorBills(resolveOrgScope(req))
  res.json({ data, total: data.length })
})

workflowRouter.post('/maintenance/vendor-bills', requirePermission(permissions.MAINTENANCE_WRITE), validateBody({ required: ['workOrderId', 'invoiceNumber', 'invoiceDate', 'amount'], positive: ['amount'], dates: ['invoiceDate', 'dueDate'] }), async (req, res) => {
  res.status(201).json(await createVendorBill(resolveOrgScope(req), req.body, req.user?.id))
})

workflowRouter.get('/maintenance/vendor-payments', requirePermission(permissions.MAINTENANCE_READ), async (req, res) => {
  const data = await listVendorPayments(resolveOrgScope(req))
  res.json({ data, total: data.length })
})

workflowRouter.post('/maintenance/vendor-payments', requirePermission(permissions.MAINTENANCE_WRITE), validateBody({ required: ['vendorBillId', 'amount', 'channel'], positive: ['amount'], dates: ['paidAt'] }), async (req, res) => {
  res.status(201).json(await createVendorPayment(resolveOrgScope(req), req.body, req.user?.id))
})

workflowRouter.get('/sales/workflow', requirePermission(permissions.SALES_READ), async (req, res) => {
  res.json(await listSalesWorkflow(resolveOrgScope(req)))
})

workflowRouter.get('/accounting/trial-balance', requirePermission(permissions.ACCOUNTING_READ), async (req, res) => {
  res.json(await getTrialBalance(resolveOrgScope(req)))
})

workflowRouter.post('/reports/generate', requirePermission(permissions.REPORT_READ), validateBody({ required: ['reportType'], dates: ['periodStart', 'periodEnd'] }), async (req, res) => {
  res.json(await generateReport(resolveOrgScope(req), req.body))
})

workflowRouter.get('/notifications', async (req, res) => {
  const data = await listNotifications(resolveOrgScope(req))
  res.json({ data, total: data.length })
})

workflowRouter.post('/notifications', async (req, res) => {
  res.status(201).json(await createNotification(resolveOrgScope(req), req.body))
})

workflowRouter.post('/notifications/send-manual', requirePermission(permissions.PAYMENT_WRITE), validateBody({ required: ['tenantId', 'channel', 'body'], enums: { channel: ['SMS', 'Email', 'Both'] } }), async (req, res) => {
  res.status(201).json(await sendManualNotification(resolveOrgScope(req), req.body))
})

workflowRouter.get('/rent-collection/status', requirePermission(permissions.PAYMENT_READ), async (req, res) => {
  const data = await listCollectionsStatus(resolveOrgScope(req))
  res.json({ data, total: data.length })
})

workflowRouter.get('/rent-collection/summary', requirePermission(permissions.PAYMENT_READ), async (req, res) => {
  const data = await getCollectionSummaryByChargeType(resolveOrgScope(req), { month: req.query.month })
  res.json({ data })
})

workflowRouter.get('/billing/ledger', requirePermission(permissions.PAYMENT_READ), async (req, res) => {
  const data = await listUnitBillingLedger(resolveOrgScope(req))
  res.json({ data, total: data.length })
})

workflowRouter.get('/automation/triggers', requirePermission(permissions.PAYMENT_READ), async (req, res) => {
  const data = await listTriggers(resolveOrgScope(req))
  res.json({ data, total: data.length })
})

workflowRouter.post('/automation/triggers', requirePermission(permissions.PAYMENT_WRITE), validateBody({ required: ['label'] }), async (req, res) => {
  res.status(201).json(await createTrigger(resolveOrgScope(req), req.body))
})

workflowRouter.put('/automation/triggers/reorder', requirePermission(permissions.PAYMENT_WRITE), async (req, res) => {
  const orderedIds = Array.isArray(req.body.orderedIds) ? req.body.orderedIds : []
  if (!orderedIds.length) return res.status(400).json({ message: 'orderedIds is required.' })
  const data = await reorderTriggers(resolveOrgScope(req), orderedIds)
  res.json({ data, total: data.length })
})

workflowRouter.put('/automation/triggers/:id', requirePermission(permissions.PAYMENT_WRITE), validateBody({ required: ['label'] }), async (req, res) => {
  const trigger = await updateTrigger(resolveOrgScope(req), req.params.id, req.body)
  if (!trigger) return res.status(404).json({ message: 'Reminder point not found.' })
  return res.json(trigger)
})

workflowRouter.delete('/automation/triggers/:id', requirePermission(permissions.PAYMENT_WRITE), async (req, res) => {
  const deleted = await deleteTrigger(resolveOrgScope(req), req.params.id)
  if (!deleted) return res.status(404).json({ message: 'Reminder point not found.' })
  return res.status(204).end()
})

// Manual "run now" trigger for the SMS reminder sweep, gated to Super Administrators so QA
// doesn't have to wait on the daily cron. A platform admin with no organization scope runs
// the sweep across every organization; anyone else always runs it for their own org only.
workflowRouter.post('/reminders/run', requirePermission(permissions.ROLE_MANAGE), async (req, res) => {
  const organizationId = resolveOrgScope(req)
  const result = organizationId === null
    ? await runReminderSweepForAllOrganizations()
    : await runReminderSweepForOrganization(organizationId, { force: true })
  res.json({ data: result })
})
