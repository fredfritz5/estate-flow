import { Router } from 'express'
import { requireAuth, requirePermission, resolveOrgScope } from '../middleware/auth.js'
import { validateBody } from '../middleware/validate.js'
import { permissions } from '../security/permissions.js'
import {
  createProperty,
  decommissionProperty,
  deleteProperty,
  findPropertyById,
  listProperties,
  reactivateProperty,
  updateProperty,
} from '../repositories/property.repository.js'

export const propertiesRouter = Router()
propertiesRouter.use(requireAuth)

propertiesRouter.get('/', requirePermission(permissions.PROPERTY_READ), async (req, res) => {
  const properties = await listProperties(resolveOrgScope(req))
  res.json({ data: properties, total: properties.length })
})

propertiesRouter.get('/:id', requirePermission(permissions.PROPERTY_READ), async (req, res) => {
  const property = await findPropertyById(resolveOrgScope(req), req.params.id)
  if (!property) return res.status(404).json({ message: 'Property not found.' })
  return res.json(property)
})

propertiesRouter.post('/', requirePermission(permissions.PROPERTY_CREATE), validateBody({ required: ['title', 'category', 'location', 'owner', 'price', 'status'], nonNegative: ['sizeSqm'] }), async (req, res) => {
  const property = await createProperty(resolveOrgScope(req), {
    ...req.body,
    id: req.body.id || `property-${crypto.randomUUID()}`,
  })
  res.status(201).json(property)
})

propertiesRouter.put('/:id', requirePermission(permissions.PROPERTY_UPDATE), validateBody({ required: ['title', 'category', 'location', 'owner', 'price', 'status'], nonNegative: ['sizeSqm'] }), async (req, res) => {
  const property = await updateProperty(resolveOrgScope(req), req.params.id, req.body)
  if (!property) return res.status(404).json({ message: 'Property not found.' })
  return res.json(property)
})

propertiesRouter.patch('/:id/decommission', requirePermission(permissions.PROPERTY_UPDATE), async (req, res) => {
  const property = await decommissionProperty(resolveOrgScope(req), req.params.id)
  if (!property) return res.status(404).json({ message: 'Property not found.' })
  return res.json(property)
})

propertiesRouter.patch('/:id/reactivate', requirePermission(permissions.PROPERTY_UPDATE), async (req, res) => {
  const property = await reactivateProperty(resolveOrgScope(req), req.params.id)
  if (!property) return res.status(404).json({ message: 'Property not found.' })
  return res.json(property)
})

propertiesRouter.delete('/:id', requirePermission(permissions.DATA_DELETE), async (req, res, next) => {
  try {
    if (!await deleteProperty(resolveOrgScope(req), req.params.id)) {
      return res.status(404).json({ message: 'Property not found.' })
    }
    return res.status(204).end()
  } catch (error) {
    // Units cascade-delete with their property, but a unit that has ever had a lease
    // (active or ended - ending a lease only changes its status, it doesn't remove the
    // row) is protected by ON DELETE RESTRICT so that historical tenancy/financial
    // records can never be silently wiped out. That's correct behavior, but the generic
    // "related records" message doesn't tell the user WHY ending the lease didn't help,
    // or that "Decommissioned" is the real path for a property with real history.
    if (error.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(400).json({
        message:
          'This property has units with lease, invoice, or payment history, so it can’t be permanently deleted. Ending a lease keeps that history rather than erasing it. Set the property’s status to “Decommissioned” instead to retire it while keeping its records intact.',
      })
    }
    return next(error)
  }
})
