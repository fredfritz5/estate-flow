import { Router } from 'express'
import { requireAuth, requirePlatformAdmin } from '../middleware/auth.js'
import { listOrganizationsForPlatform } from '../repositories/organization.repository.js'

export const platformRouter = Router()
platformRouter.use(requireAuth, requirePlatformAdmin)

platformRouter.get('/organizations', async (req, res) => {
  const organizations = await listOrganizationsForPlatform()
  res.json({ data: organizations, total: organizations.length })
})
