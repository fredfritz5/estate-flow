import { Router } from 'express'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import { validateBody } from '../middleware/validate.js'
import { permissions } from '../security/permissions.js'
import {
  createOwner,
  deleteOwner,
  findOwnerById,
  listOwners,
  updateOwner,
} from '../repositories/owner.repository.js'

export const ownersRouter = Router()
ownersRouter.use(requireAuth)

ownersRouter.get('/', requirePermission(permissions.OWNER_READ), async (req, res) => {
  const owners = await listOwners()
  res.json({ data: owners, total: owners.length })
})

ownersRouter.get('/:id', requirePermission(permissions.OWNER_READ), async (req, res) => {
  const owner = await findOwnerById(req.params.id)
  if (!owner) return res.status(404).json({ message: 'Owner not found.' })
  return res.json(owner)
})

ownersRouter.post('/', requirePermission(permissions.OWNER_WRITE), validateBody({ required: ['fullName'], nonNegative: ['managementFeeValue'] }), async (req, res) => {
  const owner = await createOwner(req.body)
  res.status(201).json(owner)
})

ownersRouter.put('/:id', requirePermission(permissions.OWNER_WRITE), validateBody({ required: ['fullName'], nonNegative: ['managementFeeValue'] }), async (req, res) => {
  const owner = await updateOwner(req.params.id, req.body)
  if (!owner) return res.status(404).json({ message: 'Owner not found.' })
  return res.json(owner)
})

ownersRouter.delete('/:id', requirePermission(permissions.OWNER_WRITE), async (req, res) => {
  if (!await deleteOwner(req.params.id)) return res.status(404).json({ message: 'Owner not found.' })
  return res.status(204).end()
})
