import { db } from '../config/database.js'

function numberValue(value) {
  return value === null || value === undefined ? 0 : Number(value)
}

function money(value) {
  return `KES ${new Intl.NumberFormat('en-KE').format(numberValue(value))}`
}

function monthRange(month) {
  if (typeof month !== 'string' || !/^\d{4}-\d{2}$/.test(month)) return null
  const [year, monthNumber] = month.split('-').map(Number)
  if (monthNumber < 1 || monthNumber > 12) return null
  const start = `${year}-${String(monthNumber).padStart(2, '0')}-01`
  const nextYear = monthNumber === 12 ? year + 1 : year
  const nextMonth = monthNumber === 12 ? 1 : monthNumber + 1
  const end = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`
  return { end, month, start }
}

export async function getDashboardSummary(organizationId, { month } = {}) {
  const scoped = organizationId != null
  const selectedPeriod = monthRange(month)

  const invoiceWhere = [scoped ? 'organization_id = ?' : null, selectedPeriod ? 'period_start >= ? AND period_start < ?' : null]
    .filter(Boolean).join(' AND ')
  const invoiceParams = [
    ...(scoped ? [organizationId] : []),
    ...(selectedPeriod ? [selectedPeriod.start, selectedPeriod.end] : []),
  ]

  const [[propertyStats], [unitStats], [invoiceStats], [maintenanceStats], [leaseRows], [invoiceRows], [maintenanceRows], [teamStats], [tenantStats]] =
    await Promise.all([
      db.execute(
        `SELECT
           COUNT(*) AS property_count,
           COALESCE(SUM(CASE WHEN status IN ('Active', 'Managed', 'Available', 'Leasing', 'For sale') THEN 1 ELSE 0 END), 0) AS active_properties
         FROM properties
         ${scoped ? 'WHERE organization_id = ?' : ''}`,
        scoped ? [organizationId] : [],
      ),
      db.execute(
        `SELECT
           COUNT(*) AS unit_count,
           COALESCE(SUM(CASE WHEN u.availability_status = 'Occupied' THEN 1 ELSE 0 END), 0) AS occupied_units,
           COALESCE(SUM(CASE WHEN u.availability_status = 'Vacant' THEN 1 ELSE 0 END), 0) AS vacant_units,
           COALESCE(SUM(CASE WHEN u.availability_status = 'UnderMaintenance' THEN 1 ELSE 0 END), 0) AS maintenance_units,
           COALESCE(SUM(u.rent_amount), 0) AS expected_monthly_rent,
           COALESCE(SUM(u.sale_price), 0) AS sale_inventory_value
         FROM units u
         JOIN properties p ON p.id = u.property_id
         WHERE u.is_active = 1 AND p.is_active = 1 ${scoped ? 'AND u.organization_id = ?' : ''}`,
        scoped ? [organizationId] : [],
      ),
      db.execute(
        `SELECT
           COALESCE(SUM(amount_due), 0) AS billed_amount,
           COALESCE(SUM(amount_paid), 0) AS collected_amount,
           COALESCE(SUM(CASE WHEN status IN ('Unpaid', 'PartiallyPaid', 'Overdue') THEN GREATEST(amount_due - amount_paid, 0) ELSE 0 END), 0) AS outstanding_amount,
           COALESCE(SUM(CASE WHEN status = 'Overdue' THEN 1 ELSE 0 END), 0) AS overdue_invoices
         FROM invoices
         ${invoiceWhere ? `WHERE ${invoiceWhere}` : ''}`,
        invoiceParams,
      ),
      db.execute(
        `SELECT
           COUNT(*) AS total_requests,
           COALESCE(SUM(CASE WHEN status NOT IN ('Closed', 'Rejected') THEN 1 ELSE 0 END), 0) AS open_requests,
           COALESCE(SUM(CASE WHEN priority = 'Urgent' AND status NOT IN ('Closed', 'Rejected') THEN 1 ELSE 0 END), 0) AS urgent_requests
         FROM maintenance_requests
         ${scoped ? 'WHERE organization_id = ?' : ''}`,
        scoped ? [organizationId] : [],
      ),
      db.execute(
        `SELECT l.id, l.end_date, l.status, t.full_name AS tenant_name, u.unit_number, p.title AS property_title
         FROM leases l
         JOIN tenants t ON t.id = l.tenant_id
         JOIN units u ON u.id = l.unit_id
         JOIN properties p ON p.id = u.property_id
         WHERE l.status IN ('Active', 'Renewed', 'Draft') ${scoped ? 'AND l.organization_id = ?' : ''}
         ORDER BY l.end_date ASC
         LIMIT 3`,
        scoped ? [organizationId] : [],
      ),
      db.execute(
        `SELECT i.invoice_number, i.due_date, i.status, GREATEST(i.amount_due - i.amount_paid, 0) AS balance,
          t.full_name AS tenant_name
         FROM invoices i
         JOIN leases l ON l.id = i.lease_id
         JOIN tenants t ON t.id = l.tenant_id
         WHERE i.status IN ('Unpaid', 'PartiallyPaid', 'Overdue') ${scoped ? 'AND i.organization_id = ?' : ''}
         ORDER BY i.due_date ASC
         LIMIT 3`,
        scoped ? [organizationId] : [],
      ),
      db.execute(
        `SELECT mr.id, mr.category, mr.priority, mr.status, u.unit_number, p.title AS property_title
         FROM maintenance_requests mr
         JOIN units u ON u.id = mr.unit_id
         JOIN properties p ON p.id = u.property_id
         WHERE mr.status NOT IN ('Closed', 'Rejected') ${scoped ? 'AND mr.organization_id = ?' : ''}
         ORDER BY FIELD(mr.priority, 'Urgent', 'Normal', 'Low'), mr.updated_at DESC
         LIMIT 3`,
        scoped ? [organizationId] : [],
      ),
      // Lightweight counts backing the first-time onboarding checklist - "has this org
      // invited anyone beyond the owner, added any tenants yet" - reusing this same
      // already-parallel query batch rather than a separate endpoint.
      db.execute(
        `SELECT COUNT(*) AS user_count FROM users
         WHERE is_platform_admin = 0 AND status != 'Invited' ${scoped ? 'AND organization_id = ?' : ''}`,
        scoped ? [organizationId] : [],
      ),
      db.execute(
        `SELECT COUNT(*) AS tenant_count FROM tenants ${scoped ? 'WHERE organization_id = ?' : ''}`,
        scoped ? [organizationId] : [],
      ),
    ])

  const property = propertyStats[0] || {}
  const unit = unitStats[0] || {}
  const invoice = invoiceStats[0] || {}
  const maintenance = maintenanceStats[0] || {}
  const team = teamStats[0] || {}
  const tenant = tenantStats[0] || {}
  const unitCount = numberValue(unit.unit_count)
  const occupiedUnits = numberValue(unit.occupied_units)
  const occupancyRate = unitCount ? Math.round((occupiedUnits / unitCount) * 1000) / 10 : 0
  const collectionRate = numberValue(invoice.billed_amount)
    ? Math.round((numberValue(invoice.collected_amount) / numberValue(invoice.billed_amount)) * 1000) / 10
    : 0

  return {
    metrics: [
      {
        key: 'portfolioValue',
        label: 'Portfolio value',
        value: money(unit.sale_inventory_value),
        helper: `${money(unit.expected_monthly_rent)} expected monthly rent`,
      },
      {
        key: 'activeListings',
        label: 'Active listings',
        value: String(numberValue(property.active_properties)),
        helper: `${numberValue(unit.vacant_units)} vacant units ready`,
      },
      {
        key: 'occupancyRate',
        label: 'Occupancy rate',
        value: `${occupancyRate}%`,
        helper: `${occupiedUnits} of ${unitCount} active units occupied`,
      },
      {
        key: 'openWorkOrders',
        label: 'Open work orders',
        value: String(numberValue(maintenance.open_requests)),
        helper: `${numberValue(maintenance.urgent_requests)} urgent requests`,
      },
    ],
    financials: {
      month: selectedPeriod?.month || null,
      expectedMonthlyRent: numberValue(unit.expected_monthly_rent),
      billedAmount: numberValue(invoice.billed_amount),
      collectedAmount: numberValue(invoice.collected_amount),
      outstandingAmount: numberValue(invoice.outstanding_amount),
      collectionRate,
      overdueInvoices: numberValue(invoice.overdue_invoices),
    },
    inventory: {
      propertyCount: numberValue(property.property_count),
      activeProperties: numberValue(property.active_properties),
      unitCount,
      occupiedUnits,
      vacantUnits: numberValue(unit.vacant_units),
      maintenanceUnits: numberValue(unit.maintenance_units),
      occupancyRate,
    },
    onboarding: {
      propertyCount: numberValue(property.property_count),
      unitCount,
      teamSize: numberValue(team.user_count),
      tenantCount: numberValue(tenant.tenant_count),
    },
    activities: [
      ...leaseRows.map((lease) => ({
        title: `Lease ${lease.status.toLowerCase()}`,
        detail: `${lease.tenant_name} · ${lease.property_title} ${lease.unit_number}`,
        time: lease.end_date ? `Ends ${new Date(lease.end_date).toISOString().slice(0, 10)}` : 'No end date',
      })),
      ...invoiceRows.map((invoiceRow) => ({
        title: invoiceRow.status === 'Overdue' ? 'Overdue invoice' : 'Invoice follow-up',
        detail: `${invoiceRow.tenant_name} · ${money(invoiceRow.balance)}`,
        time: invoiceRow.due_date ? `Due ${new Date(invoiceRow.due_date).toISOString().slice(0, 10)}` : invoiceRow.invoice_number,
      })),
      ...maintenanceRows.map((request) => ({
        title: `${request.priority} maintenance`,
        detail: `${request.property_title} ${request.unit_number} · ${request.category}`,
        time: request.status,
      })),
    ].slice(0, 6),
    inbox: [
      {
        label: `${numberValue(invoice.overdue_invoices)} overdue invoices`,
        path: '/rent',
      },
      {
        label: `${numberValue(maintenance.open_requests)} maintenance requests`,
        path: '/maintenance',
      },
    ],
  }
}
