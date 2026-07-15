import { db } from '../src/config/database.js'

// Test-only business-data fixtures (properties/owners/units/tenants/leases/invoices/payments)
// for the "razzo-africa" organization. Production seeding (src/database/seed.js) intentionally
// ships with no business data so real deployments start on a clean slate; the integration
// suite still needs concrete rows to exercise reads/updates against, so it seeds them here.

const propertySeed = [
  {
    id: 'prop-riverside-heights', title: 'Riverside Heights', category: 'Apartment block',
    location: 'Westlands, Nairobi', owner: 'Savannah Holdings Ltd', price: 'KES 21.5M',
    status: 'For sale', beds: 4, baths: 3, units: 18, documents: 7,
    image: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=900&q=80',
    notes: 'Premium duplex inventory with two staged units and active buyer tours.',
  },
  {
    id: 'prop-amani-courtyard', title: 'Amani Courtyard', category: 'Townhouses',
    location: 'Kileleshwa, Nairobi', owner: 'Nia Property Group', price: 'KES 165K/mo',
    status: 'Leasing', beds: 3, baths: 2, units: 12, documents: 5,
    image: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=900&q=80',
    notes: 'Three vacant homes are ready for tenant screening this week.',
  },
  {
    id: 'prop-mombasa-road-studios', title: 'Mombasa Road Studios', category: 'Serviced studios',
    location: 'Syokimau, Machakos', owner: 'Coastline Estates', price: 'KES 58K/mo',
    status: 'Managed', beds: 1, baths: 1, units: 42, documents: 11,
    image: 'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=900&q=80',
    notes: 'Short-stay conversion under review after maintenance inspection.',
  },
]

export async function seedTestFixtures() {
  const connection = await db.getConnection()
  try {
    await connection.beginTransaction()

    const [orgRows] = await connection.execute(`SELECT id FROM organizations WHERE slug = 'razzo-africa' LIMIT 1`)
    if (!orgRows[0]) throw new Error('razzo-africa organization not found - run seedDatabase() first.')
    const ORG_ID = orgRows[0].id

    for (const property of propertySeed) {
      await connection.execute(
        `INSERT INTO properties
          (id, organization_id, title, category, location, owner_name, price_label, status, bedrooms, bathrooms, unit_count, document_count, image_url, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          title = VALUES(title), category = VALUES(category), location = VALUES(location),
          owner_name = VALUES(owner_name), price_label = VALUES(price_label), status = VALUES(status),
          bedrooms = VALUES(bedrooms), bathrooms = VALUES(bathrooms), unit_count = VALUES(unit_count),
          document_count = VALUES(document_count), image_url = VALUES(image_url), notes = VALUES(notes)`,
        [property.id, ORG_ID, property.title, property.category, property.location, property.owner, property.price,
          property.status, property.beds, property.baths, property.units, property.documents, property.image, property.notes],
      )
    }

    await connection.execute(
      `INSERT INTO owners
        (id, organization_id, full_name, email, phone, bank_account_number, management_fee_type, management_fee_value, user_id, is_active)
       VALUES
        (1, ?, 'Savannah Holdings Ltd', 'owners@savannah.test', '+254700100001', 'SBK-001-8821', 'Percentage', 8.00, 'usr_006', 1),
        (2, ?, 'Nia Property Group', 'accounts@niaproperty.test', '+254700100002', 'NBK-922-4311', 'Percentage', 7.50, NULL, 1),
        (3, ?, 'Coastline Estates', 'finance@coastline.test', '+254700100003', 'EQB-744-2108', 'Flat', 45000.00, NULL, 1)
       ON DUPLICATE KEY UPDATE
        full_name = VALUES(full_name), email = VALUES(email), phone = VALUES(phone),
        bank_account_number = VALUES(bank_account_number), management_fee_type = VALUES(management_fee_type),
        management_fee_value = VALUES(management_fee_value), user_id = VALUES(user_id), is_active = VALUES(is_active)`,
      [ORG_ID, ORG_ID, ORG_ID],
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
        (id, organization_id, property_id, unit_type, listing_type, unit_number, bedrooms, bathrooms, rent_amount, sale_price, availability_status, is_active)
       VALUES
        (101, ?, 'prop-riverside-heights', 'Apartment', 'ForSale', 'A14', 4, 3, NULL, 21500000.00, 'Vacant', 1),
        (102, ?, 'prop-amani-courtyard', 'House', 'ForRent', 'T03', 3, 2, 165000.00, NULL, 'Occupied', 1),
        (103, ?, 'prop-mombasa-road-studios', 'Apartment', 'ForRent', 'S22', 1, 1, 58000.00, NULL, 'Occupied', 1)
       ON DUPLICATE KEY UPDATE
        unit_type = VALUES(unit_type), listing_type = VALUES(listing_type), bedrooms = VALUES(bedrooms), bathrooms = VALUES(bathrooms),
        rent_amount = VALUES(rent_amount), sale_price = VALUES(sale_price),
        availability_status = VALUES(availability_status), is_active = VALUES(is_active)`,
      [ORG_ID, ORG_ID, ORG_ID],
    )

    await connection.execute(
      `INSERT INTO tenants
        (id, organization_id, full_name, email, phone, national_id_number, emergency_contact_name, emergency_contact_phone, user_id, status)
       VALUES
        (201, ?, 'Amina Wekesa', 'amina.wekesa@example.test', '+254711000201', 'ID-201', 'Eric Wekesa', '+254711900201', NULL, 'Active'),
        (202, ?, 'Maya Shah', 'maya.shah@example.test', '+254711000202', 'ID-202', 'Nikhil Shah', '+254711900202', 'usr_007', 'Active'),
        (203, ?, 'Joseph Kariuki', 'joseph.kariuki@example.test', '+254711000203', 'ID-203', 'Anne Kariuki', '+254711900203', NULL, 'Former')
       ON DUPLICATE KEY UPDATE
        full_name = VALUES(full_name), email = VALUES(email), phone = VALUES(phone),
        national_id_number = VALUES(national_id_number), emergency_contact_name = VALUES(emergency_contact_name),
        emergency_contact_phone = VALUES(emergency_contact_phone), user_id = VALUES(user_id), status = VALUES(status)`,
      [ORG_ID, ORG_ID, ORG_ID],
    )

    await connection.execute(
      `INSERT INTO leases
        (id, organization_id, tenant_id, unit_id, start_date, end_date, rent_amount, billing_frequency,
         security_deposit, status, termination_reason, move_out_date)
       VALUES
        (301, ?, 201, 102, '2026-07-01', '2027-06-30', 165000.00, 'Monthly', 330000.00, 'Active', NULL, NULL),
        (302, ?, 202, 103, '2026-01-18', '2027-01-17', 58000.00, 'Monthly', 116000.00, 'Active', NULL, NULL)
       ON DUPLICATE KEY UPDATE
        tenant_id = VALUES(tenant_id), unit_id = VALUES(unit_id), start_date = VALUES(start_date),
        end_date = VALUES(end_date), rent_amount = VALUES(rent_amount), billing_frequency = VALUES(billing_frequency),
        security_deposit = VALUES(security_deposit), status = VALUES(status),
        termination_reason = VALUES(termination_reason), move_out_date = VALUES(move_out_date)`,
      [ORG_ID, ORG_ID],
    )

    await connection.execute(
      `INSERT INTO invoices
        (id, organization_id, invoice_number, lease_id, period_start, period_end, amount_due, amount_paid, due_date, status, paid_at)
       VALUES
        (401, ?, 'INV-2026-0001', 302, '2026-06-01', '2026-06-30', 58000.00, 58000.00, '2026-06-05', 'Paid', '2026-06-03 10:30:00'),
        (402, ?, 'INV-2026-0002', 301, '2026-07-01', '2026-07-31', 165000.00, 0.00, '2026-07-05', 'Unpaid', NULL),
        (403, ?, 'INV-2026-0003', 302, '2026-07-01', '2026-07-31', 58000.00, 25000.00, '2026-07-05', 'PartiallyPaid', NULL)
       ON DUPLICATE KEY UPDATE
        invoice_number = VALUES(invoice_number), lease_id = VALUES(lease_id), period_start = VALUES(period_start),
        period_end = VALUES(period_end), amount_due = VALUES(amount_due), amount_paid = VALUES(amount_paid),
        due_date = VALUES(due_date), status = VALUES(status), paid_at = VALUES(paid_at)`,
      [ORG_ID, ORG_ID, ORG_ID],
    )

    await connection.execute(
      `INSERT INTO payments
        (id, organization_id, invoice_id, sale_id, amount, channel, reference_number, status, recorded_by_user_id, paid_at)
       VALUES
        (501, ?, 401, NULL, 58000.00, 'MobileMoney', 'MPESA-RF-1092', 'Completed', 'usr_003', '2026-06-03 10:30:00'),
        (502, ?, 403, NULL, 25000.00, 'BankTransfer', 'BANK-PT-4401', 'Completed', 'usr_003', '2026-07-03 09:00:00')
       ON DUPLICATE KEY UPDATE
        invoice_id = VALUES(invoice_id), amount = VALUES(amount), channel = VALUES(channel),
        reference_number = VALUES(reference_number), status = VALUES(status),
        recorded_by_user_id = VALUES(recorded_by_user_id), paid_at = VALUES(paid_at)`,
      [ORG_ID, ORG_ID],
    )

    await connection.commit()
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}
