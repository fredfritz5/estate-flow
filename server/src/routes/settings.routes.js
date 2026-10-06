import { Router } from 'express'
import { requireAuth, requirePermission, resolveOrgScope } from '../middleware/auth.js'
import { permissions } from '../security/permissions.js'
import {
  inviteUser,
  getSettingsOverview,
  listIntegrations,
  listAuditLogs,
  listNotificationTemplates,
  listRoles,
  listSystemSettings,
  listUsers,
  sendTestSms,
  upsertIntegration,
  upsertNotificationTemplate,
  upsertSystemSettings,
} from '../repositories/settings.repository.js'

export const settingsRouter = Router()
settingsRouter.use(requireAuth, requirePermission(permissions.ROLE_MANAGE))

settingsRouter.get('/overview', async (req, res) => {
  res.json(await getSettingsOverview(resolveOrgScope(req)))
})

settingsRouter.get('/audit-logs', async (req, res) => {
  const logs = await listAuditLogs(resolveOrgScope(req), req.query)
  res.json({ data: logs, total: logs.length })
})

settingsRouter.get('/system-settings', async (req, res) => {
  const settings = await listSystemSettings(resolveOrgScope(req), req.query.group)
  res.json({ data: settings, total: settings.length })
})

settingsRouter.put('/system-settings', async (req, res) => {
  const settings = Array.isArray(req.body.settings) ? req.body.settings : []
  if (!settings.length) return res.status(400).json({ message: 'At least one setting is required.' })
  const saved = await upsertSystemSettings(resolveOrgScope(req), settings, req.user?.id)
  res.json({ data: saved, total: saved.length })
})

settingsRouter.get('/notification-templates', async (req, res) => {
  const templates = await listNotificationTemplates(resolveOrgScope(req))
  res.json({ data: templates, total: templates.length })
})

settingsRouter.post('/notification-templates', async (req, res) => {
  const template = await upsertNotificationTemplate(resolveOrgScope(req), req.body, req.user?.id)
  res.status(201).json(template)
})

settingsRouter.get('/integrations', async (req, res) => {
  const integrations = await listIntegrations(resolveOrgScope(req))
  res.json({ data: integrations, total: integrations.length })
})

settingsRouter.post('/integrations', async (req, res) => {
  const integration = await upsertIntegration(resolveOrgScope(req), req.body, req.user?.id)
  res.status(201).json(integration)
})

settingsRouter.post('/integrations/sms/test', async (req, res) => {
  if (!req.body.phoneNumber) return res.status(400).json({ message: 'A phone number is required.' })
  const result = await sendTestSms(resolveOrgScope(req), req.body.phoneNumber)
  if (result.status !== 'Sent') return res.status(422).json({ ...result, message: result.error || 'Test SMS could not be sent.' })
  return res.json(result)
})

settingsRouter.get('/roles', async (req, res) => {
  const roles = await listRoles(resolveOrgScope(req))
  res.json({ data: roles, total: roles.length })
})

settingsRouter.get('/users', async (req, res) => {
  const users = await listUsers(resolveOrgScope(req))
  res.json({ data: users, total: users.length })
})

// Replaces the old "admin types a temporary password" flow - organization and inviter
// identity both come from the authenticated admin's own session, never from the request body.
settingsRouter.post('/users/invite', async (req, res) => {
  if (!req.body.fullName || !req.body.email) {
    return res.status(400).json({ message: 'Full name and email are required.' })
  }
  const user = await inviteUser(resolveOrgScope(req), req.body, {
    name: req.user.name,
    organizationName: req.user.organizationName,
  })
  res.status(201).json(user)
})
