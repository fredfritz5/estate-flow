import bcrypt from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import { db } from '../config/database.js'
import { defaultChartOfAccounts } from '../database/defaultChartOfAccounts.js'
import { roles } from '../security/permissions.js'

function httpError(status, message) {
  const error = new Error(message)
  error.status = status
  return error
}

function slugify(value) {
  return String(value)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'organization'
}

function mapOrganization(row) {
  if (!row) return null
  return { id: row.id, name: row.name, slug: row.slug, status: row.status }
}

export async function findOrganizationBySlug(slug) {
  const [rows] = await db.execute(
    'SELECT id, name, slug, status FROM organizations WHERE slug = ? LIMIT 1',
    [String(slug || '').toLowerCase().trim()],
  )
  return mapOrganization(rows[0])
}

export async function findOrganizationById(id) {
  const [rows] = await db.execute(
    'SELECT id, name, slug, status FROM organizations WHERE id = ? LIMIT 1',
    [id],
  )
  return mapOrganization(rows[0])
}

export async function listActiveOrganizations() {
  const [rows] = await db.query("SELECT id, name, slug, status FROM organizations WHERE status = 'Active'")
  return rows.map(mapOrganization)
}

// Login-flow lookup: which roles actually have an active account in this organization.
// Keeps the "who are you logging in as" picker limited to roles the org's admin has
// actually provisioned via Settings > Add user, instead of always showing all 7.
export async function listActiveRoleNamesForOrganization(organizationId) {
  const [rows] = await db.execute(
    `SELECT DISTINCT role_name FROM users
     WHERE organization_id = ? AND status = 'Active' AND is_active = 1
     ORDER BY role_name`,
    [organizationId],
  )
  return rows.map((row) => row.role_name)
}

// Platform-console view: every organization on the platform plus lightweight usage counts.
// Only reachable by platform admins (see requirePlatformAdmin) - not org-scoped like everything else.
export async function listOrganizationsForPlatform() {
  const [rows] = await db.query(
    `SELECT o.id, o.name, o.slug, o.status, o.created_at,
      (SELECT COUNT(*) FROM users u WHERE u.organization_id = o.id) AS user_count,
      (SELECT COUNT(*) FROM properties p WHERE p.organization_id = o.id) AS property_count,
      (SELECT COUNT(*) FROM units un WHERE un.organization_id = o.id) AS unit_count,
      (SELECT COUNT(*) FROM tenants t WHERE t.organization_id = o.id) AS tenant_count
     FROM organizations o
     ORDER BY o.created_at DESC`,
  )
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    status: row.status,
    createdAt: row.created_at,
    userCount: row.user_count,
    propertyCount: row.property_count,
    unitCount: row.unit_count,
    tenantCount: row.tenant_count,
  }))
}

async function resolveAvailableSlug(connection, requestedSlug) {
  const base = slugify(requestedSlug)
  let candidate = base
  let suffix = 1
  // Bounded retry loop; the final UNIQUE(slug) constraint is the actual safety net.
  while (suffix < 50) {
    const [rows] = await connection.execute('SELECT id FROM organizations WHERE slug = ? LIMIT 1', [candidate])
    if (!rows.length) return candidate
    suffix += 1
    candidate = `${base}-${suffix}`
  }
  throw httpError(409, 'Could not generate a unique organization slug. Please choose one manually.')
}

async function provisionOrganizationDefaults(connection, organizationId) {
  for (const account of defaultChartOfAccounts) {
    await connection.execute(
      `INSERT INTO chart_accounts (organization_id, code, name, account_type)
       VALUES (?, ?, ?, ?)`,
      [organizationId, account.code, account.name, account.accountType],
    )
  }

  const notificationTemplates = [
    ['rent_due_reminder', 'Email', 'Rent payment reminder', 'Hello {{tenantName}}, your rent invoice {{invoiceNumber}} is due on {{dueDate}}.', 1],
    ['lease_expiry_notice', 'Email', 'Lease expiry notice', 'Your lease for {{unitNumber}} expires on {{endDate}}.', 1],
    ['maintenance_update', 'SMS', null, 'Maintenance update for {{unitNumber}}: {{status}}.', 0],
    ['rent_reminder_upcoming', 'SMS', null, 'Hi {{tenantName}}, a reminder that your {{chargeType}} of {{currency}} {{amount}} for {{unitLabel}} is due on {{dueDate}}.', 1],
    ['rent_reminder_due_soon', 'SMS', null, 'Hi {{tenantName}}, your {{chargeType}} of {{currency}} {{amount}} for {{unitLabel}} is due in a few days ({{dueDate}}). Please make payment to avoid delays.', 1],
    ['rent_reminder_due_today', 'SMS', null, 'Hi {{tenantName}}, your {{chargeType}} of {{currency}} {{amount}} for {{unitLabel}} is due today. Kindly make payment.', 1],
    ['rent_reminder_overdue', 'SMS', null, 'Hi {{tenantName}}, your {{chargeType}} of {{currency}} {{amount}} for {{unitLabel}} was due on {{dueDate}} and is now overdue. Please settle it as soon as possible.', 1],
    ['rent_reminder_final_warning', 'SMS', null, 'Hi {{tenantName}}, your {{chargeType}} of {{currency}} {{amount}} for {{unitLabel}} is seriously overdue since {{dueDate}}. Failure to pay may result in suspension of services such as water. Please contact us urgently.', 1],
  ]
  for (const [templateKey, channel, subject, body, isActive] of notificationTemplates) {
    await connection.execute(
      `INSERT INTO notification_templates (organization_id, template_key, channel, subject, body, is_active)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [organizationId, templateKey, channel, subject, body, isActive],
    )
  }

  const systemSettings = [
    ['sms_reminders.config', 'sms_reminders', {
      enabled: false, cronExpression: '0 8 * * *', beforeDueDays: [5, 3], overdueOffsets: [3, 7], finalWarningOffset: 14,
    }],
  ]
  for (const [key, group, value] of systemSettings) {
    await connection.execute(
      `INSERT INTO system_settings (organization_id, setting_key, setting_group, setting_value, value_type)
       VALUES (?, ?, ?, ?, 'json')`,
      [organizationId, key, group, JSON.stringify(value)],
    )
  }

  const integrationDefaults = [
    ['africastalking', "Africa's Talking SMS", 'SMS', 'Pending', { username: '', apiKey: '', senderId: '' }, 0],
  ]
  for (const [providerKey, providerName, category, status, configValues, isEnabled] of integrationDefaults) {
    await connection.execute(
      `INSERT INTO integration_settings (organization_id, provider_key, provider_name, category, status, config_values, is_enabled)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [organizationId, providerKey, providerName, category, status, JSON.stringify(configValues), isEnabled],
    )
  }

  for (const role of Object.values(roles)) {
    await connection.execute(
      `INSERT INTO roles (organization_id, name, description) VALUES (?, ?, ?)`,
      [organizationId, role, `${role} access profile`],
    )
  }
}

export async function createOrganizationWithOwner(payload) {
  if (!payload.organizationName || !payload.fullName || !payload.email || !payload.password) {
    throw httpError(400, 'Organization name, full name, email, and password are required.')
  }
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()

    const slug = await resolveAvailableSlug(connection, payload.organizationSlug || payload.organizationName)
    const [orgResult] = await connection.execute(
      `INSERT INTO organizations (name, slug, status) VALUES (?, ?, 'Active')`,
      [payload.organizationName, slug],
    )
    const organizationId = orgResult.insertId

    const passwordHash = await bcrypt.hash(payload.password, 12)
    const userId = `usr_${randomUUID()}`
    await connection.execute(
      `INSERT INTO users
        (id, organization_id, is_platform_admin, full_name, email, password_hash, role_name, status)
       VALUES (?, ?, 0, ?, ?, ?, ?, 'Active')`,
      [userId, organizationId, payload.fullName, payload.email.toLowerCase(), passwordHash, roles.SUPER_ADMIN],
    )

    await provisionOrganizationDefaults(connection, organizationId)

    await connection.commit()
    return { organizationId, organizationSlug: slug, userId }
  } catch (error) {
    await connection.rollback()
    if (error.code === 'ER_DUP_ENTRY') {
      throw httpError(409, 'That organization or email is already registered.')
    }
    throw error
  } finally {
    connection.release()
  }
}
