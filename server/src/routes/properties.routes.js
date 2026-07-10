import { Router } from 'express'
import { requireAuth, requirePermission, resolveOrgScope } from '../middleware/auth.js'
import { validateBody } from '../middleware/validate.js'
import { permissions } from '../security/permissions.js'
import {
  createProperty,
  deleteProperty,
  findPropertyById,
  listProperties,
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

propertiesRouter.post('/', requirePermission(permissions.PROPERTY_CREATE), validateBody({ required: ['category', 'status'], nonNegative: ['sizeSqm'] }), async (req, res) => {
  const property = await createProperty(resolveOrgScope(req), {
    ...req.body,
    id: req.body.id || `property-${crypto.randomUUID()}`,
  })
  res.status(201).json(property)
})

propertiesRouter.put('/:id', requirePermission(permissions.PROPERTY_UPDATE), validateBody({ required: ['category', 'status'], nonNegative: ['sizeSqm'] }), async (req, res) => {
  const property = await updateProperty(resolveOrgScope(req), req.params.id, req.body)
  if (!property) return res.status(404).json({ message: 'Property not found.' })
  return res.json(property)
})

propertiesRouter.delete('/:id', requirePermission(permissions.DATA_DELETE), async (req, res) => {
  if (!await deleteProperty(resolveOrgScope(req), req.params.id)) {
    return res.status(404).json({ message: 'Property not found.' })
  }
  return res.status(204).end()
})
