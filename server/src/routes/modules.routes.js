import { Router } from 'express'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import { validateBody } from '../middleware/validate.js'
import { permissions } from '../security/permissions.js'
import {
  convertReservationToSale,
  createJournalBatch,
  createLedgerTransaction,
  createMaintenanceRequest,
  createReportPreset,
  createSale,
  createSalesLead,
  createSalesReservation,
  deleteLedgerTransaction,
  deleteMaintenanceRequest,
  deleteReportPreset,
  deleteSale,
  deleteSalesLead,
  deleteSalesReservation,
  listJournalBatches,
  listLedgerTransactions,
  listMaintenanceRequests,
  listReportPresets,
  listSales,
  listSalesLeads,
  listSalesReservations,
  updateLedgerTransaction,
  updateMaintenanceRequest,
  updateReportPreset,
  updateSale,
  updateSalesLead,
  updateSalesReservation,
} from '../repositories/modules.repository.js'

function crudRouter({ create, list, remove, update, readPermission, writePermission, validate }) {
  const router = Router()
  router.use(requireAuth)
  router.get('/', requirePermission(readPermission), async (req, res) => {
    const data = await list()
    res.json({ data, total: data.length })
  })
  router.post('/', requirePermission(writePermission), validate || ((req, res, next) => next()), async (req, res) => {
    const record = await create(req.body, req.user?.id)
    res.status(201).json(record)
  })
  router.put('/:id', requirePermission(writePermission), validate || ((req, res, next) => next()), async (req, res) => {
    const record = await update(req.params.id, req.body, req.user?.id)
    if (!record) return res.status(404).json({ message: 'Record not found.' })
    return res.json(record)
  })
  router.delete('/:id', requirePermission(writePermission), async (req, res) => {
    if (!await remove(req.params.id)) return res.status(404).json({ message: 'Record not found.' })
    return res.status(204).end()
  })
  return router
}

export const salesRouter = crudRouter({
  create: createSalesLead,
  list: listSalesLeads,
  remove: deleteSalesLead,
  update: updateSalesLead,
  readPermission: permissions.SALES_READ,
  writePermission: permissions.SALES_WRITE,
  validate: validateBody({ required: ['fullName', 'phone'], nonNegative: ['budget'] }),
})

salesRouter.get('/leads', requirePermission(permissions.SALES_READ), async (req, res) => {
  const data = await listSalesLeads()
  res.json({ data, total: data.length })
})
salesRouter.get('/reservations', requirePermission(permissions.SALES_READ), async (req, res) => {
  const data = await listSalesReservations()
  res.json({ data, total: data.length })
})
salesRouter.post('/reservations', requirePermission(permissions.SALES_WRITE), validateBody({ required: ['unitId', 'reservedUntil'], nonNegative: ['reservationAmount'], dates: ['reservedUntil'] }), async (req, res) => {
  res.status(201).json(await createSalesReservation(req.body, req.user?.id))
})
salesRouter.put('/reservations/:id', requirePermission(permissions.SALES_WRITE), validateBody({ required: ['unitId', 'reservedUntil'], nonNegative: ['reservationAmount'], dates: ['reservedUntil'] }), async (req, res) => {
  const record = await updateSalesReservation(req.params.id, req.body)
  if (!record) return res.status(404).json({ message: 'Reservation not found.' })
  return res.json(record)
})
salesRouter.delete('/reservations/:id', requirePermission(permissions.SALES_WRITE), async (req, res) => {
  if (!await deleteSalesReservation(req.params.id)) return res.status(404).json({ message: 'Reservation not found.' })
  return res.status(204).end()
})
salesRouter.post('/reservations/:id/convert', requirePermission(permissions.SALES_WRITE), validateBody({ positive: ['saleAmount', 'amount'] }), async (req, res) => {
  const record = await convertReservationToSale(req.params.id, req.body)
  if (!record) return res.status(404).json({ message: 'Reservation not found.' })
  return res.status(201).json(record)
})
salesRouter.get('/transactions', requirePermission(permissions.SALES_READ), async (req, res) => {
  const data = await listSales()
  res.json({ data, total: data.length })
})
salesRouter.post('/transactions', requirePermission(permissions.SALES_WRITE), validateBody({ required: ['unitId', 'buyerName', 'saleAmount'], positive: ['saleAmount'], nonNegative: ['commissionAmount'] }), async (req, res) => {
  res.status(201).json(await createSale(req.body))
})
salesRouter.put('/transactions/:id', requirePermission(permissions.SALES_WRITE), validateBody({ required: ['buyerName', 'saleAmount'], positive: ['saleAmount'], nonNegative: ['commissionAmount'] }), async (req, res) => {
  const record = await updateSale(req.params.id, req.body)
  if (!record) return res.status(404).json({ message: 'Sale not found.' })
  return res.json(record)
})
salesRouter.delete('/transactions/:id', requirePermission(permissions.SALES_WRITE), async (req, res) => {
  if (!await deleteSale(req.params.id)) return res.status(404).json({ message: 'Sale not found.' })
  return res.status(204).end()
})

export const accountingRouter = crudRouter({
  create: createLedgerTransaction,
  list: listLedgerTransactions,
  remove: deleteLedgerTransaction,
  update: updateLedgerTransaction,
  readPermission: permissions.ACCOUNTING_READ,
  writePermission: permissions.ACCOUNTING_WRITE,
  validate: validateBody({ required: ['entryDate', 'accountCode', 'sourceType', 'memo'], nonNegative: ['debitAmount', 'creditAmount'], dates: ['entryDate'] }),
})

accountingRouter.get('/transactions', requirePermission(permissions.ACCOUNTING_READ), async (req, res) => {
  const data = await listLedgerTransactions()
  res.json({ data, total: data.length })
})
accountingRouter.get('/journal-entries', requirePermission(permissions.ACCOUNTING_READ), async (req, res) => {
  const data = await listJournalBatches()
  res.json({ data, total: data.length })
})
accountingRouter.post('/journal-entries', requirePermission(permissions.ACCOUNTING_WRITE), validateBody({ required: ['entryDate', 'memo'], dates: ['entryDate'] }), async (req, res) => {
  res.status(201).json(await createJournalBatch(req.body, req.user?.id))
})

export const maintenanceRouter = crudRouter({
  create: createMaintenanceRequest,
  list: listMaintenanceRequests,
  remove: deleteMaintenanceRequest,
  update: updateMaintenanceRequest,
  readPermission: permissions.MAINTENANCE_READ,
  writePermission: permissions.MAINTENANCE_WRITE,
  validate: validateBody({ required: ['unitId', 'category', 'description'] }),
})

export const reportsRouter = crudRouter({
  create: createReportPreset,
  list: listReportPresets,
  remove: deleteReportPreset,
  update: updateReportPreset,
  readPermission: permissions.REPORT_READ,
  writePermission: permissions.REPORT_WRITE,
  validate: validateBody({ required: ['reportType', 'periodStart', 'periodEnd'], dates: ['periodStart', 'periodEnd'] }),
})
