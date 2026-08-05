import { db } from '../config/database.js'

function option(value, label, meta = '', extra = {}) {
  return {
    value: String(value),
    label,
    option: meta ? `${value} - ${label} (${meta})` : `${value} - ${label}`,
    ...extra,
  }
}

// Lets a unit-picking field (e.g. the tenant+lease create form) prefill sensible lease
// terms the moment a unit is chosen, instead of asking someone to retype numbers the
// system already has on file for that unit.
function unitLeaseDefaults(unit) {
  return {
    propertyId: String(unit.property_id),
    rentAmount: unit.rent_amount === null ? null : Number(unit.rent_amount),
    billingFrequency: unit.billing_frequency || 'Monthly',
    securityDeposit: unit.security_deposit === null ? null : Number(unit.security_deposit),
  }
}

// organizationId === null only happens for a platform admin browsing without picking a
// specific organization — in that case every clause below degrades to "no filter."
export async function getLookups(organizationId) {
  const orgId = organizationId
  const scoped = orgId != null

  const [
    [owners],
    [properties],
    [units],
    [tenants],
    [leases],
    [invoices],
    [users],
    [roles],
    [vendors],
    [maintenanceRequests],
    [workOrders],
    [vendorBills],
    [quotes],
    [amenities],
  ] = await Promise.all([
    db.execute(
      `SELECT id, full_name FROM owners WHERE is_active = 1 ${scoped ? 'AND organization_id = ?' : ''} ORDER BY full_name`,
      scoped ? [orgId] : [],
    ),
    db.execute(
      `SELECT id, title FROM properties ${scoped ? 'WHERE organization_id = ?' : ''} ORDER BY title`,
      scoped ? [orgId] : [],
    ),
    db.execute(
      `SELECT u.id, u.unit_number, u.availability_status, u.property_id, p.title AS property_title,
        u.rent_amount, u.billing_frequency, u.security_deposit
       FROM units u
       JOIN properties p ON p.id = u.property_id
       WHERE u.is_active = 1 ${scoped ? 'AND u.organization_id = ?' : ''}
       ORDER BY p.title, u.unit_number`,
      scoped ? [orgId] : [],
    ),
    db.execute(
      `SELECT id, full_name, status FROM tenants ${scoped ? 'WHERE organization_id = ?' : ''} ORDER BY full_name`,
      scoped ? [orgId] : [],
    ),
    db.execute(
      `SELECT l.id, l.status, t.full_name AS tenant_name, u.unit_number, p.title AS property_title,
        p.utility_charge_types
       FROM leases l
       JOIN tenants t ON t.id = l.tenant_id
       JOIN units u ON u.id = l.unit_id
       JOIN properties p ON p.id = u.property_id
       ${scoped ? 'WHERE l.organization_id = ?' : ''}
       ORDER BY l.start_date DESC`,
      scoped ? [orgId] : [],
    ),
    db.execute(
      `SELECT i.id, i.invoice_number, i.status, i.amount_due, i.amount_paid,
        GREATEST(i.amount_due - i.amount_paid, 0) AS balance, t.full_name AS tenant_name
       FROM invoices i
       JOIN leases l ON l.id = i.lease_id
       JOIN tenants t ON t.id = l.tenant_id
       ${scoped ? 'WHERE i.organization_id = ?' : ''}
       ORDER BY i.id DESC`,
      scoped ? [orgId] : [],
    ),
    db.execute(
      `SELECT id, full_name, role_name FROM users WHERE is_active = 1 ${scoped ? 'AND organization_id = ?' : ''} ORDER BY full_name`,
      scoped ? [orgId] : [],
    ),
    db.execute(
      `SELECT id, name FROM roles ${scoped ? 'WHERE organization_id = ?' : ''} ORDER BY name`,
      scoped ? [orgId] : [],
    ),
    db.execute(
      `SELECT id, name, service_category FROM vendors WHERE is_active = 1 ${scoped ? 'AND organization_id = ?' : ''} ORDER BY name`,
      scoped ? [orgId] : [],
    ),
    db.execute(
      `SELECT mr.id, mr.category, mr.status, CONCAT(p.title, ' ', u.unit_number) AS unit_label
       FROM maintenance_requests mr JOIN units u ON u.id = mr.unit_id
       JOIN properties p ON p.id = u.property_id
       WHERE mr.status NOT IN ('Closed', 'Rejected') ${scoped ? 'AND mr.organization_id = ?' : ''}
       ORDER BY mr.created_at DESC`,
      scoped ? [orgId] : [],
    ),
    db.execute(
      `SELECT wo.id, wo.status, wo.cost_amount, v.name AS vendor_name,
        CONCAT(p.title, ' ', u.unit_number) AS unit_label
       FROM work_orders wo JOIN maintenance_requests mr ON mr.id = wo.maintenance_request_id
       JOIN units u ON u.id = mr.unit_id JOIN properties p ON p.id = u.property_id
       LEFT JOIN vendors v ON v.id = wo.vendor_id
       ${scoped ? 'WHERE wo.organization_id = ?' : ''}
       ORDER BY wo.created_at DESC`,
      scoped ? [orgId] : [],
    ),
    db.execute(
      `SELECT vb.id, vb.invoice_number, vb.status, vb.amount, vb.paid_amount, v.name AS vendor_name
       FROM vendor_bills vb JOIN vendors v ON v.id = vb.vendor_id
       WHERE vb.status NOT IN ('Paid', 'Cancelled') ${scoped ? 'AND vb.organization_id = ?' : ''}
       ORDER BY vb.created_at DESC`,
      scoped ? [orgId] : [],
    ),
    db.execute(
      `SELECT q.id, q.amount, v.name AS vendor_name, CONCAT(p.title, ' ', u.unit_number) AS unit_label
       FROM work_order_quotes q JOIN vendors v ON v.id = q.vendor_id
       JOIN maintenance_requests mr ON mr.id = q.maintenance_request_id
       JOIN units u ON u.id = mr.unit_id JOIN properties p ON p.id = u.property_id
       WHERE q.status = 'Approved' ${scoped ? 'AND q.organization_id = ?' : ''}
       ORDER BY q.created_at DESC`,
      scoped ? [orgId] : [],
    ),
    // Amenities are a fixed global reference list, not org-scoped - same list for everyone.
    db.execute('SELECT id, name FROM amenities ORDER BY name'),
  ])

  return {
    owners: owners.map((owner) => option(owner.id, owner.full_name)),
    properties: properties.map((property) => option(property.id, property.title)),
    units: units.map((unit) => option(
      unit.id,
      `${unit.property_title} ${unit.unit_number}`,
      unit.availability_status,
      unitLeaseDefaults(unit),
    )),
    vacantUnits: units
      .filter((unit) => unit.availability_status === 'Vacant')
      .map((unit) => option(unit.id, `${unit.property_title} ${unit.unit_number}`, unit.availability_status, unitLeaseDefaults(unit))),
    tenants: tenants.map((tenant) => option(tenant.id, tenant.full_name, tenant.status)),
    leases: leases.map((lease) => option(
      lease.id,
      `${lease.tenant_name} - ${lease.property_title} ${lease.unit_number}`,
      lease.status,
      {
        // Rent always applies; the rest is whatever this lease's property has configured
        // to bill (Water/Garbage/Security/Other) - drives which charge types the invoice
        // form offers once a lease is picked, instead of always offering all four.
        chargeTypes: ['Rent', ...(Array.isArray(lease.utility_charge_types)
          ? lease.utility_charge_types
          : JSON.parse(lease.utility_charge_types || '[]'))],
      },
    )),
    invoices: invoices.map((invoice) => option(
      invoice.id,
      `${invoice.invoice_number} - ${invoice.tenant_name}`,
      `${invoice.status}; balance KES ${Number(invoice.balance).toLocaleString('en-KE')}`,
      {
        amountDue: Number(invoice.amount_due),
        amountPaid: Number(invoice.amount_paid),
        balance: Number(invoice.balance),
      },
    )),
    users: users.map((user) => option(user.id, user.full_name, user.role_name)),
    roles: roles.map((role) => option(role.id, role.name)),
    vendors: vendors.map((vendor) => option(vendor.id, vendor.name, vendor.service_category)),
    maintenanceRequests: maintenanceRequests.map((request) => option(request.id, `${request.unit_label} - ${request.category}`, request.status)),
    workOrders: workOrders.map((workOrder) => option(
      workOrder.id,
      `${workOrder.unit_label} - ${workOrder.vendor_name || 'Unassigned'}`,
      workOrder.status,
      { costAmount: Number(workOrder.cost_amount || 0) },
    )),
    vendorBills: vendorBills.map((bill) => option(
      bill.id,
      `${bill.invoice_number} - ${bill.vendor_name}`,
      `${bill.status}; balance KES ${Math.max(Number(bill.amount) - Number(bill.paid_amount), 0).toLocaleString('en-KE')}`,
      { balance: Math.max(Number(bill.amount) - Number(bill.paid_amount), 0) },
    )),
    quotes: quotes.map((quote) => option(quote.id, `${quote.vendor_name} - ${quote.unit_label}`, `KES ${Number(quote.amount).toLocaleString('en-KE')}`)),
    amenities: amenities.map((amenity) => option(amenity.id, amenity.name)),
  }
}
