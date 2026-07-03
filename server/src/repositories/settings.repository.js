import bcrypt from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import { db } from '../config/database.js'
import { getPermissionsForRole } from '../security/permissions.js'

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

export async function getSettingsOverview() {
  const [settings] = await db.query('SELECT * FROM system_settings ORDER BY setting_group, setting_key')
  const [templates] = await db.query('SELECT * FROM notification_templates ORDER BY template_key')
  const [integrations] = await db.query('SELECT * FROM integration_settings ORDER BY category, provider_name')
  const [roles] = await db.query('SELECT * FROM roles ORDER BY name')
  const [users] = await db.query(
    `SELECT id, full_name, email, phone, role_name, status, is_active, last_login_at, created_at
     FROM users ORDER BY full_name`,
  )

  return {
    settings: settings.map(mapSetting),
    notificationTemplates: templates.map(mapTemplate),
    integrations: integrations.map(mapIntegration),
    roles: roles.map(mapRole),
    users: users.map(mapUser),
  }
}

export async function listSystemSettings(group) {
  const params = []
  const where = group ? 'WHERE setting_group = ?' : ''
  if (group) params.push(group)
  const [rows] = await db.execute(
    `SELECT * FROM system_settings ${where} ORDER BY setting_group, setting_key`,
    params,
  )
  return rows.map(mapSetting)
}

export async function upsertSystemSettings(settings, userId) {
  const saved = []
  for (const setting of settings) {
    await db.execute(
      `INSERT INTO system_settings
        (setting_key, setting_group, setting_value, value_type, is_sensitive, updated_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        setting_group = VALUES(setting_group),
        setting_value = VALUES(setting_value),
        value_type = VALUES(value_type),
        is_sensitive = VALUES(is_sensitive),
        updated_by_user_id = VALUES(updated_by_user_id)`,
      [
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
  return listSystemSettings()
}

export async function listNotificationTemplates() {
  const [rows] = await db.query('SELECT * FROM notification_templates ORDER BY template_key')
  return rows.map(mapTemplate)
}

export async function upsertNotificationTemplate(template, userId) {
  const [result] = await db.execute(
    `INSERT INTO notification_templates
      (template_key, channel, subject, body, is_active, updated_by_user_id)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
      channel = VALUES(channel),
      subject = VALUES(subject),
      body = VALUES(body),
      is_active = VALUES(is_active),
      updated_by_user_id = VALUES(updated_by_user_id)`,
    [
      template.templateKey,
      template.channel,
      template.subject || null,
      template.body,
      template.isActive === false ? 0 : 1,
      userId || null,
    ],
  )
  if (result.insertId) return { id: result.insertId, ...template }
  const templates = await listNotificationTemplates()
  return templates.find((candidate) => candidate.templateKey === template.templateKey)
}

export async function listIntegrations() {
  const [rows] = await db.query('SELECT * FROM integration_settings ORDER BY category, provider_name')
  return rows.map(mapIntegration)
}

export async function upsertIntegration(integration, userId) {
  const [result] = await db.execute(
    `INSERT INTO integration_settings
      (provider_key, provider_name, category, status, config_values, is_enabled, updated_by_user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
      provider_name = VALUES(provider_name),
      category = VALUES(category),
      status = VALUES(status),
      config_values = VALUES(config_values),
      is_enabled = VALUES(is_enabled),
      updated_by_user_id = VALUES(updated_by_user_id)`,
    [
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
  const integrations = await listIntegrations()
  return integrations.find((candidate) => candidate.providerKey === integration.providerKey)
}

export async function listRoles() {
  const [rows] = await db.query('SELECT * FROM roles ORDER BY name')
  return rows.map(mapRole)
}

export async function listUsers() {
  const [rows] = await db.query(
    `SELECT id, full_name, email, phone, role_name, status, is_active, last_login_at, created_at
     FROM users ORDER BY full_name`,
  )
  return rows.map(mapUser)
}

export async function createUser(payload) {
  const password = payload.temporaryPassword || 'Password123!'
  const passwordHash = await bcrypt.hash(password, 12)
  const id = payload.id || `usr_${randomUUID()}`
  await db.execute(
    `INSERT INTO users
      (id, full_name, email, phone, password_hash, role_name, status, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      payload.fullName,
      payload.email.toLowerCase(),
      payload.phone || null,
      passwordHash,
      payload.roleName || payload.roleId || 'Tenant',
      payload.status || 'Active',
      payload.isActive === false ? 0 : 1,
    ],
  )
  const users = await listUsers()
  return users.find((user) => user.id === id)
}

export async function listAuditLogs({ limit = 100 } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500)
  const [rows] = await db.query(
    `SELECT al.*, u.full_name AS user_name
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     ORDER BY al.created_at DESC, al.id DESC
     LIMIT ${safeLimit}`,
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
