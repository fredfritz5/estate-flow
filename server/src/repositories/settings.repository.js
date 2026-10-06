import bcrypt from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import { env } from '../config/env.js'
import { db } from '../config/database.js'
import { sendSms } from '../integrations/advantasms.client.js'
import { sendEmail } from '../integrations/smtp.client.js'
import { getPermissionsForRole } from '../security/permissions.js'
import { createAuthToken } from './authToken.repository.js'

async function loadSmtpCredentials(organizationId) {
  const integrations = await listIntegrations(organizationId)
  const integration = integrations.find((row) => row.providerKey === 'smtp')
  return integration?.isEnabled ? integration.configValues || {} : {}
}

function parseJson(value) {
  if (!value) return null
  if (typeof value === 'object') return value
  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}

function stringifyJson(value) {
  return JSON.stringify(value ?? {})
}

function mapSetting(row) {
  return {
    key: row.setting_key,
    group: row.setting_group,
    value: parseJson(row.setting_value),
    valueType: row.value_type,
    isSensitive: Boolean(row.is_sensitive),
    updatedAt: row.updated_at,
  }
}

function mapTemplate(row) {
  return {
    id: row.id,
    templateKey: row.template_key,
    channel: row.channel,
    subject: row.subject,
    body: row.body,
    isActive: Boolean(row.is_active),
    updatedAt: row.updated_at,
  }
}

function mapIntegration(row) {
  return {
    id: row.id,
    providerKey: row.provider_key,
    providerName: row.provider_name,
    category: row.category,
    status: row.status,
    configValues: parseJson(row.config_values),
    isEnabled: Boolean(row.is_enabled),
    updatedAt: row.updated_at,
  }
}

function mapRole(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    permissions: getPermissionsForRole(row.name),
  }
}

function mapUser(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    roleName: row.role_name,
    status: row.status,
    isActive: Boolean(row.is_active),
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
  }
}

export async function getSettingsOverview(organizationId) {
  const where = organizationId != null ? 'WHERE organization_id = ?' : ''
  const params = organizationId != null ? [organizationId] : []
  const userWhere = organizationId != null ? 'WHERE organization_id = ?' : ''
  const [settings] = await db.execute(`SELECT * FROM system_settings ${where} ORDER BY setting_group, setting_key`, params)
  const [templates] = await db.execute(`SELECT * FROM notification_templates ${where} ORDER BY template_key`, params)
  const [integrations] = await db.execute(`SELECT * FROM integration_settings ${where} ORDER BY category, provider_name`, params)
  const [roles] = await db.execute(`SELECT * FROM roles ${where} ORDER BY name`, params)
  const [users] = await db.execute(
    `SELECT id, full_name, email, phone, role_name, status, is_active, last_login_at, created_at
     FROM users ${userWhere} ORDER BY full_name`,
    params,
  )

  return {
    settings: settings.map(mapSetting),
    notificationTemplates: templates.map(mapTemplate),
    integrations: integrations.map(mapIntegration),
    roles: roles.map(mapRole),
    users: users.map(mapUser),
  }
}

export async function listSystemSettings(organizationId, group) {
  const where = [organizationId != null ? 'organization_id = ?' : null, group ? 'setting_group = ?' : null].filter(Boolean)
  const params = [...(organizationId != null ? [organizationId] : []), ...(group ? [group] : [])]
  const [rows] = await db.execute(
    `SELECT * FROM system_settings ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY setting_group, setting_key`,
    params,
  )
  return rows.map(mapSetting)
}

export async function upsertSystemSettings(organizationId, settings, userId) {
  const saved = []
  for (const setting of settings) {
    await db.execute(
      `INSERT INTO system_settings
        (organization_id, setting_key, setting_group, setting_value, value_type, is_sensitive, updated_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        setting_group = VALUES(setting_group),
        setting_value = VALUES(setting_value),
        value_type = VALUES(value_type),
        is_sensitive = VALUES(is_sensitive),
        updated_by_user_id = VALUES(updated_by_user_id)`,
      [
        organizationId,
        setting.key,
        setting.group,
        stringifyJson(setting.value),
        setting.valueType || 'json',
        setting.isSensitive ? 1 : 0,
        userId || null,
      ],
    )
    saved.push(setting.key)
  }
  return listSystemSettings(organizationId)
}

export async function listNotificationTemplates(organizationId) {
  const where = organizationId != null ? 'WHERE organization_id = ?' : ''
  const params = organizationId != null ? [organizationId] : []
  const [rows] = await db.execute(`SELECT * FROM notification_templates ${where} ORDER BY template_key`, params)
  return rows.map(mapTemplate)
}

export async function upsertNotificationTemplate(organizationId, template, userId) {
  const [result] = await db.execute(
    `INSERT INTO notification_templates
      (organization_id, template_key, channel, subject, body, is_active, updated_by_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
      channel = VALUES(channel),
      subject = VALUES(subject),
      body = VALUES(body),
      is_active = VALUES(is_active),
      updated_by_user_id = VALUES(updated_by_user_id)`,
    [
      organizationId,
      template.templateKey,
      template.channel,
      template.subject || null,
      template.body,
      template.isActive === false ? 0 : 1,
      userId || null,
    ],
  )
  if (result.insertId) return { id: result.insertId, ...template }
  const templates = await listNotificationTemplates(organizationId)
  return templates.find((candidate) => candidate.templateKey === template.templateKey)
}

export async function listIntegrations(organizationId) {
  const where = organizationId != null ? 'WHERE organization_id = ?' : ''
  const params = organizationId != null ? [organizationId] : []
  const [rows] = await db.execute(`SELECT * FROM integration_settings ${where} ORDER BY category, provider_name`, params)
  return rows.map(mapIntegration)
}

export async function upsertIntegration(organizationId, integration, userId) {
  const [result] = await db.execute(
    `INSERT INTO integration_settings
      (organization_id, provider_key, provider_name, category, status, config_values, is_enabled, updated_by_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
      provider_name = VALUES(provider_name),
      category = VALUES(category),
      status = VALUES(status),
      config_values = VALUES(config_values),
      is_enabled = VALUES(is_enabled),
      updated_by_user_id = VALUES(updated_by_user_id)`,
    [
      organizationId,
      integration.providerKey,
      integration.providerName,
      integration.category || 'Other',
      integration.status || 'Pending',
      stringifyJson(integration.configValues || {}),
      integration.isEnabled ? 1 : 0,
      userId || null,
    ],
  )
  if (result.insertId) return { id: result.insertId, ...integration }
  const integrations = await listIntegrations(organizationId)
  return integrations.find((candidate) => candidate.providerKey === integration.providerKey)
}

// Sends a real SMS using whatever AdvantaSMS credentials are currently SAVED for this
// organization (not whatever's typed but unsaved in the form) - "Save" then "Test
// connection" is the conventional flow, and it means the result reflects what the daily
// reminder cron will actually use. On a real send, flips status to Connected/Error so
// that badge stops being cosmetic and starts meaning something.
export async function sendTestSms(organizationId, phoneNumber) {
  const integrations = await listIntegrations(organizationId)
  const integration = integrations.find((candidate) => candidate.providerKey === 'advantasms')
  if (!integration) {
    return { status: 'Failed', error: 'AdvantaSMS has not been set up yet. Save your credentials first.' }
  }

  const { baseUrl, partnerId, apiKey, shortcode } = integration.configValues || {}
  if (!baseUrl || !partnerId || !apiKey || !shortcode) {
    return { status: 'Failed', error: 'Base URL, partner ID, API key, and shortcode are all required. Save your credentials first.' }
  }

  const result = await sendSms(
    { baseUrl, partnerId, apiKey, shortcode },
    phoneNumber,
    'This is a test message from RazzoProperty confirming your AdvantaSMS connection is working.',
  )

  if (organizationId != null) {
    await db.execute(
      `UPDATE integration_settings SET status = ? WHERE organization_id = ? AND provider_key = 'advantasms'`,
      [result.status === 'Sent' ? 'Connected' : 'Error', organizationId],
    )
  }

  return result
}

export async function listRoles(organizationId) {
  const where = organizationId != null ? 'WHERE organization_id = ?' : ''
  const params = organizationId != null ? [organizationId] : []
  const [rows] = await db.execute(`SELECT * FROM roles ${where} ORDER BY name`, params)
  return rows.map(mapRole)
}

export async function listUsers(organizationId) {
  const where = organizationId != null ? 'WHERE organization_id = ?' : ''
  const params = organizationId != null ? [organizationId] : []
  const [rows] = await db.execute(
    `SELECT id, full_name, email, phone, role_name, status, is_active, last_login_at, created_at
     FROM users ${where} ORDER BY full_name`,
    params,
  )
  return rows.map(mapUser)
}

// Creates the user row in a not-yet-usable state (status: 'Invited', an unguessable
// placeholder password hash no one will ever type) and a single-use invite token, then emails
// the raw token as a link - no temporary password for an admin to relay out of band. The
// placeholder hash keeps password_hash's NOT NULL constraint satisfied without weakening
// anything: the row is unusable for login regardless, since status isn't 'Active' yet.
export async function inviteUser(organizationId, payload, invitedBy) {
  const placeholderHash = await bcrypt.hash(randomUUID(), 12)
  const id = payload.id || `usr_${randomUUID()}`
  await db.execute(
    `INSERT INTO users
      (id, organization_id, is_platform_admin, full_name, email, phone, password_hash, role_name, status, is_active)
     VALUES (?, ?, 0, ?, ?, ?, ?, ?, 'Invited', 1)`,
    [
      id,
      organizationId,
      payload.fullName,
      payload.email.toLowerCase(),
      payload.phone || null,
      placeholderHash,
      payload.roleName || payload.roleId || 'Tenant',
    ],
  )

  const rawToken = await createAuthToken(id, 'invite', 7 * 24 * 60 * 60 * 1000)
  const inviteUrl = `${env.clientAppUrl}/invite/${rawToken}`
  const emailResult = await sendEmail(
    await loadSmtpCredentials(organizationId),
    payload.email,
    `You're invited to join ${invitedBy.organizationName} on RazzoProperty`,
    `Hi ${payload.fullName},\n\n${invitedBy.name} has invited you to join ${invitedBy.organizationName} on RazzoProperty as a ${payload.roleName || 'Tenant'}.\n\nSet up your account: ${inviteUrl}\n\nThis link expires in 7 days.`,
  )

  const users = await listUsers(organizationId)
  const user = users.find((row) => row.id === id)
  return { ...user, inviteUrl, emailSent: emailResult.status === 'Sent' }
}


export async function listAuditLogs(organizationId, { limit = 100 } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500)
  const where = organizationId != null ? 'WHERE al.organization_id = ?' : ''
  const params = organizationId != null ? [organizationId] : []
  const [rows] = await db.execute(
    `SELECT al.*, u.full_name AS user_name
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     ${where}
     ORDER BY al.created_at DESC, al.id DESC
     LIMIT ${safeLimit}`,
    params,
  )
  return rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    user: row.user_name,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    details: row.details,
    createdAt: row.created_at,
  }))
}
