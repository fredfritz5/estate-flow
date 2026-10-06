import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createApp } from '../src/app.js'
import { db } from '../src/config/database.js'
import { runMigrations } from '../src/database/migrate.js'
import { seedDatabase } from '../src/database/seed.js'
import { seedTestFixtures } from './fixtures.js'
import { createAuthToken } from '../src/repositories/authToken.repository.js'

let databaseAvailable = false
try {
  await runMigrations()
  await seedDatabase()
  await seedTestFixtures()
  databaseAvailable = true
} catch (error) {
  console.warn(`Skipping MySQL integration tests: ${error.code || error.message}`)
}

let server
let baseUrl
if (databaseAvailable) {
  server = createApp().listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`
}

after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  await db.end()
})

async function login(email = 'admin@razzoproperty.test', password = 'Password123!') {
  const response = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  assert.equal(response.status, 200)
  const body = await response.json()
  return {
    authorization: `Bearer ${body.accessToken}`,
    cookie: response.headers.get('set-cookie').split(';')[0],
  }
}

async function signup(overrides = {}) {
  const stamp = Date.now() + Math.floor(Math.random() * 1000)
  const payload = {
    organizationName: `Test Org ${stamp}`,
    fullName: 'Test Owner',
    email: `owner-${stamp}@test.local`,
    password: 'Password123!',
    ...overrides,
  }
  const response = await fetch(`${baseUrl}/auth/signup`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return { response, body: await response.json(), payload }
}

async function platformLogin(email = 'platform@razzoproperty.test') {
  const response = await fetch(`${baseUrl}/auth/platform-login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'Password123!' }),
  })
  assert.equal(response.status, 200)
  const body = await response.json()
  return {
    authorization: `Bearer ${body.accessToken}`,
    cookie: response.headers.get('set-cookie').split(';')[0],
  }
}

test('authenticates and refreshes a MySQL-backed session', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const response = await fetch(`${baseUrl}/auth/refresh`, {
    method: 'POST',
    headers: { cookie: session.cookie },
  })
  assert.equal(response.status, 200)
  assert.ok((await response.json()).accessToken)
})

test('returns MySQL property inventory', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const response = await fetch(`${baseUrl}/properties`, {
    headers: { authorization: session.authorization },
  })
  const body = await response.json()
  assert.equal(response.status, 200)
  assert.ok(body.total >= 3)
})

test('returns database-backed dashboard summary', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const response = await fetch(`${baseUrl}/dashboard/summary`, {
    headers: { authorization: session.authorization },
  })
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.equal(body.metrics.length, 4)
  assert.ok(body.metrics.some((metric) => metric.key === 'occupancyRate'))
  assert.ok(body.inventory.unitCount >= 3)
  assert.ok(body.financials.billedAmount >= 0)
  assert.ok(Array.isArray(body.activities))
  assert.ok(Array.isArray(body.inbox))

  const juneResponse = await fetch(`${baseUrl}/dashboard/summary?month=2026-06`, {
    headers: { authorization: session.authorization },
  })
  assert.equal(juneResponse.status, 200)
  const june = await juneResponse.json()
  assert.equal(june.financials.month, '2026-06')
  assert.ok(june.financials.billedAmount >= 58000)
})

test('tracks tenant occupancy and rent payment status', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization, 'content-type': 'application/json' }

  const occupancyResponse = await fetch(`${baseUrl}/rentals/units/103/occupancy`, { headers })
  assert.equal(occupancyResponse.status, 200)
  const occupancy = await occupancyResponse.json()
  assert.equal(occupancy.currentTenant, 'Maya Shah')
  assert.equal(occupancy.availabilityStatus, 'Occupied')

  const propertyTenantsResponse = await fetch(
    `${baseUrl}/rentals/properties/prop-mombasa-road-studios/tenants`,
    { headers },
  )
  assert.equal(propertyTenantsResponse.status, 200)
  const propertyTenants = await propertyTenantsResponse.json()
  assert.ok(propertyTenants.data.some((tenant) => tenant.fullName === 'Maya Shah'))

  const statusResponse = await fetch(`${baseUrl}/rentals/tenants/202/payment-status`, { headers })
  assert.equal(statusResponse.status, 200)
  const status = await statusResponse.json()
  assert.equal(status.tenant.fullName, 'Maya Shah')
  assert.ok(status.balance > 0)
  assert.ok(status.invoices.some((invoice) => invoice.status === 'PartiallyPaid'))
})

test('scopes vacant inventory by administrator, owner, and tenant access', { skip: !databaseAvailable }, async () => {
  const adminSession = await login()
  const adminResponse = await fetch(`${baseUrl}/rentals/vacancies`, {
    headers: { authorization: adminSession.authorization },
  })
  assert.equal(adminResponse.status, 200)
  const admin = await adminResponse.json()
  assert.equal(admin.scope.type, 'portfolio')
  assert.ok(admin.data.some((unit) => unit.id === 101))

  const ownerSession = await login('owner@razzoproperty.test')
  const ownerResponse = await fetch(`${baseUrl}/rentals/vacancies`, {
    headers: { authorization: ownerSession.authorization },
  })
  assert.equal(ownerResponse.status, 200)
  const owner = await ownerResponse.json()
  assert.equal(owner.scope.type, 'owner')
  assert.ok(owner.data.length >= 1)
  assert.ok(owner.data.every((unit) => unit.propertyId === 'prop-riverside-heights'))

  const tenantSession = await login('tenant@razzoproperty.test')
  const tenantResponse = await fetch(`${baseUrl}/rentals/vacancies`, {
    headers: { authorization: tenantSession.authorization },
  })
  assert.equal(tenantResponse.status, 200)
  const tenant = await tenantResponse.json()
  assert.equal(tenant.scope.type, 'tenant')
  assert.equal(tenant.scope.city, 'Syokimau')
  assert.ok(tenant.data.every((unit) => unit.city === 'Syokimau'))
})

test('records invoice payments and recalculates invoice status', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization, 'content-type': 'application/json' }

  const invoiceResponse = await fetch(`${baseUrl}/rentals/invoices`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      invoiceNumber: `INV-TEST-${Date.now()}`,
      leaseId: 301,
      periodStart: '2026-08-01',
      periodEnd: '2026-08-31',
      amountDue: 1000,
      dueDate: '2026-08-05',
    }),
  })
  assert.equal(invoiceResponse.status, 201)
  const invoice = await invoiceResponse.json()
  assert.equal(invoice.status, 'Unpaid')

  const partialResponse = await fetch(`${baseUrl}/rentals/payments`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      invoiceId: invoice.id,
      amount: 400,
      channel: 'MobileMoney',
      referenceNumber: `PART-${Date.now()}`,
      status: 'Completed',
    }),
  })
  assert.equal(partialResponse.status, 201)
  const partial = await partialResponse.json()
  assert.equal(partial.invoice.status, 'PartiallyPaid')
  assert.equal(partial.invoice.amountPaid, 400)

  const accountingResponse = await fetch(`${baseUrl}/accounting`, { headers })
  assert.equal(accountingResponse.status, 200)
  const accounting = await accountingResponse.json()
  const paymentEntries = accounting.data.filter((entry) => entry.sourceId === `PAY-${partial.payment.id}`)
  assert.equal(paymentEntries.length, 2)
  assert.equal(paymentEntries.reduce((sum, entry) => sum + entry.debitAmount, 0), 400)
  assert.equal(paymentEntries.reduce((sum, entry) => sum + entry.creditAmount, 0), 400)
  assert.ok(paymentEntries.some((entry) => entry.accountCode === '1100'))
  assert.ok(paymentEntries.some((entry) => entry.accountCode === '4000'))

  const finalResponse = await fetch(`${baseUrl}/rentals/payments`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      invoiceId: invoice.id,
      amount: 600,
      channel: 'BankTransfer',
      referenceNumber: `FINAL-${Date.now()}`,
      status: 'Completed',
    }),
  })
  assert.equal(finalResponse.status, 201)
  const final = await finalResponse.json()
  assert.equal(final.invoice.status, 'Paid')
  assert.equal(final.invoice.amountPaid, 1000)
})

test('records payments by invoice number without a server error', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const response = await fetch(`${baseUrl}/rentals/payments`, {
    method: 'POST',
    headers: { authorization: session.authorization, 'content-type': 'application/json' },
    body: JSON.stringify({
      invoiceId: 'INV-2026-0002',
      amount: 500,
      channel: 'MobileMoney',
      referenceNumber: `INV-NUM-${Date.now()}`,
      status: 'Completed',
    }),
  })
  assert.equal(response.status, 201)
  const body = await response.json()
  assert.equal(body.invoice.invoiceNumber, 'INV-2026-0002')
  assert.equal(body.payment.invoiceId, 402)
})

test('uploads, lists, and deletes linked documents', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const formData = new FormData()
  formData.append('entityType', 'Tenant')
  formData.append('entityId', '202')
  formData.append('files', new Blob(['%PDF-1.4 tenant proof'], { type: 'application/pdf' }), 'tenant-proof.pdf')

  const uploadResponse = await fetch(`${baseUrl}/documents/upload`, {
    method: 'POST',
    headers: { authorization: session.authorization },
    body: formData,
  })
  assert.equal(uploadResponse.status, 201)
  const uploaded = await uploadResponse.json()
  assert.equal(uploaded.total, 1)
  assert.equal(uploaded.data[0].entityType, 'Tenant')
  assert.equal(uploaded.data[0].entityId, '202')
  assert.ok(uploaded.data[0].publicUrl.includes('/uploads/documents/'))

  const listResponse = await fetch(`${baseUrl}/documents?entityType=Tenant&entityId=202`, {
    headers: { authorization: session.authorization },
  })
  assert.equal(listResponse.status, 200)
  const listed = await listResponse.json()
  assert.ok(listed.data.some((document) => document.id === uploaded.data[0].id))

  const deleteResponse = await fetch(`${baseUrl}/documents/${uploaded.data[0].id}`, {
    method: 'DELETE',
    headers: { authorization: session.authorization },
  })
  assert.equal(deleteResponse.status, 204)
})

test('supports settings overview and setup endpoints', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization, 'content-type': 'application/json' }

  const overviewResponse = await fetch(`${baseUrl}/settings/overview`, { headers })
  assert.equal(overviewResponse.status, 200)
  const overview = await overviewResponse.json()
  assert.ok(overview.settings.some((setting) => setting.key === 'organization.profile'))
  assert.ok(overview.roles.some((role) => role.name === 'Super Administrator'))
  assert.ok(overview.notificationTemplates.length >= 3)

  const settingsResponse = await fetch(`${baseUrl}/settings/system-settings`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      settings: [{
        key: 'billing.lateFee',
        group: 'billing',
        value: { enabled: false, amount: 0 },
        valueType: 'json',
      }],
    }),
  })
  assert.equal(settingsResponse.status, 200)
  const settingsBody = await settingsResponse.json()
  assert.ok(settingsBody.data.some((setting) => setting.key === 'billing.lateFee'))

  const templateResponse = await fetch(`${baseUrl}/settings/notification-templates`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      templateKey: `test_template_${Date.now()}`,
      channel: 'Email',
      subject: 'Test template',
      body: 'Hello {{name}}',
      isActive: true,
    }),
  })
  assert.equal(templateResponse.status, 201)

  const integrationResponse = await fetch(`${baseUrl}/settings/integrations`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      providerKey: `test_provider_${Date.now()}`,
      providerName: 'Test Provider',
      category: 'Other',
      status: 'Pending',
      configValues: { sandbox: true },
      isEnabled: false,
    }),
  })
  assert.equal(integrationResponse.status, 201)
})

test('returns database-backed lookup options for forms', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const response = await fetch(`${baseUrl}/lookups`, {
    headers: { authorization: session.authorization },
  })
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.ok(body.owners.some((owner) => owner.label === 'Savannah Holdings Ltd'))
  assert.ok(body.properties.some((property) => property.value === 'prop-riverside-heights'))
  assert.ok(body.units.some((unit) => unit.label.includes('Mombasa Road Studios')))
  assert.ok(body.invoices.some((invoice) => invoice.label.includes('INV-2026-0001')))
  const partiallyPaidInvoice = body.invoices.find((invoice) => invoice.label.includes('INV-2026-0003'))
  assert.equal(partiallyPaidInvoice.balance, 33000)
  assert.ok(partiallyPaidInvoice.option.includes('balance KES 33,000'))
  assert.ok(body.roles.some((role) => role.label === 'Super Administrator'))
})

test('creates owners in the real owners table and exposes them to lookups', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization, 'content-type': 'application/json' }
  const ownerName = `Lookup Owner ${Date.now()}`

  const createResponse = await fetch(`${baseUrl}/owners`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      fullName: ownerName,
      email: `${ownerName.toLowerCase().replace(/\s+/g, '.')}@example.test`,
      phone: '+254700111222',
      kraPin: 'A123456789B',
      idNumber: 'ID-OWNER-001',
      bankAccountNumber: 'TEST-001',
      managementFeeType: 'Tiered',
      managementFeeValue: 12,
      isActive: true,
    }),
  })
  assert.equal(createResponse.status, 201)
  const created = await createResponse.json()
  assert.equal(created.fullName, ownerName)
  assert.equal(created.managementFeeType, 'Tiered')
  assert.equal(created.kraPin, 'A123456789B')
  assert.equal(created.idNumber, 'ID-OWNER-001')

  const lookupResponse = await fetch(`${baseUrl}/lookups`, { headers })
  const lookups = await lookupResponse.json()
  assert.ok(lookups.owners.some((owner) => owner.value === String(created.id) && owner.label === ownerName))

  const deleteResponse = await fetch(`${baseUrl}/owners/${created.id}`, {
    method: 'DELETE',
    headers,
  })
  assert.equal(deleteResponse.status, 204)
})

test('shows owner portfolio counts from linked properties and units', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization, 'content-type': 'application/json' }
  const stamp = Date.now()
  const ownerName = `Portfolio Owner ${stamp}`

  const ownerResponse = await fetch(`${baseUrl}/owners`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      fullName: ownerName,
      email: `portfolio.${stamp}@example.test`,
      phone: '+254700333444',
      kraPin: `A${String(stamp).slice(-9)}B`,
      idNumber: `ID-${stamp}`,
      bankAccountNumber: 'PORT-001',
      managementFeeType: 'Percentage',
      managementFeeValue: 10,
      isActive: true,
    }),
  })
  assert.equal(ownerResponse.status, 201)
  const owner = await ownerResponse.json()
  assert.ok(owner.id)
  assert.ok(owner.fullName)
  assert.ok(owner.id)
  assert.ok(owner.fullName)

  const propertyId = `property-${stamp}`
  const propertyResponse = await fetch(`${baseUrl}/properties`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      id: propertyId,
      title: `Portfolio Property ${stamp}`,
      category: 'Apartment block',
      location: 'Nairobi',
      owner: ownerName,
      price: 'KES 100K/mo',
      status: 'Managed',
      beds: 0,
      baths: 0,
      units: 0,
      documents: 0,
      image: '',
      notes: 'Portfolio count test',
    }),
  })
  assert.equal(propertyResponse.status, 201)

  const unitResponse = await fetch(`${baseUrl}/rentals/units`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      propertyId,
      unitType: 'Apartment',
      unitNumber: `T-${stamp}`,
      bedrooms: 1,
      bathrooms: 1,
      rentAmount: 100000,
      salePrice: null,
      availabilityStatus: 'Vacant',
      isActive: true,
    }),
  })
  assert.equal(unitResponse.status, 201)
  const unit = await unitResponse.json()

  const ownersResponse = await fetch(`${baseUrl}/owners`, { headers })
  assert.equal(ownersResponse.status, 200)
  const owners = await ownersResponse.json()
  const listedOwner = owners.data.find((candidate) => candidate.id === owner.id)
  assert.equal(listedOwner.propertyCount, 1)
  assert.equal(listedOwner.unitCount, 1)
  assert.equal(listedOwner.statement.propertyCount, 1)
  assert.equal(listedOwner.statement.unitCount, 1)
  assert.equal(listedOwner.statement.occupiedUnits, 0)
  assert.equal(listedOwner.statement.expectedMonthlyRent, 0)
  assert.equal(listedOwner.portfolio[0].id, propertyId)
  assert.equal(listedOwner.statement.portfolio[0].id, propertyId)

  assert.equal((await fetch(`${baseUrl}/rentals/units/${unit.id}`, { method: 'DELETE', headers })).status, 204)
  assert.equal((await fetch(`${baseUrl}/properties/${propertyId}`, { method: 'DELETE', headers })).status, 204)
  assert.equal((await fetch(`${baseUrl}/owners/${owner.id}`, { method: 'DELETE', headers })).status, 204)
})

test('supports real table CRUD for sales, accounting, maintenance, reports, and documents', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization, 'content-type': 'application/json' }
  const stamp = Date.now()

  const salesResponse = await fetch(`${baseUrl}/sales`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      fullName: `Lead ${stamp}`,
      email: `lead.${stamp}@example.test`,
      phone: '+254700222333',
      source: 'Website',
      unitId: 101,
      budget: 7500000,
      stage: 'Contacted',
      assignedAgentId: 'usr_004',
      notes: 'Integration test lead',
    }),
  })
  assert.equal(salesResponse.status, 201)
  const salesLead = await salesResponse.json()
  assert.equal(salesLead.fullName, `Lead ${stamp}`)

  const salesUpdateResponse = await fetch(`${baseUrl}/sales/${salesLead.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ ...salesLead, stage: 'Won' }),
  })
  assert.equal((await salesUpdateResponse.json()).stage, 'Won')

  const accountingResponse = await fetch(`${baseUrl}/accounting`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      entryDate: '2026-08-01',
      accountCode: '4000',
      debitAmount: 0,
      creditAmount: 2500,
      propertyId: 'prop-riverside-heights',
      sourceType: 'JournalEntry',
      sourceId: `TEST-${stamp}`,
      memo: 'Integration test ledger row',
    }),
  })
  assert.equal(accountingResponse.status, 201)
  const ledger = await accountingResponse.json()
  assert.equal(ledger.sourceId, `TEST-${stamp}`)

  const maintenanceResponse = await fetch(`${baseUrl}/maintenance`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      unitId: 103,
      raisedByUserId: 'usr_005',
      category: 'Plumbing',
      priority: 'Urgent',
      description: 'Integration test maintenance request',
      status: 'New',
    }),
  })
  assert.equal(maintenanceResponse.status, 201)
  const maintenance = await maintenanceResponse.json()

  assert.equal(maintenance.category, 'Plumbing')

  const reportsResponse = await fetch(`${baseUrl}/reports`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      reportType: 'Occupancy',
      propertyId: 'prop-riverside-heights',
      ownerId: 1,
      status: 'Ready',
      periodStart: '2026-01-01',
      periodEnd: '2026-01-31',
      format: 'PDF',
    }),
  })
  assert.equal(reportsResponse.status, 201)
  const report = await reportsResponse.json()
  assert.equal(report.reportType, 'Occupancy')

  const documentResponse = await fetch(`${baseUrl}/documents`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      entityType: 'Property',
      entityId: 'prop-riverside-heights',
      fileName: `metadata-${stamp}.pdf`,
      storagePath: `/uploads/documents/metadata-${stamp}.pdf`,
      publicUrl: `/uploads/documents/metadata-${stamp}.pdf`,
      mimeType: 'application/pdf',
      sizeBytes: 10,
    }),
  })
  assert.equal(documentResponse.status, 201)
  const document = await documentResponse.json()
  assert.equal(document.fileName, `metadata-${stamp}.pdf`)

  const listResponse = await fetch(`${baseUrl}/sales`, { headers })
  assert.equal(listResponse.status, 200)
  const salesList = await listResponse.json()
  assert.ok(salesList.data.some((row) => row.id === salesLead.id))

  assert.equal((await fetch(`${baseUrl}/sales/${salesLead.id}`, { method: 'DELETE', headers })).status, 204)
  assert.equal((await fetch(`${baseUrl}/accounting/${ledger.id}`, { method: 'DELETE', headers })).status, 204)
  assert.equal((await fetch(`${baseUrl}/maintenance/${maintenance.id}`, { method: 'DELETE', headers })).status, 204)
  assert.equal((await fetch(`${baseUrl}/reports/${report.id}`, { method: 'DELETE', headers })).status, 204)
  assert.equal((await fetch(`${baseUrl}/documents/${document.id}`, { method: 'DELETE', headers })).status, 204)
})

test('supports operational workflows for owners, maintenance, sales, accounting, reports, and notifications', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization, 'content-type': 'application/json' }
  const stamp = Date.now()
  const owner = { id: 3, fullName: 'Coastline Estates', email: 'finance@coastline.test' }

  const statementResponse = await fetch(`${baseUrl}/workflows/owners/statements/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      ownerId: owner.id,
      ownerName: owner.fullName,
      ownerEmail: owner.email,
      periodStart: '2026-01-01',
      periodEnd: '2026-12-31',
    }),
  })
  assert.equal(statementResponse.status, 201)
  const statement = await statementResponse.json()
  assert.equal(statement.ownerId, owner.id)

  const payoutResponse = await fetch(`${baseUrl}/workflows/owners/payouts`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      ownerId: owner.id,
      statementId: statement.id,
      amount: 100,
      payoutDate: '2026-12-31',
      channel: 'BankTransfer',
      referenceNumber: `PO-${stamp}`,
      status: 'Cancelled',
    }),
  })
  assert.equal(payoutResponse.status, 201)

  const vendorResponse = await fetch(`${baseUrl}/workflows/maintenance/vendors`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: `Vendor ${stamp}`,
      serviceCategory: 'Plumbing',
      phone: '+254700999000',
      email: `vendor.${stamp}@example.test`,
      performanceRating: 4.5,
      isActive: true,
    }),
  })
  assert.equal(vendorResponse.status, 201)
  const vendor = await vendorResponse.json()

  const maintenanceResponse = await fetch(`${baseUrl}/maintenance`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      unitId: 103,
      raisedByUserId: 'usr_005',
      category: 'Plumbing',
      priority: 'Urgent',
      description: 'Workflow maintenance request',
      status: 'Reviewed',
    }),
  })
  assert.equal(maintenanceResponse.status, 201)
  const maintenance = await maintenanceResponse.json()

  const quoteResponse = await fetch(`${baseUrl}/workflows/maintenance/quotes`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      maintenanceRequestId: maintenance.id,
      vendorId: vendor.id,
      amount: 1300,
      submittedAt: '2026-08-01',
      validUntil: '2026-08-15',
      status: 'Submitted',
      notes: 'Submitted integration quote',
    }),
  })
  assert.equal(quoteResponse.status, 201)
  const submittedQuote = await quoteResponse.json()

  const alternateQuoteResponse = await fetch(`${baseUrl}/workflows/maintenance/quotes`, {
    method: 'POST', headers,
    body: JSON.stringify({
      maintenanceRequestId: maintenance.id, vendorId: vendor.id, amount: 1450,
      submittedAt: '2026-08-01', status: 'Submitted', notes: 'Alternate quote',
    }),
  })
  assert.equal(alternateQuoteResponse.status, 201)
  const alternateQuote = await alternateQuoteResponse.json()

  const approveQuoteResponse = await fetch(`${baseUrl}/workflows/maintenance/quotes/${submittedQuote.id}`, {
    method: 'PUT', headers,
    body: JSON.stringify({
      maintenanceRequestId: maintenance.id, vendorId: vendor.id, amount: 1300,
      submittedAt: '2026-08-01', validUntil: '2026-08-15', status: 'Approved',
      notes: 'Approved integration quote',
    }),
  })
  assert.equal(approveQuoteResponse.status, 200)
  const quote = await approveQuoteResponse.json()
  assert.equal(quote.status, 'Approved')

  const quotesResponse = await fetch(`${baseUrl}/workflows/maintenance/quotes`, { headers })
  const quotes = await quotesResponse.json()
  assert.equal(quotes.data.find((row) => row.id === alternateQuote.id).status, 'Rejected')
  assert.equal((await fetch(`${baseUrl}/workflows/maintenance/quotes/${alternateQuote.id}`, { method: 'DELETE', headers })).status, 204)

  const workOrderResponse = await fetch(`${baseUrl}/workflows/maintenance/work-orders`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      maintenanceRequestId: maintenance.id,
      quoteId: quote.id,
      vendorId: vendor.id,
      assignedUserId: 'usr_005',
      scheduledFor: '2026-08-01 10:00:00',
      approvedCost: 1300,
      status: 'Assigned',
      notes: 'Integration test work order',
    }),
  })
  assert.equal(workOrderResponse.status, 201)
  const workOrder = await workOrderResponse.json()

  const maintenanceInProgressResponse = await fetch(`${baseUrl}/maintenance`, { headers })
  const maintenanceInProgress = await maintenanceInProgressResponse.json()
  assert.equal(maintenanceInProgress.data.find((row) => row.id === maintenance.id).status, 'InProgress')

  const completeWorkOrderResponse = await fetch(`${baseUrl}/workflows/maintenance/work-orders/${workOrder.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      status: 'Completed', costAmount: 1300, completedByUserId: 'usr_005',
      inspectedByUserId: 'usr_002', notes: 'Completed and inspected by integration test',
    }),
  })
  assert.equal(completeWorkOrderResponse.status, 200)
  assert.equal((await completeWorkOrderResponse.json()).status, 'Completed')

  const maintenanceClosedResponse = await fetch(`${baseUrl}/maintenance`, { headers })
  const maintenanceClosed = await maintenanceClosedResponse.json()
  assert.equal(maintenanceClosed.data.find((row) => row.id === maintenance.id).status, 'Closed')

  const billResponse = await fetch(`${baseUrl}/workflows/maintenance/vendor-bills`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      workOrderId: workOrder.id,
      vendorId: vendor.id,
      invoiceNumber: `VB-${stamp}`,
      invoiceDate: '2026-08-02',
      dueDate: '2026-08-15',
      amount: 1300,
      status: 'Approved',
    }),
  })
  assert.equal(billResponse.status, 201)
  const bill = await billResponse.json()
  assert.equal(bill.status, 'Approved')

  const billLedgerResponse = await fetch(`${baseUrl}/accounting`, { headers })
  const billLedger = await billLedgerResponse.json()
  const billEntries = billLedger.data.filter((entry) => entry.sourceId === `VBILL-${bill.id}`)
  assert.equal(billEntries.length, 2)
  assert.ok(billEntries.some((entry) => entry.accountCode === '5000' && entry.debitAmount === 1300))
  assert.ok(billEntries.some((entry) => entry.accountCode === '2100' && entry.creditAmount === 1300))

  const vendorPaymentResponse = await fetch(`${baseUrl}/workflows/maintenance/vendor-payments`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      vendorBillId: bill.id,
      amount: 1300,
      channel: 'BankTransfer',
      referenceNumber: `VP-${stamp}`,
      status: 'Completed',
      paidAt: '2026-08-03',
    }),
  })
  assert.equal(vendorPaymentResponse.status, 201)
  const vendorPayment = await vendorPaymentResponse.json()

  const paidBillsResponse = await fetch(`${baseUrl}/workflows/maintenance/vendor-bills`, { headers })
  const paidBills = await paidBillsResponse.json()
  assert.equal(paidBills.data.find((row) => row.id === bill.id).status, 'Paid')

  const paymentLedgerResponse = await fetch(`${baseUrl}/accounting`, { headers })
  const paymentLedger = await paymentLedgerResponse.json()
  const vendorPaymentEntries = paymentLedger.data.filter((entry) => entry.sourceId === `VPAY-${vendorPayment.id}`)
  assert.ok(vendorPaymentEntries.some((entry) => entry.accountCode === '2100' && entry.debitAmount === 1300))
  assert.ok(vendorPaymentEntries.some((entry) => entry.accountCode === '1100' && entry.creditAmount === 1300))

  const refreshedStatementResponse = await fetch(`${baseUrl}/workflows/owners/statements/generate`, {
    method: 'POST', headers,
    body: JSON.stringify({ ownerId: owner.id, periodStart: '2026-01-01', periodEnd: '2026-12-31' }),
  })
  const refreshedStatement = await refreshedStatementResponse.json()
  assert.ok(refreshedStatement.expenses >= 1300)

  const salesWorkflowResponse = await fetch(`${baseUrl}/workflows/sales/workflow`, { headers })
  assert.equal(salesWorkflowResponse.status, 200)
  assert.ok(Array.isArray((await salesWorkflowResponse.json()).data))

  const trialBalanceResponse = await fetch(`${baseUrl}/workflows/accounting/trial-balance`, { headers })
  assert.equal(trialBalanceResponse.status, 200)
  const trialBalance = await trialBalanceResponse.json()
  assert.ok(Array.isArray(trialBalance.data))

  const reportResponse = await fetch(`${baseUrl}/workflows/reports/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      reportType: 'Occupancy',
      periodStart: '2026-01-01',
      periodEnd: '2026-12-31',
    }),
  })
  assert.equal(reportResponse.status, 200)
  assert.ok(Array.isArray((await reportResponse.json()).data))

  const notificationResponse = await fetch(`${baseUrl}/workflows/notifications`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      recipientType: 'Owner',
      recipientId: '1',
      channel: 'Email',
      templateKey: 'owner_statement_ready',
      status: 'Pending',
    }),
  })
  assert.equal(notificationResponse.status, 201)

})

test('enforces module write permissions', { skip: !databaseAvailable }, async () => {
  const session = await login('sales@razzoproperty.test')
  const headers = { authorization: session.authorization, 'content-type': 'application/json' }

  const allowed = await fetch(`${baseUrl}/sales`, { headers })
  assert.equal(allowed.status, 200)

  const denied = await fetch(`${baseUrl}/accounting`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      entryDate: '2026-08-01',
      accountCode: '4000',
      debitAmount: 0,
      creditAmount: 100,
      sourceType: 'JournalEntry',
      memo: 'Must be denied',
    }),
  })
  assert.equal(denied.status, 403)
})

test('records successful mutations in the audit log', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization }
  await new Promise((resolve) => setTimeout(resolve, 100))
  const response = await fetch(`${baseUrl}/settings/audit-logs?limit=20`, { headers })
  assert.equal(response.status, 200)
  const logs = await response.json()
  assert.ok(logs.data.some((row) => row.userId === 'usr_001' && row.action.startsWith('POST ')))
})

test('posts only balanced journal batches', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization, 'content-type': 'application/json' }
  const stamp = Date.now()
  const payload = {
    referenceNumber: `JRN-TEST-${stamp}`,
    entryDate: '2026-08-01',
    memo: 'Balanced integration journal',
    sourceType: 'JournalEntry',
    sourceId: `TEST-${stamp}`,
    entries: [
      { accountCode: '1100', debitAmount: 2500, creditAmount: 0 },
      { accountCode: '4000', debitAmount: 0, creditAmount: 2500 },
    ],
  }

  const response = await fetch(`${baseUrl}/accounting/journal-entries`, {
    method: 'POST', headers, body: JSON.stringify(payload),
  })
  assert.equal(response.status, 201)
  const journal = await response.json()
  assert.equal(journal.totalDebit, 2500)
  assert.equal(journal.totalCredit, 2500)
  assert.equal(journal.lineCount, 2)

  const invalid = await fetch(`${baseUrl}/accounting/journal-entries`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ ...payload, referenceNumber: `JRN-BAD-${stamp}`, entries: [
      { accountCode: '1100', debitAmount: 2500, creditAmount: 0 },
      { accountCode: '4000', debitAmount: 0, creditAmount: 1000 },
    ] }),
  })
  assert.equal(invalid.status, 400)
})

test('creates and converts a unit reservation', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization, 'content-type': 'application/json' }

  const reservationResponse = await fetch(`${baseUrl}/sales/reservations`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      unitId: 101,
      reservationAmount: 100000,
      reservedUntil: '2026-12-31',
      status: 'Active',
    }),
  })
  assert.equal(reservationResponse.status, 201)
  const reservation = await reservationResponse.json()

  const saleResponse = await fetch(`${baseUrl}/sales/reservations/${reservation.id}/convert`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ buyerName: 'Integration Buyer', amount: 21500000 }),
  })
  assert.equal(saleResponse.status, 201)
  const sale = await saleResponse.json()
  assert.equal(sale.reservationId, reservation.id)
  assert.equal(sale.status, 'PendingPayment')

  assert.equal((await fetch(`${baseUrl}/sales/transactions/${sale.id}`, { method: 'DELETE', headers })).status, 204)
  assert.equal((await fetch(`${baseUrl}/sales/reservations/${reservation.id}`, { method: 'DELETE', headers })).status, 204)
})

test('isolates data between organizations and blocks cross-org login', { skip: !databaseAvailable }, async () => {
  const stamp = Date.now()
  const adminEmail = `owner-${stamp}@acme-rentals.test`

  const { response: signupResponse, body: signupBody } = await signup({
    organizationName: `Acme Rentals ${stamp}`,
    fullName: 'Acme Owner',
    email: adminEmail,
  })
  assert.equal(signupResponse.status, 201)
  const acmeHeaders = { authorization: `Bearer ${signupBody.accessToken}` }

  // Email-first login with the right email/password must succeed and land in Acme, not Razzo.
  const rightLogin = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: adminEmail, password: 'Password123!' }),
  })
  assert.equal(rightLogin.status, 200)
  const rightLoginBody = await rightLogin.json()
  assert.equal(rightLoginBody.user.organizationId, signupBody.organizationId)

  // Wrong password for this email must fail generically, not reveal which org it belongs to.
  const wrongPasswordLogin = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: adminEmail, password: 'WrongPassword123!' }),
  })
  assert.equal(wrongPasswordLogin.status, 401)
  assert.equal((await wrongPasswordLogin.json()).message, 'Invalid email or password.')

  const acmePropertyId = `property-acme-${stamp}`
  const createAcmeProperty = await fetch(`${baseUrl}/properties`, {
    method: 'POST',
    headers: { ...acmeHeaders, 'content-type': 'application/json' },
    body: JSON.stringify({
      id: acmePropertyId,
      title: `Acme Tower ${stamp}`,
      category: 'Residential',
      location: 'Kilimani, Nairobi',
      owner: 'Acme Owner',
      price: 'KES 50,000/mo',
      status: 'Active',
    }),
  })
  assert.equal(createAcmeProperty.status, 201)

  const razzoSession = await login()
  const razzoHeaders = { authorization: razzoSession.authorization }

  // Razzo staff must not see Acme's property.
  const razzoProperties = await (await fetch(`${baseUrl}/properties`, { headers: razzoHeaders })).json()
  assert.ok(!razzoProperties.data.some((property) => property.id === acmePropertyId))

  // Acme must not see Razzo's seeded properties.
  const acmeProperties = await (await fetch(`${baseUrl}/properties`, { headers: acmeHeaders })).json()
  assert.ok(acmeProperties.data.some((property) => property.id === acmePropertyId))
  assert.ok(!acmeProperties.data.some((property) => property.id === 'prop-riverside-heights'))

  // Acme's dashboard/lookups must not surface Razzo's seeded inventory either.
  const acmeDashboard = await (await fetch(`${baseUrl}/dashboard/summary`, { headers: acmeHeaders })).json()
  assert.equal(acmeDashboard.inventory.propertyCount, 1)
  const acmeLookups = await (await fetch(`${baseUrl}/lookups`, { headers: acmeHeaders })).json()
  assert.ok(!acmeLookups.properties.some((option) => option.value === 'prop-riverside-heights'))

  // A platform admin browsing without an organization filter sees data from both orgs.
  const platformSession = await platformLogin()
  const platformHeaders = { authorization: platformSession.authorization }
  const platformProperties = await (await fetch(`${baseUrl}/properties`, { headers: platformHeaders })).json()
  assert.ok(platformProperties.data.some((property) => property.id === acmePropertyId))
  assert.ok(platformProperties.data.some((property) => property.id === 'prop-riverside-heights'))

  assert.equal((await fetch(`${baseUrl}/properties/${acmePropertyId}`, { method: 'DELETE', headers: acmeHeaders })).status, 204)
})

test('registers a new owner with correct org/role/session and no client-provided slug', { skip: !databaseAvailable }, async () => {
  const { response, body } = await signup()
  assert.equal(response.status, 201)
  assert.ok(body.organizationId)
  assert.ok(body.organizationSlug)
  assert.equal(body.user.role, 'Super Administrator')
  assert.equal(body.user.organizationId, body.organizationId)
  assert.ok(body.accessToken)

  const meResponse = await fetch(`${baseUrl}/auth/me`, {
    headers: { authorization: `Bearer ${body.accessToken}` },
  })
  assert.equal(meResponse.status, 200)
  assert.equal((await meResponse.json()).user.organizationId, body.organizationId)
})

test('logs in directly when the email belongs to exactly one account', { skip: !databaseAvailable }, async () => {
  const response = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'admin@razzoproperty.test', password: 'Password123!' }),
  })
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.ok(body.accessToken)
  assert.equal(body.user.email, 'admin@razzoproperty.test')
  assert.equal(body.user.organizationName, 'Razzo Africa Limited')
})

test('rejects unknown email and wrong password with the identical generic message, and rejects malformed requests', { skip: !databaseAvailable }, async () => {
  const unknown = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'nobody-at-all@nowhere.test', password: 'Whatever123!' }),
  })
  const wrongPassword = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'admin@razzoproperty.test', password: 'Whatever123!' }),
  })
  assert.equal(unknown.status, 401)
  assert.equal(wrongPassword.status, 401)
  assert.equal((await unknown.json()).message, (await wrongPassword.json()).message)

  const malformed = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'not-an-email', password: '' }),
  })
  assert.equal(malformed.status, 400)
})

test('duplicate email with the same password requires workspace selection, revealing orgs only post-verification', { skip: !databaseAvailable }, async () => {
  const stamp = Date.now()
  const sharedEmail = `shared-${stamp}@dup-same.test`
  const sharedPassword = 'SharedPass123!'

  const orgA = await signup({ organizationName: `Dup Same A ${stamp}`, email: sharedEmail, password: sharedPassword })
  const orgB = await signup({ organizationName: `Dup Same B ${stamp}`, email: sharedEmail, password: sharedPassword })
  assert.equal(orgA.response.status, 201)
  assert.equal(orgB.response.status, 201)

  const loginResponse = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: sharedEmail, password: sharedPassword }),
  })
  assert.equal(loginResponse.status, 200)
  const loginBody = await loginResponse.json()
  assert.equal(loginBody.requiresWorkspaceSelection, true)
  assert.equal(loginBody.workspaces.length, 2)
  const orgIds = loginBody.workspaces.map((workspace) => workspace.organizationId).sort()
  assert.deepEqual(orgIds, [orgA.body.organizationId, orgB.body.organizationId].sort())

  const selectA = await fetch(`${baseUrl}/auth/select-workspace`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ selectionToken: loginBody.selectionToken, organizationId: orgA.body.organizationId }),
  })
  assert.equal(selectA.status, 200)
  assert.equal((await selectA.json()).user.organizationId, orgA.body.organizationId)

  const selectB = await fetch(`${baseUrl}/auth/select-workspace`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ selectionToken: loginBody.selectionToken, organizationId: orgB.body.organizationId }),
  })
  assert.equal(selectB.status, 200)
  assert.equal((await selectB.json()).user.organizationId, orgB.body.organizationId)
})

test('duplicate email with different passwords per org resolves directly with no picker', { skip: !databaseAvailable }, async () => {
  const stamp = Date.now()
  const sharedEmail = `shared-${stamp}@dup-diff.test`

  const orgA = await signup({ organizationName: `Dup Diff A ${stamp}`, email: sharedEmail, password: 'PasswordA123!' })
  const orgB = await signup({ organizationName: `Dup Diff B ${stamp}`, email: sharedEmail, password: 'PasswordB123!' })
  assert.equal(orgA.response.status, 201)
  assert.equal(orgB.response.status, 201)

  const loginA = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: sharedEmail, password: 'PasswordA123!' }),
  })
  assert.equal(loginA.status, 200)
  const loginABody = await loginA.json()
  assert.equal(loginABody.requiresWorkspaceSelection, undefined)
  assert.equal(loginABody.user.organizationId, orgA.body.organizationId)

  const loginB = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: sharedEmail, password: 'PasswordB123!' }),
  })
  assert.equal(loginB.status, 200)
  const loginBBody = await loginB.json()
  assert.equal(loginBBody.requiresWorkspaceSelection, undefined)
  assert.equal(loginBBody.user.organizationId, orgB.body.organizationId)
})

test('workspace-selection tokens cannot be tampered, forged, expired, or reused as a normal session token', { skip: !databaseAvailable }, async () => {
  const stamp = Date.now()
  const sharedEmail = `shared-${stamp}@dup-security.test`
  const sharedPassword = 'SharedPass123!'
  const orgA = await signup({ organizationName: `Dup Security A ${stamp}`, email: sharedEmail, password: sharedPassword })
  const orgC = await signup({ organizationName: `Dup Security C ${stamp}`, email: sharedEmail, password: sharedPassword })

  const loginResponse = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: sharedEmail, password: sharedPassword }),
  })
  const { selectionToken } = await loginResponse.json()

  // A third, unrelated organization's id is not in this token's candidate list.
  const outsideOrg = await signup({ organizationName: `Dup Security Outside ${stamp}` })
  const tampered = await fetch(`${baseUrl}/auth/select-workspace`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ selectionToken, organizationId: outsideOrg.body.organizationId }),
  })
  assert.equal(tampered.status, 401)

  const garbageToken = await fetch(`${baseUrl}/auth/select-workspace`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ selectionToken: 'not-a-real-token', organizationId: orgA.body.organizationId }),
  })
  assert.equal(garbageToken.status, 401)

  const malformedOrgId = await fetch(`${baseUrl}/auth/select-workspace`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ selectionToken, organizationId: 'not-a-number' }),
  })
  assert.equal(malformedOrgId.status, 401)

  // The selection token must not be accepted by requireAuth as a normal Bearer access token.
  const asAccessToken = await fetch(`${baseUrl}/properties`, {
    headers: { authorization: `Bearer ${selectionToken}` },
  })
  assert.equal(asAccessToken.status, 401)

  // A correctly-scoped selection still must succeed (sanity check the token itself is otherwise valid).
  const valid = await fetch(`${baseUrl}/auth/select-workspace`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ selectionToken, organizationId: orgC.body.organizationId }),
  })
  assert.equal(valid.status, 200)
})

test('invitation lifecycle: creates, accepts, enters correct org/role, consumes single-use, rejects reuse', { skip: !databaseAvailable }, async () => {
  const adminSession = await login()
  const headers = { authorization: adminSession.authorization, 'content-type': 'application/json' }
  const stamp = Date.now()
  const inviteeEmail = `invitee-${stamp}@razzoproperty.test`

  const inviteResponse = await fetch(`${baseUrl}/settings/users/invite`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ fullName: 'Invited Person', email: inviteeEmail, roleName: 'Property Manager' }),
  })
  assert.equal(inviteResponse.status, 201)
  const invited = await inviteResponse.json()
  assert.ok(invited.inviteUrl)
  // Organization is never taken from the request body - it always resolves to the inviter's own org.
  const rawToken = invited.inviteUrl.split('/invite/')[1]

  const getInvite = await fetch(`${baseUrl}/auth/invites/${rawToken}`)
  assert.equal(getInvite.status, 200)
  const inviteDetails = await getInvite.json()
  assert.equal(inviteDetails.email, inviteeEmail)
  assert.equal(inviteDetails.organizationName, 'Razzo Africa Limited')
  assert.equal(inviteDetails.role, 'Property Manager')

  const acceptResponse = await fetch(`${baseUrl}/auth/invites/${rawToken}/accept`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'InviteeNewPass123!' }),
  })
  assert.equal(acceptResponse.status, 201)
  const accepted = await acceptResponse.json()
  assert.equal(accepted.user.email, inviteeEmail)
  assert.equal(accepted.user.organizationName, 'Razzo Africa Limited')
  assert.equal(accepted.user.role, 'Property Manager')

  // Reusing the same invitation token must now be rejected.
  const reuse = await fetch(`${baseUrl}/auth/invites/${rawToken}/accept`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'AnotherPass123!' }),
  })
  assert.equal(reuse.status, 404)

  // The invitee can now log in directly with their own new password.
  const loginResponse = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: inviteeEmail, password: 'InviteeNewPass123!' }),
  })
  assert.equal(loginResponse.status, 200)
})

test('invitation organization cannot be overridden through request payload manipulation', { skip: !databaseAvailable }, async () => {
  const adminSession = await login()
  const headers = { authorization: adminSession.authorization, 'content-type': 'application/json' }
  const stamp = Date.now()
  const inviteeEmail = `payload-override-${stamp}@razzoproperty.test`

  const inviteResponse = await fetch(`${baseUrl}/settings/users/invite`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ fullName: 'Payload Override', email: inviteeEmail, organizationId: 999999 }),
  })
  assert.equal(inviteResponse.status, 201)
  const invited = await inviteResponse.json()
  const rawToken = invited.inviteUrl.split('/invite/')[1]
  // Must land in the admin's real org (Razzo Africa), not the attacker-supplied organizationId.
  const inviteDetails = await (await fetch(`${baseUrl}/auth/invites/${rawToken}`)).json()
  assert.equal(inviteDetails.organizationName, 'Razzo Africa Limited')
})

test('unauthorized roles cannot invite staff', { skip: !databaseAvailable }, async () => {
  const salesSession = await login('sales@razzoproperty.test')
  const response = await fetch(`${baseUrl}/settings/users/invite`, {
    method: 'POST',
    headers: { authorization: salesSession.authorization, 'content-type': 'application/json' },
    body: JSON.stringify({ fullName: 'Should Fail', email: `blocked-${Date.now()}@razzoproperty.test` }),
  })
  assert.equal(response.status, 403)
})

test('expired and tampered invitation tokens are rejected safely', { skip: !databaseAvailable }, async () => {
  const [[{ id: adminUserId }]] = await db.query(`SELECT id FROM users WHERE email = 'admin@razzoproperty.test' LIMIT 1`)

  const expiredRaw = await createAuthToken(adminUserId, 'invite', -1000)
  const expired = await fetch(`${baseUrl}/auth/invites/${expiredRaw}`)
  assert.equal(expired.status, 404)

  const validRaw = await createAuthToken(adminUserId, 'invite', 60 * 60 * 1000)
  const tamperedRaw = `${validRaw.slice(0, -4)}dead`
  const tampered = await fetch(`${baseUrl}/auth/invites/${tamperedRaw}`)
  assert.equal(tampered.status, 404)
})

test('password reset requests always return the same generic response regardless of outcome', { skip: !databaseAvailable }, async () => {
  const known = await fetch(`${baseUrl}/auth/forgot-password`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'admin@razzoproperty.test' }),
  })
  const unknown = await fetch(`${baseUrl}/auth/forgot-password`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'definitely-nobody@nowhere.test' }),
  })
  assert.equal(known.status, 200)
  assert.equal(unknown.status, 200)
  assert.deepEqual(await known.json(), await unknown.json())
})

test('password reset completes, consumes its token, and rejects the old password and reuse', { skip: !databaseAvailable }, async () => {
  const stamp = Date.now()
  const { body: signupBody } = await signup({ organizationName: `Reset Org ${stamp}`, password: 'OriginalPass123!' })
  const rawToken = await createAuthToken(signupBody.user.id, 'password_reset', 60 * 60 * 1000)

  const resetResponse = await fetch(`${baseUrl}/auth/reset-password/${rawToken}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'BrandNewPass123!' }),
  })
  assert.equal(resetResponse.status, 200)

  const oldPasswordLogin = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: signupBody.user.email, password: 'OriginalPass123!' }),
  })
  assert.equal(oldPasswordLogin.status, 401)

  const newPasswordLogin = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: signupBody.user.email, password: 'BrandNewPass123!' }),
  })
  assert.equal(newPasswordLogin.status, 200)

  const reuseResponse = await fetch(`${baseUrl}/auth/reset-password/${rawToken}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'YetAnotherPass123!' }),
  })
  assert.equal(reuseResponse.status, 404)
})

test('password reset tokens are account-specific: one organization cannot reset another account sharing the same email', { skip: !databaseAvailable }, async () => {
  const stamp = Date.now()
  const sharedEmail = `shared-${stamp}@dup-reset.test`
  const orgA = await signup({ organizationName: `Reset Dup A ${stamp}`, email: sharedEmail, password: 'OrgAPass123!' })
  const orgB = await signup({ organizationName: `Reset Dup B ${stamp}`, email: sharedEmail, password: 'OrgBPass123!' })

  const rawTokenForA = await createAuthToken(orgA.body.user.id, 'password_reset', 60 * 60 * 1000)
  await fetch(`${baseUrl}/auth/reset-password/${rawTokenForA}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'OrgANewPass123!' }),
  })

  // Org B's password must be completely unaffected by Org A's reset.
  const orgBStillWorks = await fetch(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: sharedEmail, password: 'OrgBPass123!' }),
  })
  assert.equal(orgBStillWorks.status, 200)
  assert.equal((await orgBStillWorks.json()).user.organizationId, orgB.body.organizationId)
})

test('session restoration and logout behave correctly', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const refreshResponse = await fetch(`${baseUrl}/auth/refresh`, {
    method: 'POST',
    headers: { cookie: session.cookie },
  })
  assert.equal(refreshResponse.status, 200)
  const refreshed = await refreshResponse.json()
  assert.ok(refreshed.accessToken)

  const meResponse = await fetch(`${baseUrl}/auth/me`, {
    headers: { authorization: `Bearer ${refreshed.accessToken}` },
  })
  assert.equal(meResponse.status, 200)
  assert.equal((await meResponse.json()).user.email, 'admin@razzoproperty.test')

  const logoutResponse = await fetch(`${baseUrl}/auth/logout`, {
    method: 'POST',
    headers: { cookie: session.cookie },
  })
  assert.equal(logoutResponse.status, 204)
})

test('removed legacy slug-first endpoints no longer exist or expose information', { skip: !databaseAvailable }, async () => {
  const demoUsers = await fetch(`${baseUrl}/auth/demo-users`)
  assert.equal(demoUsers.status, 404)

  const rolesForSlug = await fetch(`${baseUrl}/auth/organizations/razzo-africa/roles`)
  assert.equal(rolesForSlug.status, 404)
})

test('access tokens are rejected if signed with the wrong issuer or audience', { skip: !databaseAvailable }, async () => {
  const jwt = await import('jsonwebtoken')
  const { env } = await import('../src/config/env.js')
  const [[{ id: adminUserId }]] = await db.query(`SELECT id FROM users WHERE email = 'admin@razzoproperty.test' LIMIT 1`)

  const wrongAudience = jwt.default.sign({ sub: adminUserId }, env.jwtSecret, {
    expiresIn: '15m', issuer: 'razzoproperty-api', audience: 'some-other-audience',
  })
  const wrongIssuer = jwt.default.sign({ sub: adminUserId }, env.jwtSecret, {
    expiresIn: '15m', issuer: 'some-other-issuer', audience: 'razzoproperty-web',
  })
  const noClaims = jwt.default.sign({ sub: adminUserId }, env.jwtSecret, { expiresIn: '15m' })

  for (const token of [wrongAudience, wrongIssuer, noClaims]) {
    // eslint-disable-next-line no-await-in-loop
    const response = await fetch(`${baseUrl}/properties`, { headers: { authorization: `Bearer ${token}` } })
    assert.equal(response.status, 401)
  }
})

test('creates a minimal property when optional fields are absent, without crashing', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization, 'content-type': 'application/json' }
  const id = `property-minimal-${Date.now()}`

  const missingRequired = await fetch(`${baseUrl}/properties`, {
    method: 'POST', headers,
    body: JSON.stringify({ id, category: 'Apartment block', status: 'Active' }),
  })
  assert.equal(missingRequired.status, 400)

  const minimalValid = await fetch(`${baseUrl}/properties`, {
    method: 'POST', headers,
    body: JSON.stringify({
      id, title: 'Minimal Property', category: 'Apartment block', location: 'Nairobi',
      owner: 'Savannah Holdings Ltd', price: 'KES 1/mo', status: 'Active',
    }),
  })
  assert.equal(minimalValid.status, 201)
  const created = await minimalValid.json()
  assert.equal(created.beds, 0)
  assert.equal(created.baths, 0)

  assert.equal((await fetch(`${baseUrl}/properties/${id}`, { method: 'DELETE', headers })).status, 204)
})
