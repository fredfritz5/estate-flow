import { Router } from 'express'
import { requireAuth, requirePermission } from '../middleware/auth.js'
import { permissions } from '../security/permissions.js'
import {
  createUser,
  getSettingsOverview,
  listIntegrations,
  listAuditLogs,
  listNotificationTemplates,
  listRoles,
  listSystemSettings,
  listUsers,
  upsertIntegration,
  upsertNotificationTemplate,
  upsertSystemSettings,
} from '../repositories/settings.repository.js'

export const settingsRouter = Router()
settingsRouter.use(requireAuth, requirePermission(permissions.ROLE_MANAGE))

settingsRouter.get('/overview', async (req, res) => {
  res.json(await getSettingsOverview())
})

settingsRouter.get('/audit-logs', async (req, res) => {
  const logs = await listAuditLogs(req.query)
  res.json({ data: logs, total: logs.length })
})

settingsRouter.get('/system-settings', async (req, res) => {
  const settings = await listSystemSettings(req.query.group)
  res.json({ data: settings, total: settings.length })
})

settingsRouter.put('/system-settings', async (req, res) => {
  const settings = Array.isArray(req.body.settings) ? req.body.settings : []
  if (!settings.length) return res.status(400).json({ message: 'At least one setting is required.' })
  const saved = await upsertSystemSettings(settings, req.user?.id)
  res.json({ data: saved, total: saved.length })
})

settingsRouter.get('/notification-templates', async (req, res) => {
  const templates = await listNotificationTemplates()
  res.json({ data: templates, total: templates.length })
})

settingsRouter.post('/notification-templates', async (req, res) => {
  const template = await upsertNotificationTemplate(req.body, req.user?.id)
  res.status(201).json(template)
})

settingsRouter.get('/integrations', async (req, res) => {
  const integrations = await listIntegrations()
  res.json({ data: integrations, total: integrations.length })
})

settingsRouter.post('/integrations', async (req, res) => {
  const integration = await upsertIntegration(req.body, req.user?.id)
  res.status(201).json(integration)
})

settingsRouter.get('/roles', async (req, res) => {
  const roles = await listRoles()
  res.json({ data: roles, total: roles.length })
})

settingsRouter.get('/users', async (req, res) => {
  const users = await listUsers()
  res.json({ data: users, total: users.length })
})

settingsRouter.post('/users', async (req, res) => {
  if (!req.body.fullName || !req.body.email) {
    return res.status(400).json({ message: 'Full name and email are required.' })
  }
  const user = await createUser(req.body)
  res.status(201).json(user)
})
