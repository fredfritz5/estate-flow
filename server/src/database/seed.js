import bcrypt from 'bcryptjs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { db } from '../config/database.js'
import { propertySeed, workspaceSeed } from '../data/store.js'
import { roles } from '../security/permissions.js'

const currentFile = fileURLToPath(import.meta.url)
const demoPassword = 'Password123!'
const demoUsers = [
  ['usr_001', 'Maya Wanjiru', 'admin@estateflow.test', roles.SUPER_ADMIN],
  ['usr_002', 'Peter Mwangi', 'manager@estateflow.test', roles.PROPERTY_MANAGER],
  ['usr_003', 'Amina Otieno', 'accountant@estateflow.test', roles.ACCOUNTANT],
  ['usr_004', 'Daniel Kariuki', 'sales@estateflow.test', roles.SALES_AGENT],
  ['usr_005', 'Grace Njeri', 'maintenance@estateflow.test', roles.MAINTENANCE_OFFICER],
  ['usr_006', 'Samuel Ochieng', 'owner@estateflow.test', roles.PROPERTY_OWNER],
  ['usr_007', 'Leah Achieng', 'tenant@estateflow.test', roles.TENANT],
]

export async function seedDatabase() {
  const passwordHash = await bcrypt.hash(demoPassword, 12)
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()

    for (const role of Object.values(roles)) {
      await connection.execute(
        `INSERT INTO roles (name, description)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE description = VALUES(description)`,
        [role, `${role} access profile`],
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

    for (const [id, fullName, email, role] of demoUsers) {
      await connection.execute(
        `INSERT INTO users (id, full_name, email, password_hash, role_name, status)
         VALUES (?, ?, ?, ?, ?, 'Active')
         ON DUPLICATE KEY UPDATE full_name = VALUES(full_name), role_name = VALUES(role_name), status = 'Active'`,
        [id, fullName, email, passwordHash, role],
      )
    }

    for (const property of propertySeed) {
      await connection.execute(
        `INSERT INTO properties
          (id, title, category, location, owner_name, price_label, status, bedrooms, bathrooms, unit_count, document_count, image_url, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          title = VALUES(title), category = VALUES(category), location = VALUES(location),
          owner_name = VALUES(owner_name), price_label = VALUES(price_label), status = VALUES(status),
          bedrooms = VALUES(bedrooms), bathrooms = VALUES(bathrooms), unit_count = VALUES(unit_count),
          document_count = VALUES(document_count), image_url = VALUES(image_url), notes = VALUES(notes)`,
        [property.id, property.title, property.category, property.location, property.owner, property.price,
          property.status, property.beds, property.baths, property.units, property.documents, property.image, property.notes],
      )
    }

    await connection.execute(
      `INSERT INTO owners
        (id, full_name, email, phone, bank_account_number, management_fee_type, management_fee_value, user_id, is_active)
       VALUES
        (1, 'Savannah Holdings Ltd', 'owners@savannah.test', '+254700100001', 'SBK-001-8821', 'Percentage', 8.00, 'usr_006', 1),
        (2, 'Nia Property Group', 'accounts@niaproperty.test', '+254700100002', 'NBK-922-4311', 'Percentage', 7.50, NULL, 1),
        (3, 'Coastline Estates', 'finance@coastline.test', '+254700100003', 'EQB-744-2108', 'Flat', 45000.00, NULL, 1)
       ON DUPLICATE KEY UPDATE
        full_name = VALUES(full_name), email = VALUES(email), phone = VALUES(phone),
        bank_account_number = VALUES(bank_account_number), management_fee_type = VALUES(management_fee_type),
        management_fee_value = VALUES(management_fee_value), user_id = VALUES(user_id), is_active = VALUES(is_active)`,
    )

    await connection.execute(
      `UPDATE properties SET
        name = title,
        address_line = CASE id
          WHEN 'prop-riverside-heights' THEN 'Riverside Drive'
          WHEN 'prop-amani-courtyard' THEN 'Kileleshwa Ring Road'
          ELSE 'Mombasa Road'
        END,
        region = CASE id
          WHEN 'prop-mombasa-road-studios' THEN 'Machakos'
          ELSE 'Nairobi'
        END,
        city = CASE id
          WHEN 'prop-mombasa-road-studios' THEN 'Syokimau'
          ELSE 'Nairobi'
        END,
        owner_id = CASE id
          WHEN 'prop-riverside-heights' THEN 1
          WHEN 'prop-amani-courtyard' THEN 2
          ELSE 3
        END,
        size_sqm = CASE id
          WHEN 'prop-riverside-heights' THEN 4200
          WHEN 'prop-amani-courtyard' THEN 3600
          ELSE 2850
        END,
        is_active = 1
       WHERE id IN ('prop-riverside-heights', 'prop-amani-courtyard', 'prop-mombasa-road-studios')`,
    )

    await connection.execute(
      `INSERT INTO units
        (id, property_id, unit_type, unit_number, bedrooms, bathrooms, rent_amount, sale_price, availability_status, is_active)
       VALUES
        (101, 'prop-riverside-heights', 'Apartment', 'A14', 4, 3, 145000.00, 21500000.00, 'Vacant', 1),
        (102, 'prop-amani-courtyard', 'House', 'T03', 3, 2, 165000.00, NULL, 'Occupied', 1),
        (103, 'prop-mombasa-road-studios', 'Apartment', 'S22', 1, 1, 58000.00, NULL, 'Occupied', 1)
       ON DUPLICATE KEY UPDATE
        unit_type = VALUES(unit_type), bedrooms = VALUES(bedrooms), bathrooms = VALUES(bathrooms),
        rent_amount = VALUES(rent_amount), sale_price = VALUES(sale_price),
        availability_status = VALUES(availability_status), is_active = VALUES(is_active)`,
    )

    await connection.execute(
      `INSERT INTO tenants
        (id, full_name, email, phone, national_id_number, emergency_contact_name, emergency_contact_phone, user_id, status)
       VALUES
        (201, 'Amina Wekesa', 'amina.wekesa@example.test', '+254711000201', 'ID-201', 'Eric Wekesa', '+254711900201', NULL, 'Active'),
        (202, 'Maya Shah', 'maya.shah@example.test', '+254711000202', 'ID-202', 'Nikhil Shah', '+254711900202', 'usr_007', 'Active'),
        (203, 'Joseph Kariuki', 'joseph.kariuki@example.test', '+254711000203', 'ID-203', 'Anne Kariuki', '+254711900203', NULL, 'Former')
       ON DUPLICATE KEY UPDATE
        full_name = VALUES(full_name), email = VALUES(email), phone = VALUES(phone),
        national_id_number = VALUES(national_id_number), emergency_contact_name = VALUES(emergency_contact_name),
        emergency_contact_phone = VALUES(emergency_contact_phone), user_id = VALUES(user_id), status = VALUES(status)`,
    )

    await connection.execute(
      `INSERT INTO leases
        (id, tenant_id, unit_id, start_date, end_date, rent_amount, billing_frequency,
         security_deposit, status, termination_reason, move_out_date)
       VALUES
        (301, 201, 102, '2026-07-01', '2027-06-30', 165000.00, 'Monthly', 330000.00, 'Active', NULL, NULL),
        (302, 202, 103, '2026-01-18', '2027-01-17', 58000.00, 'Monthly', 116000.00, 'Active', NULL, NULL)
       ON DUPLICATE KEY UPDATE
        tenant_id = VALUES(tenant_id), unit_id = VALUES(unit_id), start_date = VALUES(start_date),
        end_date = VALUES(end_date), rent_amount = VALUES(rent_amount), billing_frequency = VALUES(billing_frequency),
        security_deposit = VALUES(security_deposit), status = VALUES(status),
        termination_reason = VALUES(termination_reason), move_out_date = VALUES(move_out_date)`,
    )

    await connection.execute(
      `INSERT INTO invoices
        (id, invoice_number, lease_id, period_start, period_end, amount_due, amount_paid, due_date, status, paid_at)
       VALUES
        (401, 'INV-2026-0001', 302, '2026-06-01', '2026-06-30', 58000.00, 58000.00, '2026-06-05', 'Paid', '2026-06-03 10:30:00'),
        (402, 'INV-2026-0002', 301, '2026-07-01', '2026-07-31', 165000.00, 0.00, '2026-07-05', 'Unpaid', NULL),
        (403, 'INV-2026-0003', 302, '2026-07-01', '2026-07-31', 58000.00, 25000.00, '2026-07-05', 'PartiallyPaid', NULL)
       ON DUPLICATE KEY UPDATE
        invoice_number = VALUES(invoice_number), lease_id = VALUES(lease_id), period_start = VALUES(period_start),
        period_end = VALUES(period_end), amount_due = VALUES(amount_due), amount_paid = VALUES(amount_paid),
        due_date = VALUES(due_date), status = VALUES(status), paid_at = VALUES(paid_at)`,
    )

    await connection.execute(
      `INSERT INTO payments
        (id, invoice_id, sale_id, amount, channel, reference_number, status, recorded_by_user_id, paid_at)
       VALUES
        (501, 401, NULL, 58000.00, 'MobileMoney', 'MPESA-RF-1092', 'Completed', 'usr_003', '2026-06-03 10:30:00'),
        (502, 403, NULL, 25000.00, 'BankTransfer', 'BANK-PT-4401', 'Completed', 'usr_003', '2026-07-03 09:00:00')
       ON DUPLICATE KEY UPDATE
        invoice_id = VALUES(invoice_id), amount = VALUES(amount), channel = VALUES(channel),
        reference_number = VALUES(reference_number), status = VALUES(status),
        recorded_by_user_id = VALUES(recorded_by_user_id), paid_at = VALUES(paid_at)`,
    )

    const systemSettings = [
      ['organization.profile', 'organization', { companyName: 'EstateFlow Demo', region: 'Kenya', defaultCurrency: 'KES' }],
      ['billing.defaults', 'billing', { billingFrequency: 'Monthly', invoiceDueDay: 5, receiptNumbering: 'Automatic' }],
      ['storage.local', 'storage', { driver: 'local', path: 'server/uploads', maxFileSizeMb: 10 }],
      ['security.session', 'security', { jwtExpiry: '15m', refreshExpiry: '7d', requireStrongPasswords: true }],
    ]
    for (const [key, group, value] of systemSettings) {
      await connection.execute(
        `INSERT INTO system_settings (setting_key, setting_group, setting_value, value_type, updated_by_user_id)
         VALUES (?, ?, ?, 'json', 'usr_001')
         ON DUPLICATE KEY UPDATE setting_group = VALUES(setting_group), setting_value = VALUES(setting_value)`,
        [key, group, JSON.stringify(value)],
      )
    }

    await connection.execute(
      `INSERT INTO notification_templates
        (template_key, channel, subject, body, is_active, updated_by_user_id)
       VALUES
        ('rent_due_reminder', 'Email', 'Rent payment reminder', 'Hello {{tenantName}}, your rent invoice {{invoiceNumber}} is due on {{dueDate}}.', 1, 'usr_001'),
        ('lease_expiry_notice', 'Email', 'Lease expiry notice', 'Your lease for {{unitNumber}} expires on {{endDate}}.', 1, 'usr_001'),
        ('maintenance_update', 'SMS', NULL, 'Maintenance update for {{unitNumber}}: {{status}}.', 0, 'usr_001')
       ON DUPLICATE KEY UPDATE
        channel = VALUES(channel), subject = VALUES(subject), body = VALUES(body),
        is_active = VALUES(is_active), updated_by_user_id = VALUES(updated_by_user_id)`,
    )

    await connection.execute(
      `INSERT INTO integration_settings
        (provider_key, provider_name, category, status, config_values, is_enabled, updated_by_user_id)
       VALUES
        ('mobile_money', 'Mobile money gateway', 'Payments', 'Pending', JSON_OBJECT('provider', 'Not configured'), 0, 'usr_001'),
        ('smtp_email', 'Email provider', 'Email', 'Pending', JSON_OBJECT('provider', 'SMTP'), 0, 'usr_001'),
        ('accounting_export', 'Accounting export', 'Accounting', 'Pending', JSON_OBJECT('format', 'CSV'), 0, 'usr_001'),
        ('local_storage', 'Local document storage', 'Storage', 'Connected', JSON_OBJECT('path', 'server/uploads'), 1, 'usr_001')
       ON DUPLICATE KEY UPDATE
        provider_name = VALUES(provider_name), category = VALUES(category), status = VALUES(status),
        config_values = VALUES(config_values), is_enabled = VALUES(is_enabled),
        updated_by_user_id = VALUES(updated_by_user_id)`,
    )

    for (const [moduleName, records] of Object.entries(workspaceSeed)) {
      for (const record of records) {
        await connection.execute(
          `INSERT INTO workspace_records
            (id, module_name, primary_label, secondary_label, status_label, meta_label, form_values)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
            secondary_label = VALUES(secondary_label), status_label = VALUES(status_label),
            meta_label = VALUES(meta_label), form_values = VALUES(form_values)`,
          [record.id, moduleName, record.primary, record.secondary, record.status, record.meta,
            JSON.stringify(record.formValues || {})],
        )
      }
    }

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
