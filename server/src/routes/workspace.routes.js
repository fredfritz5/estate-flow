import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import {
  createWorkspaceRecord,
  deleteWorkspaceRecord,
  listWorkspaceRecords,
  updateWorkspaceRecord,
} from '../repositories/workspace.repository.js'

const allowedModules = new Set([
  'units', 'tenants', 'owners', 'leases', 'sales', 'invoices', 'payments',
  'accounting', 'maintenance', 'documents', 'reports', 'settings',
])

export const workspaceRouter = Router()
workspaceRouter.use(requireAuth)

function validateModule(req, res, next) {
  if (!allowedModules.has(req.params.moduleName)) {
    return res.status(404).json({ message: `Unknown workspace module: ${req.params.moduleName}` })
  }
  return next()
}

workspaceRouter.use('/:moduleName', validateModule)

workspaceRouter.get('/:moduleName', async (req, res) => {
  const records = await listWorkspaceRecords(req.params.moduleName)
  res.json({ data: records, total: records.length })
})

workspaceRouter.post('/:moduleName', async (req, res) => {
  const record = await createWorkspaceRecord(req.params.moduleName, {
    ...req.body,
    id: req.body.id || crypto.randomUUID(),
  })
  res.status(201).json(record)
})

workspaceRouter.put('/:moduleName/:id', async (req, res) => {
  const record = await updateWorkspaceRecord(req.params.moduleName, req.params.id, req.body)
  if (!record) return res.status(404).json({ message: 'Record not found.' })
  return res.json(record)
})

workspaceRouter.delete('/:moduleName/:id', async (req, res) => {
  if (!await deleteWorkspaceRecord(req.params.moduleName, req.params.id)) {
    return res.status(404).json({ message: 'Record not found.' })
  }
  return res.status(204).end()
})
