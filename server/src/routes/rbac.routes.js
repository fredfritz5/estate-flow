import { Router } from 'express'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import { permissions, rolePermissions, roles } from '../security/permissions.js'

export const rbacRouter = Router()

rbacRouter.get('/matrix', requireAuth, requirePermission(permissions.ROLE_MANAGE), (req, res) => {
  res.json({
    roles: Object.values(roles),
    permissions: Object.values(permissions),
    rolePermissions,
  })
})
