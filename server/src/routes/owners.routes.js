import { Router } from 'express'
import { requireAuth, requirePermission, resolveOrgScope } from '../middleware/auth.js'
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
// The Owners module (as opposed to owner statements/payouts under /workflows, which stay on
// OWNER_READ/OWNER_WRITE for Property Manager and Property Owner) is restricted to Super
// Administrator only, since a rental company with a single owner has no use for it.
ownersRouter.use(requireAuth, requirePermission(permissions.OWNER_MANAGE))

ownersRouter.get('/', async (req, res) => {
  const owners = await listOwners(resolveOrgScope(req))
  res.json({ data: owners, total: owners.length })
})

ownersRouter.get('/:id', async (req, res) => {
  const owner = await findOwnerById(resolveOrgScope(req), req.params.id)
  if (!owner) return res.status(404).json({ message: 'Owner not found.' })
  return res.json(owner)
})

ownersRouter.post('/', validateBody({ required: ['fullName'], nonNegative: ['managementFeeValue'] }), async (req, res) => {
  const owner = await createOwner(resolveOrgScope(req), req.body)
  res.status(201).json(owner)
})

ownersRouter.put('/:id', validateBody({ required: ['fullName'], nonNegative: ['managementFeeValue'] }), async (req, res) => {
  const owner = await updateOwner(resolveOrgScope(req), req.params.id, req.body)
  if (!owner) return res.status(404).json({ message: 'Owner not found.' })
  return res.json(owner)
})

ownersRouter.delete('/:id', async (req, res) => {
  if (!await deleteOwner(resolveOrgScope(req), req.params.id)) return res.status(404).json({ message: 'Owner not found.' })
  return res.status(204).end()
})
