import bcrypt from 'bcryptjs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { db } from '../config/database.js'
import { defaultChartOfAccounts } from './defaultChartOfAccounts.js'
import { roles } from '../security/permissions.js'

const currentFile = fileURLToPath(import.meta.url)
const demoPassword = 'Password123!'
const demoUsers = [
  // Razzo's own operational staff for the razzo-africa organization. This admin
  // account has full rights within its own org, same as any customer org's admin.
  ['usr_001', 'Maya Wanjiru', 'admin@razzoproperty.test', roles.SUPER_ADMIN, {}],
  ['usr_002', 'Peter Mwangi', 'manager@razzoproperty.test', roles.PROPERTY_MANAGER, {}],
  ['usr_003', 'Amina Otieno', 'accountant@razzoproperty.test', roles.ACCOUNTANT, {}],
  ['usr_004', 'Daniel Kariuki', 'sales@razzoproperty.test', roles.SALES_AGENT, {}],
  ['usr_005', 'Grace Njeri', 'maintenance@razzoproperty.test', roles.MAINTENANCE_OFFICER, {}],
  ['usr_006', 'Samuel Ochieng', 'owner@razzoproperty.test', roles.PROPERTY_OWNER, {}],
  ['usr_007', 'Leah Achieng', 'tenant@razzoproperty.test', roles.TENANT, {}],
  // A separate platform-level account: Razzo-the-SaaS-operator support/ops access,
  // distinct from Razzo-the-customer's own org admin above.
  ['usr_000', 'Platform Operations', 'platform@razzoproperty.test', roles.SUPER_ADMIN, { isPlatformAdmin: true }],
]

export async function seedDatabase() {
  const passwordHash = await bcrypt.hash(demoPassword, 12)
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()

    // Resolve (or create) the demo organization by slug rather than assuming a fixed id -
    // the id this lands on depends on whatever else already exists in the database.
    const [existingOrg] = await connection.execute(
      `SELECT id FROM organizations WHERE slug = 'razzo-africa' LIMIT 1`,
    )
    const ORG_ID = existingOrg[0]
      ? existingOrg[0].id
      : (await connection.execute(
          `INSERT INTO organizations (name, slug, status) VALUES ('Razzo Africa Limited', 'razzo-africa', 'Active')`,
        ))[0].insertId

    for (const account of defaultChartOfAccounts) {
      await connection.execute(
        `INSERT INTO chart_accounts (organization_id, code, name, account_type)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name = VALUES(name), account_type = VALUES(account_type)`,
        [ORG_ID, account.code, account.name, account.accountType],
      )
    }

    for (const role of Object.values(roles)) {
      await connection.execute(
        `INSERT INTO roles (organization_id, name, description)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE description = VALUES(description)`,
        [ORG_ID, role, `${role} access profile`],
      )
    }

    const permissionCodes = [
      'properties:read',
      'properties:write',
      'tenants:read',
      'tenants:write',
      'leases:read',
      'leases:write',
      'invoices:read',
      'invoices:write',
      'payments:read',
      'payments:write',
      'maintenance:read',
      'maintenance:write',
      'reports:read',
    ]
    for (const code of permissionCodes) {
      await connection.execute(
        `INSERT INTO permissions (code, description)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE description = VALUES(description)`,
        [code, code.replace(':', ' ')],
      )
    }

    for (const [id, fullName, email, role, { isPlatformAdmin }] of demoUsers) {
      await connection.execute(
        `INSERT INTO users (id, organization_id, is_platform_admin, full_name, email, password_hash, role_name, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Active')
         ON DUPLICATE KEY UPDATE
          full_name = VALUES(full_name), role_name = VALUES(role_name), status = 'Active',
          organization_id = VALUES(organization_id), is_platform_admin = VALUES(is_platform_admin)`,
        [id, isPlatformAdmin ? null : ORG_ID, isPlatformAdmin ? 1 : 0, fullName, email, passwordHash, role],
      )
    }

    const systemSettings = [
      ['organization.profile', 'organization', { companyName: 'RazzoProperty Demo', region: 'Kenya', defaultCurrency: 'KES' }],
      ['billing.defaults', 'billing', { billingFrequency: 'Monthly', invoiceDueDay: 5, receiptNumbering: 'Automatic' }],
      ['storage.local', 'storage', { driver: 'local', path: 'server/uploads', maxFileSizeMb: 10 }],
      ['security.session', 'security', { jwtExpiry: '15m', refreshExpiry: '7d', requireStrongPasswords: true }],
    ]
    for (const [key, group, value] of systemSettings) {
      await connection.execute(
        `INSERT INTO system_settings (organization_id, setting_key, setting_group, setting_value, value_type, updated_by_user_id)
         VALUES (?, ?, ?, ?, 'json', 'usr_001')
         ON DUPLICATE KEY UPDATE setting_group = VALUES(setting_group), setting_value = VALUES(setting_value)`,
        [ORG_ID, key, group, JSON.stringify(value)],
      )
    }

    await connection.execute(
      `INSERT INTO notification_templates
        (organization_id, template_key, channel, subject, body, is_active, updated_by_user_id)
       VALUES
        (?, 'rent_due_reminder', 'Email', 'Rent payment reminder', 'Hello {{tenantName}}, your rent invoice {{invoiceNumber}} is due on {{dueDate}}.', 1, 'usr_001'),
        (?, 'lease_expiry_notice', 'Email', 'Lease expiry notice', 'Your lease for {{unitNumber}} expires on {{endDate}}.', 1, 'usr_001'),
        (?, 'maintenance_update', 'SMS', NULL, 'Maintenance update for {{unitNumber}}: {{status}}.', 0, 'usr_001')
       ON DUPLICATE KEY UPDATE
        channel = VALUES(channel), subject = VALUES(subject), body = VALUES(body),
        is_active = VALUES(is_active), updated_by_user_id = VALUES(updated_by_user_id)`,
      [ORG_ID, ORG_ID, ORG_ID],
    )

    await connection.execute(
      `INSERT INTO integration_settings
        (organization_id, provider_key, provider_name, category, status, config_values, is_enabled, updated_by_user_id)
       VALUES
        (?, 'mobile_money', 'Mobile money gateway', 'Payments', 'Pending', JSON_OBJECT('provider', 'Not configured'), 0, 'usr_001'),
        (?, 'smtp_email', 'Email provider', 'Email', 'Pending', JSON_OBJECT('provider', 'SMTP'), 0, 'usr_001'),
        (?, 'accounting_export', 'Accounting export', 'Accounting', 'Pending', JSON_OBJECT('format', 'CSV'), 0, 'usr_001'),
        (?, 'local_storage', 'Local document storage', 'Storage', 'Connected', JSON_OBJECT('path', 'server/uploads'), 1, 'usr_001')
       ON DUPLICATE KEY UPDATE
        provider_name = VALUES(provider_name), category = VALUES(category), status = VALUES(status),
        config_values = VALUES(config_values), is_enabled = VALUES(is_enabled),
        updated_by_user_id = VALUES(updated_by_user_id)`,
      [ORG_ID, ORG_ID, ORG_ID, ORG_ID],
    )

    await connection.commit()
    console.log('Database seed complete.')
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export const demoCredentials = {
  password: demoPassword,
  emails: demoUsers.map(([, , email]) => email),
}

if (process.argv[1] && path.resolve(process.argv[1]) === currentFile) {
  seedDatabase()
    .catch((error) => {
      console.error('Database seed failed:', error.message)
      process.exitCode = 1
    })
    .finally(() => db.end())
}
