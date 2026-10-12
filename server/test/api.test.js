import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createApp } from '../src/app.js'
import { db } from '../src/config/database.js'
import { runMigrations } from '../src/database/migrate.js'
import { seedDatabase } from '../src/database/seed.js'
import { seedTestFixtures } from './fixtures.js'
import { createAuthToken } from '../src/repositories/authToken.repository.js'
import { generateModuleTemplate, generateOnboardingTemplate } from '../src/services/bulkImport.service.js'
import ExcelJS from 'exceljs'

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

async function buildOnboardingWorkbookBuffer({ owners = [], properties = [], units = [], tenantsLeases = [] } = {}) {
  const workbook = generateOnboardingTemplate()
  const setRow = (sheetName, rowNum, values) => {
    const sheet = workbook.getWorksheet(sheetName)
    values.forEach((v, i) => { sheet.getCell(rowNum, i + 1).value = v })
  }
  owners.forEach((row, i) => setRow('Owners', 2 + i, row))
  properties.forEach((row, i) => setRow('Properties', 2 + i, row))
  units.forEach((row, i) => setRow('Units', 2 + i, row))
  tenantsLeases.forEach((row, i) => setRow('Tenants & Leases', 2 + i, row))
  const arrayBuffer = await workbook.xlsx.writeBuffer()
  return Buffer.from(arrayBuffer)
}

function importFormData(buffer, filename = 'import.xlsx') {
  const formData = new FormData()
  formData.append('file', new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename)
  return formData
}

const MODULE_SHEET_NAME = { owners: 'Owners', properties: 'Properties', units: 'Units', 'tenants-leases': 'Tenants & Leases', vendors: 'Vendors' }

async function buildModuleWorkbookBuffer(moduleKey, rows) {
  const workbook = generateModuleTemplate(moduleKey === 'tenants-leases' ? 'tenantsLeases' : moduleKey)
  const sheet = workbook.getWorksheet(MODULE_SHEET_NAME[moduleKey])
  rows.forEach((row, i) => row.forEach((value, col) => { sheet.getCell(2 + i, col + 1).value = value }))
  return Buffer.from(await workbook.xlsx.writeBuffer())
}

async function importModule(moduleKey, action, headers, rows, query = '') {
  const buffer = await buildModuleWorkbookBuffer(moduleKey, rows)
  const response = await fetch(`${baseUrl}/imports/${moduleKey}/${action}${query}`, { method: 'POST', headers, body: importFormData(buffer) })
  return { response, body: await response.json() }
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

async function cleanupImportedProperty(headers, title) {
  const propsResponse = await fetch(`${baseUrl}/properties`, { headers })
  const props = (await propsResponse.json()).data.filter((p) => p.title === title)
  for (const property of props) {
    // eslint-disable-next-line no-await-in-loop
    const unitsResponse = await fetch(`${baseUrl}/rentals/units?propertyId=${property.id}`, { headers })
    // eslint-disable-next-line no-await-in-loop
    const units = await unitsResponse.json().catch(() => ({ data: [] }))
    for (const unit of units.data || []) {
      // eslint-disable-next-line no-await-in-loop
      await fetch(`${baseUrl}/rentals/units/${unit.id}`, { method: 'DELETE', headers }).catch(() => {})
    }
    // eslint-disable-next-line no-await-in-loop
    await fetch(`${baseUrl}/properties/${property.id}`, { method: 'DELETE', headers }).catch(() => {})
  }
}

test('bulk import: onboarding template downloads as a valid xlsx with the expected sheets', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const response = await fetch(`${baseUrl}/imports/onboarding/template`, {
    headers: { authorization: session.authorization },
  })
  assert.equal(response.status, 200)
  assert.ok(response.headers.get('content-type').includes('spreadsheetml'))
  const buffer = Buffer.from(await response.arrayBuffer())
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(buffer)
  assert.deepEqual(
    workbook.worksheets.map((s) => s.name),
    ['Owners', 'Properties', 'Units', 'Tenants & Leases'],
  )
  // Row 1 must be headers, with no instruction/example rows above or below it.
  const ownersSheet = workbook.getWorksheet('Owners')
  assert.equal(ownersSheet.getCell(1, 1).value, 'Owner Ref *')
  assert.equal(ownersSheet.getCell(2, 1).value, null) // no pre-filled example data
})

test('bulk import: a valid onboarding workbook creates correctly linked owner/property/units/tenant/lease', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization }
  const stamp = Date.now()
  const title = `Import Test Property ${stamp}`
  // Ref codes are now durable per-organization (not just within one workbook), so every test
  // that shares the seeded admin org must use ref codes unique to itself, the same way emails
  // and titles already are, or it will collide with refs another test registered earlier.
  const buffer = await buildOnboardingWorkbookBuffer({
    owners: [[`OWN-${stamp}`, `Import Owner ${stamp}`, '0711000000', `import-owner-${stamp}@test.local`, 'Percentage', 10]],
    properties: [[`PROP-${stamp}`, title, `OWN-${stamp}`, 'Apartment Block', '', 'Nairobi', 'Westlands', 'Near mall', '', '', '', '', '', '']],
    units: [
      [`UNIT-${stamp}-1`, `PROP-${stamp}`, 'A-01', 'Bedsitter', 8500, 8500, 0, 'Vacant', 'No'],
      [`UNIT-${stamp}-2`, `PROP-${stamp}`, 'A-02', 'One Bedroom Apartment', 15000, 15000, 500, 'Occupied', 'Yes'],
    ],
    tenantsLeases: [[`TEN-${stamp}`, `Import Tenant ${stamp}`, '0700000000', `import-tenant-${stamp}@test.local`, `UNIT-${stamp}-2`, '2026-01-01', '2026-12-31', 15000, 15000, 'Active']],
  })

  const previewResponse = await fetch(`${baseUrl}/imports/onboarding/preview`, {
    method: 'POST', headers, body: importFormData(buffer),
  })
  assert.equal(previewResponse.status, 200)
  const preview = await previewResponse.json()
  assert.equal(preview.ok, true)
  assert.equal(preview.sheets.owners.counts.create, 1)
  assert.equal(preview.sheets.properties.counts.create, 1)
  assert.equal(preview.sheets.units.counts.create, 2)
  assert.equal(preview.sheets.tenantsLeases.counts.create, 1)

  const confirmResponse = await fetch(`${baseUrl}/imports/onboarding/confirm`, {
    method: 'POST', headers, body: importFormData(buffer),
  })
  assert.equal(confirmResponse.status, 201)
  const confirmed = await confirmResponse.json()
  assert.deepEqual(confirmed.created, { owners: 1, properties: 1, units: 2, leases: 1 })

  const propertiesList = await (await fetch(`${baseUrl}/properties`, { headers })).json()
  const created = propertiesList.data.find((p) => p.title === title)
  assert.ok(created)
  assert.equal(created.owner, `Import Owner ${stamp}`)

  await cleanupImportedProperty(headers, title)
  await fetch(`${baseUrl}/owners`, { headers }).then((r) => r.json()).then(async (owners) => {
    const owner = owners.data.find((o) => o.email === `import-owner-${stamp}@test.local`)
    if (owner) await fetch(`${baseUrl}/owners/${owner.id}`, { method: 'DELETE', headers })
  })
})

test('bulk import: missing required fields are reported per-row without crashing', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization }
  const buffer = await buildOnboardingWorkbookBuffer({
    owners: [[`OWN-${Date.now()}`, '', '', '', '', '']], // Owner Name is required and blank
    properties: [],
    units: [],
    tenantsLeases: [],
  })
  const response = await fetch(`${baseUrl}/imports/onboarding/preview`, { method: 'POST', headers, body: importFormData(buffer) })
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.ok, false)
  assert.equal(result.sheets.owners.counts.error, 1)
  assert.ok(result.sheets.owners.rows[0].errors.some((e) => e.field === 'Owner Name'))
})

test('bulk import: a dangling reference (unit pointing at a nonexistent property) is reported, not crashed', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization }
  const stamp = Date.now()
  const buffer = await buildOnboardingWorkbookBuffer({
    owners: [[`OWN-${stamp}`, 'Ref Test Owner', '0711000000', `reftest-${stamp}@test.local`, 'Percentage', 10]],
    properties: [],
    units: [[`UNIT-${stamp}`, `PROP-DOES-NOT-EXIST-${stamp}`, 'A-01', 'Bedsitter', 8500, 8500, 0, 'Vacant', 'No']],
    tenantsLeases: [],
  })
  const response = await fetch(`${baseUrl}/imports/onboarding/preview`, { method: 'POST', headers, body: importFormData(buffer) })
  const result = await response.json()
  assert.equal(result.ok, false)
  assert.equal(result.sheets.units.counts.error, 1)
  assert.ok(result.sheets.units.rows[0].errors.some((e) => e.field === 'Property Ref'))
})

test('bulk import: duplicate unit numbers within the same property in one sheet are rejected', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization }
  const stamp = Date.now()
  const buffer = await buildOnboardingWorkbookBuffer({
    owners: [[`OWN-${stamp}`, 'Dup Test Owner', '0711000000', `duptest-${stamp}@test.local`, 'Percentage', 10]],
    properties: [[`PROP-${stamp}`, `Dup Test Property ${stamp}`, `OWN-${stamp}`, 'Apartment Block', '', 'Nairobi', 'Westlands', '', '', '', '', '', '']],
    units: [
      [`UNIT-${stamp}-1`, `PROP-${stamp}`, 'A-01', 'Bedsitter', 8500, 8500, 0, 'Vacant', 'No'],
      [`UNIT-${stamp}-2`, `PROP-${stamp}`, 'A-01', 'Bedsitter', 8500, 8500, 0, 'Vacant', 'No'],
    ],
    tenantsLeases: [],
  })
  const response = await fetch(`${baseUrl}/imports/onboarding/preview`, { method: 'POST', headers, body: importFormData(buffer) })
  const result = await response.json()
  assert.equal(result.sheets.units.counts.error, 1)
})

test('bulk import: re-uploading the same workbook skips the existing owner and errors the duplicate tenant instead of crashing', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization }
  const stamp = Date.now()
  const title = `Idempotency Test Property ${stamp}`
  const buffer = await buildOnboardingWorkbookBuffer({
    owners: [[`OWN-${stamp}`, `Idempotency Owner ${stamp}`, '0711000000', `idempotency-${stamp}@test.local`, 'Percentage', 10]],
    properties: [[`PROP-${stamp}`, title, `OWN-${stamp}`, 'Apartment Block', '', 'Nairobi', 'Westlands', '', '', '', '', '', '']],
    units: [[`UNIT-${stamp}`, `PROP-${stamp}`, 'A-01', 'Bedsitter', 8500, 8500, 0, 'Vacant', 'No']],
    tenantsLeases: [[`TEN-${stamp}`, `Idempotency Tenant ${stamp}`, '0700000000', `idempotency-tenant-${stamp}@test.local`, `UNIT-${stamp}`, '2026-01-01', '2026-12-31', 8500, 8500, 'Active']],
  })

  const first = await fetch(`${baseUrl}/imports/onboarding/confirm`, { method: 'POST', headers, body: importFormData(buffer) })
  assert.equal(first.status, 201)
  const firstResult = await first.json()
  assert.deepEqual(firstResult.created, { owners: 1, properties: 1, units: 1, leases: 1 })

  const second = await fetch(`${baseUrl}/imports/onboarding/confirm`, { method: 'POST', headers, body: importFormData(buffer) })
  assert.equal(second.status, 201)
  const secondResult = await second.json()
  assert.equal(secondResult.skipped.owners, 1)
  assert.equal(secondResult.created.owners, 0)
  assert.equal(secondResult.created.leases, 0) // tenant email collides -> errors, not a silent duplicate

  // Clean up both the original and the second run's duplicate property (properties have no
  // natural key, so re-running the same workbook does create a second property - documented
  // limitation, not a defect under test here).
  await cleanupImportedProperty(headers, title)
  await fetch(`${baseUrl}/owners`, { headers }).then((r) => r.json()).then(async (owners) => {
    const owner = owners.data.find((o) => o.email === `idempotency-${stamp}@test.local`)
    if (owner) await fetch(`${baseUrl}/owners/${owner.id}`, { method: 'DELETE', headers })
  })
})

test('bulk import: a user missing any one of the required permissions is rejected', { skip: !databaseAvailable }, async () => {
  const session = await login('sales@razzoproperty.test')
  const buffer = await buildOnboardingWorkbookBuffer({ owners: [['OWN1', 'Should Fail', '', '', '', '']] })
  const response = await fetch(`${baseUrl}/imports/onboarding/preview`, {
    method: 'POST',
    headers: { authorization: session.authorization },
    body: importFormData(buffer),
  })
  assert.equal(response.status, 403)
  const body = await response.json()
  assert.ok(Array.isArray(body.missingPermissions) && body.missingPermissions.length > 0)
})

test('bulk import: an org A import cannot resolve or create against org B records, even with identical reference strings', { skip: !databaseAvailable }, async () => {
  const stamp = Date.now()
  const orgA = await signup({ organizationName: `Import Org A ${stamp}` })
  const orgB = await signup({ organizationName: `Import Org B ${stamp}` })
  const headersA = { authorization: `Bearer ${orgA.body.accessToken}` }
  const headersB = { authorization: `Bearer ${orgB.body.accessToken}` }

  // Org B creates a real owner with ref "OWN1" in spirit (the ref itself is workbook-scoped,
  // so what actually matters is that Org A's own workbook, using the same ref string, must
  // resolve against ITS OWN uploaded Owners sheet, never against org B's data).
  const bufferB = await buildOnboardingWorkbookBuffer({
    owners: [['OWN1', `Org B Owner ${stamp}`, '0711000000', `orgb-owner-${stamp}@test.local`, 'Percentage', 10]],
  })
  const confirmB = await fetch(`${baseUrl}/imports/onboarding/confirm`, { method: 'POST', headers: headersB, body: importFormData(bufferB) })
  assert.equal(confirmB.status, 201)

  // Org A uploads a workbook whose Properties sheet references "OWN1" but never defines it
  // on an Owners sheet of its own - this must fail as a dangling reference, not silently
  // resolve to org B's owner.
  const bufferA = await buildOnboardingWorkbookBuffer({
    properties: [['PROP1', `Org A Property ${stamp}`, 'OWN1', 'Apartment Block', '', 'Nairobi', 'Westlands', '', '', '', '', '', '']],
  })
  const previewA = await fetch(`${baseUrl}/imports/onboarding/preview`, { method: 'POST', headers: headersA, body: importFormData(bufferA) })
  const resultA = await previewA.json()
  assert.equal(resultA.sheets.properties.counts.error, 1)
  assert.ok(resultA.sheets.properties.rows[0].errors.some((e) => e.field === 'Owner Ref'))

  const orgAProperties = await (await fetch(`${baseUrl}/properties`, { headers: headersA })).json()
  assert.ok(!orgAProperties.data.some((p) => p.title === `Org A Property ${stamp}`))

  await fetch(`${baseUrl}/owners`, { headers: headersB }).then((r) => r.json()).then(async (owners) => {
    const owner = owners.data.find((o) => o.email === `orgb-owner-${stamp}@test.local`)
    if (owner) await fetch(`${baseUrl}/owners/${owner.id}`, { method: 'DELETE', headers: headersB })
  })
})

test('bulk import: vendors template and import flow works end to end with duplicate-name skip', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization }
  const stamp = Date.now()
  const vendorName = `Import Vendor ${stamp}`

  const templateResponse = await fetch(`${baseUrl}/imports/vendors/template`, { headers })
  assert.equal(templateResponse.status, 200)

  const workbook = (await import('../src/services/bulkImport.service.js')).generateVendorsTemplate()
  workbook.getWorksheet('Vendors').getCell(2, 1).value = 'VEN1'
  workbook.getWorksheet('Vendors').getCell(2, 2).value = vendorName
  workbook.getWorksheet('Vendors').getCell(2, 3).value = 'Plumbing'
  workbook.getWorksheet('Vendors').getCell(2, 4).value = '0722000000'
  const buffer = Buffer.from(await workbook.xlsx.writeBuffer())

  const confirmResponse = await fetch(`${baseUrl}/imports/vendors/confirm`, { method: 'POST', headers, body: importFormData(buffer) })
  assert.equal(confirmResponse.status, 201)
  assert.deepEqual((await confirmResponse.json()).created, { vendors: 1 })

  const second = await fetch(`${baseUrl}/imports/vendors/confirm`, { method: 'POST', headers, body: importFormData(buffer) })
  const secondResult = await second.json()
  assert.deepEqual(secondResult.skipped, { vendors: 1 })

  const vendorsList = await (await fetch(`${baseUrl}/workflows/maintenance/vendors`, { headers })).json()
  const created = vendorsList.data.find((v) => v.name === vendorName)
  if (created) await fetch(`${baseUrl}/workflows/maintenance/vendors/${created.id}`, { method: 'DELETE', headers }).catch(() => {})
})

test('module imports: four separate uploads, days apart in spirit, correctly recognize records from earlier uploads via durable references', { skip: !databaseAvailable }, async () => {
  const stamp = Date.now()
  const org = await signup({ organizationName: `Module Import Org ${stamp}` })
  const headers = { authorization: `Bearer ${org.body.accessToken}` }
  const ownerRef = `OWN-${stamp}`
  const propertyRef = `PROP-${stamp}`
  const unitRefA = `UNIT-${stamp}-A`
  const unitRefB = `UNIT-${stamp}-B`

  // Upload 1: Owners, alone.
  const ownersResult = await importModule('owners', 'confirm', headers, [
    [ownerRef, `Sequential Owner ${stamp}`, '0711000000', `sequential-owner-${stamp}@test.local`, 'Percentage', 10],
  ])
  assert.equal(ownersResult.response.status, 201)
  assert.deepEqual(ownersResult.body.created, { owners: 1 })

  // Upload 2: Properties, a separate request entirely, referencing yesterday's owner ref.
  const propertiesResult = await importModule('properties', 'confirm', headers, [
    [propertyRef, `Sequential Property ${stamp}`, ownerRef, 'Apartment Block', '', 'Nairobi', 'Westlands', '', '', '', '', '', ''],
  ])
  assert.equal(propertiesResult.response.status, 201)
  assert.deepEqual(propertiesResult.body.created, { properties: 1 })

  // Upload 3: Units, another separate request, referencing the property ref from upload 2.
  const unitsResult = await importModule('units', 'confirm', headers, [
    [unitRefA, propertyRef, 'A-01', 'Bedsitter', 8500, 8500, 0, 'Vacant', 'No'],
    [unitRefB, propertyRef, 'A-02', 'One Bedroom Apartment', 15000, 15000, 500, 'Vacant', 'No'],
  ])
  assert.equal(unitsResult.response.status, 201)
  assert.deepEqual(unitsResult.body.created, { units: 2 })

  // Upload 4: Tenants & Leases, referencing a unit ref from upload 3.
  const tenantsResult = await importModule('tenants-leases', 'confirm', headers, [
    [`TEN-${stamp}`, `Sequential Tenant ${stamp}`, '0700000000', `sequential-tenant-${stamp}@test.local`, unitRefB, '2026-01-01', '2026-12-31', 15000, 15000, 'Active'],
  ])
  assert.equal(tenantsResult.response.status, 201)
  assert.deepEqual(tenantsResult.body.created, { leases: 1 })

  // Verify the full chain actually linked correctly end to end.
  const propertiesList = await (await fetch(`${baseUrl}/properties`, { headers })).json()
  const property = propertiesList.data.find((p) => p.title === `Sequential Property ${stamp}`)
  assert.ok(property)
  assert.equal(property.owner, `Sequential Owner ${stamp}`)

  const unitsList = await (await fetch(`${baseUrl}/rentals/units?propertyId=${property.id}`, { headers })).json()
  assert.equal(unitsList.data.length, 2)
  const occupiedUnit = unitsList.data.find((u) => u.unitNumber === 'A-02')
  assert.equal(occupiedUnit.availabilityStatus, 'Occupied')
  const vacantUnit = unitsList.data.find((u) => u.unitNumber === 'A-01')
  assert.equal(vacantUnit.availabilityStatus, 'Vacant')

  // Re-upload all four, exactly as given, in the same order - nothing should duplicate.
  const ownersAgain = await importModule('owners', 'confirm', headers, [
    [ownerRef, `Sequential Owner ${stamp}`, '0711000000', `sequential-owner-${stamp}@test.local`, 'Percentage', 10],
  ])
  assert.deepEqual(ownersAgain.body.created, { owners: 0 })
  assert.deepEqual(ownersAgain.body.skipped, { owners: 1 })

  const propertiesAgain = await importModule('properties', 'confirm', headers, [
    [propertyRef, `Sequential Property ${stamp}`, ownerRef, 'Apartment Block', '', 'Nairobi', 'Westlands', '', '', '', '', '', ''],
  ])
  assert.deepEqual(propertiesAgain.body.created, { properties: 0 })
  assert.deepEqual(propertiesAgain.body.skipped, { properties: 1 })

  const unitsAgain = await importModule('units', 'confirm', headers, [
    [unitRefA, propertyRef, 'A-01', 'Bedsitter', 8500, 8500, 0, 'Vacant', 'No'],
    [unitRefB, propertyRef, 'A-02', 'One Bedroom Apartment', 15000, 15000, 500, 'Occupied', 'Yes'],
  ])
  assert.deepEqual(unitsAgain.body.created, { units: 0 })
  assert.deepEqual(unitsAgain.body.skipped, { units: 2 })

  const unitsListAfter = await (await fetch(`${baseUrl}/rentals/units?propertyId=${property.id}`, { headers })).json()
  assert.equal(unitsListAfter.data.length, 2) // still exactly two, not four

  const propertiesListAfter = await (await fetch(`${baseUrl}/properties`, { headers })).json()
  assert.equal(propertiesListAfter.data.filter((p) => p.title === `Sequential Property ${stamp}`).length, 1) // not duplicated this time - durable ref caught it
})

test('module imports: an unresolved reference offers suggested existing matches, and manual mapping fixes it', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization, 'content-type': 'application/json' }
  const stamp = Date.now()
  const ownerName = `Manually Created Owner ${stamp}`

  // An owner created the ordinary way (not via import) before any import existed.
  const ownerResponse = await fetch(`${baseUrl}/owners`, {
    method: 'POST', headers,
    body: JSON.stringify({ fullName: ownerName, email: `manual-owner-${stamp}@test.local`, managementFeeType: 'Flat', managementFeeValue: 0, isActive: true }),
  })
  assert.equal(ownerResponse.status, 201)
  const manualOwner = await ownerResponse.json()

  // A Properties import references an Owner Ref that was never actually imported.
  const unresolvedRef = `OWN-NEVERIMPORTED-${stamp}`
  const preview = await importModule('properties', 'preview', { authorization: session.authorization }, [
    [`PROP-${stamp}`, `Manual Mapping Test Property ${stamp}`, unresolvedRef, 'Apartment Block', '', 'Nairobi', 'Westlands', '', '', '', '', '', ''],
  ])
  assert.equal(preview.response.status, 200)
  assert.equal(preview.body.sheets.properties.counts.error, 1)
  const errorRow = preview.body.sheets.properties.rows[0]
  assert.equal(errorRow.unresolvedReference.entityType, 'owner')
  assert.ok(errorRow.suggestedMatches.some((m) => m.label === ownerName))

  // Map the reference by hand to the manually-created owner.
  const mapResponse = await fetch(`${baseUrl}/imports/references/map`, {
    method: 'POST', headers,
    body: JSON.stringify({ entityType: 'owner', refCode: unresolvedRef, entityId: manualOwner.id }),
  })
  assert.equal(mapResponse.status, 201)

  // The same import now resolves cleanly.
  const previewAfterMapping = await importModule('properties', 'preview', { authorization: session.authorization }, [
    [`PROP-${stamp}`, `Manual Mapping Test Property ${stamp}`, unresolvedRef, 'Apartment Block', '', 'Nairobi', 'Westlands', '', '', '', '', '', ''],
  ])
  assert.equal(previewAfterMapping.body.sheets.properties.counts.error, 0)
  assert.equal(previewAfterMapping.body.sheets.properties.counts.create, 1)

  await fetch(`${baseUrl}/owners/${manualOwner.id}`, { method: 'DELETE', headers })
})

test('module imports: importing units from a specific property page pre-fills that property without the file naming it', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization, 'content-type': 'application/json' }
  const stamp = Date.now()

  const propertyResponse = await fetch(`${baseUrl}/properties`, {
    method: 'POST', headers,
    body: JSON.stringify({
      id: `property-context-${stamp}`, title: `Context Property ${stamp}`, category: 'Apartment block',
      location: 'Nairobi', owner: 'Savannah Holdings Ltd', price: 'KES 1/mo', status: 'Active',
    }),
  })
  assert.equal(propertyResponse.status, 201)
  const property = await propertyResponse.json()

  // The file's own Property Ref column is left blank - the context from the page should fill it.
  const result = await importModule('units', 'confirm', { authorization: session.authorization }, [
    [`UNIT-CTX-${stamp}`, '', 'A-01', 'Bedsitter', 8500, 8500, 0, 'Vacant', 'No'],
  ], `?propertyId=${encodeURIComponent(property.id)}`)
  assert.equal(result.response.status, 201)
  assert.deepEqual(result.body.created, { units: 1 })

  const unitsList = await (await fetch(`${baseUrl}/rentals/units?propertyId=${property.id}`, { headers })).json()
  assert.equal(unitsList.data.length, 1)

  await fetch(`${baseUrl}/properties/${property.id}`, { method: 'DELETE', headers })
})

test('module imports: a context propertyId belonging to another organization is never trusted', { skip: !databaseAvailable }, async () => {
  const stamp = Date.now()
  const orgA = await signup({ organizationName: `Context Isolation Org A ${stamp}` })
  const orgB = await signup({ organizationName: `Context Isolation Org B ${stamp}` })
  const headersA = { authorization: `Bearer ${orgA.body.accessToken}` }

  const propertyB = await fetch(`${baseUrl}/properties`, {
    method: 'POST',
    headers: { authorization: `Bearer ${orgB.body.accessToken}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      id: `property-orgb-${stamp}`, title: `Org B Property ${stamp}`, category: 'Apartment block',
      location: 'Nairobi', owner: 'Someone', price: 'KES 1/mo', status: 'Active',
    }),
  }).then((r) => r.json())

  // Org A tries to import a unit using org B's propertyId as the context - must be rejected
  // as unresolved, never silently attached to another organization's property.
  const result = await importModule('units', 'preview', headersA, [
    [`UNIT-${stamp}`, '', 'A-01', 'Bedsitter', 8500, 8500, 0, 'Vacant', 'No'],
  ], `?propertyId=${encodeURIComponent(propertyB.id)}`)
  assert.equal(result.body.sheets.units.counts.error, 1)
})

test('bulk import: a valid but non-Excel-authored workbook (prefixed XML namespaces) is read correctly instead of crashing', { skip: !databaseAvailable }, async () => {
  // Reproduces a real file a user uploaded: some spreadsheet-writing tools declare every
  // OOXML element under a custom namespace prefix (<x:workbook>, <x:sheet>, ...) instead of
  // the unprefixed default-namespace convention Excel itself and most other tools use. That
  // form is still valid OOXML, but exceljs's own parser threw deep inside XML parsing
  // instead of producing a clean error - surfaced to the user as a stuck, silently-broken
  // upload with no feedback at all.
  const JSZip = (await import('jszip')).default
  const session = await login()
  const headers = { authorization: session.authorization }
  const stamp = Date.now()

  const buffer = await buildOnboardingWorkbookBuffer({
    owners: [[`OWN-${stamp}`, `Prefixed XML Owner ${stamp}`, '0711000000', `prefixed-xml-${stamp}@test.local`, 'Percentage', 10]],
  })
  const zip = await JSZip.loadAsync(buffer)
  const xmlNames = Object.keys(zip.files).filter((name) => name.endsWith('.xml') && !zip.files[name].dir)
  await Promise.all(xmlNames.map(async (name) => {
    const content = await zip.file(name).async('string')
    if (!/<(workbook|worksheet|sst|styleSheet)\b/.test(content)) return
    const prefixed = content
      .replace(/<(\/?)(workbook|worksheet|sheets|sheet|sheetData|row|c|v|sst|si|t|styleSheet)\b/g, '<$1x:$2')
      .replace(/ xmlns="http:\/\/schemas\.openxmlformats\.org\/spreadsheetml\/2006\/main"/, ' xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"')
    zip.file(name, prefixed)
  }))
  const prefixedBuffer = Buffer.from(await zip.generateAsync({ type: 'nodebuffer' }))

  const response = await fetch(`${baseUrl}/imports/owners/preview`, { method: 'POST', headers, body: importFormData(prefixedBuffer) })
  assert.equal(response.status, 200) // not a 500 crash
  const result = await response.json()
  assert.equal(result.sheets.owners.counts.create, 1)
  assert.equal(result.sheets.owners.rows[0].fields.fullName, `Prefixed XML Owner ${stamp}`)
})

test('bulk import: a file whose column headers do not match the template is reported honestly, not silently treated as empty', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization }
  const workbook = generateModuleTemplate('owners')
  const sheet = workbook.getWorksheet('Owners')
  // Overwrite the real header row with completely different column names.
  ;['Reference Code', 'Full Legal Name', 'Contact Number', 'Email Address', 'Fee Scheme', 'Fee Rate'].forEach((label, i) => {
    sheet.getCell(1, i + 1).value = label
  })
  sheet.getCell(2, 1).value = 'OWN1'
  sheet.getCell(2, 2).value = 'Should Not Import'
  const buffer = Buffer.from(await workbook.xlsx.writeBuffer())

  const response = await fetch(`${baseUrl}/imports/owners/preview`, { method: 'POST', headers, body: importFormData(buffer) })
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.headerMismatch, true)
  assert.equal(result.ok, false) // previously this silently reported ok:true with 0 rows
})

test('bulk import: a record entered on the row immediately below the headers is never skipped - the exact bug a real user hit', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization }
  const stamp = Date.now()

  const workbook = generateModuleTemplate('owners')
  const sheet = workbook.getWorksheet('Owners')
  // Row 2 (immediately below the row-1 headers) is a REAL record, not a reserved example -
  // the original bug treated this exact row as an example and silently dropped it.
  sheet.getCell(2, 1).value = `OWN-${stamp}-1`
  sheet.getCell(2, 2).value = `Demo Mwangaza Rental Holdings ${stamp}`
  sheet.getCell(2, 3).value = '0711111111'
  sheet.getCell(2, 4).value = `mwangaza-${stamp}@test.local`
  sheet.getCell(3, 1).value = `OWN-${stamp}-2`
  sheet.getCell(3, 2).value = `Demo Baraka Residential Properties ${stamp}`
  sheet.getCell(3, 3).value = '0722222222'
  sheet.getCell(3, 4).value = `baraka-${stamp}@test.local`
  const buffer = Buffer.from(await workbook.xlsx.writeBuffer())

  const previewResponse = await fetch(`${baseUrl}/imports/owners/preview`, { method: 'POST', headers, body: importFormData(buffer) })
  const preview = await previewResponse.json()
  assert.equal(preview.templateVersionRecognized, true)
  assert.equal(preview.sheets.owners.counts.total, 2)
  assert.equal(preview.sheets.owners.counts.create, 2)
  assert.equal(preview.sheets.owners.rows[0].rowNumber, 2)
  assert.equal(preview.sheets.owners.rows[0].fields.fullName, `Demo Mwangaza Rental Holdings ${stamp}`)

  const confirmResponse = await fetch(`${baseUrl}/imports/owners/confirm`, { method: 'POST', headers, body: importFormData(buffer) })
  const confirmed = await confirmResponse.json()
  assert.deepEqual(confirmed.created, { owners: 2 }) // both, not one

  const ownersList = await (await fetch(`${baseUrl}/owners`, { headers })).json()
  assert.ok(ownersList.data.some((o) => o.email === `mwangaza-${stamp}@test.local`))
  assert.ok(ownersList.data.some((o) => o.email === `baraka-${stamp}@test.local`))
  for (const owner of ownersList.data.filter((o) => o.email === `mwangaza-${stamp}@test.local` || o.email === `baraka-${stamp}@test.local`)) {
    await fetch(`${baseUrl}/owners/${owner.id}`, { method: 'DELETE', headers })
  }
})

test('bulk import: a workbook from the previous template version is rejected with a clear message, never silently misread', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization }

  // Reconstructs the shape of the old (V1) template: a START HERE sheet, headers on row 3,
  // an "example" on row 4, real data on row 5 - exactly what caused the original bug.
  const workbook = new ExcelJS.Workbook()
  const start = workbook.addWorksheet('START HERE')
  start.getCell(1, 1).value = 'RAZZOPROPERTY_IMPORT_V1'
  const sheet = workbook.addWorksheet('Owners')
  sheet.getCell(3, 1).value = 'Owner Ref *'
  sheet.getCell(3, 2).value = 'Owner Name *'
  sheet.getCell(4, 1).value = 'OWN001'
  sheet.getCell(4, 2).value = 'Example Owner'
  sheet.getCell(5, 1).value = 'OWN002'
  sheet.getCell(5, 2).value = 'A Real Owner Who Would Have Been Silently Dropped'
  const buffer = Buffer.from(await workbook.xlsx.writeBuffer())

  const response = await fetch(`${baseUrl}/imports/owners/preview`, { method: 'POST', headers, body: importFormData(buffer) })
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.oldTemplateDetected, true)
  assert.equal(result.ok, false)
  assert.equal(result.templateVersionRecognized, false)
})

test('bulk import: downloaded templates have headers on row 1 and no example data, for every module', { skip: !databaseAvailable }, async () => {
  const session = await login()
  const headers = { authorization: session.authorization }
  for (const moduleKey of ['owners', 'properties', 'units', 'tenants-leases', 'vendors']) {
    // eslint-disable-next-line no-await-in-loop
    const response = await fetch(`${baseUrl}/imports/${moduleKey}/template`, { headers })
    assert.equal(response.status, 200)
    // eslint-disable-next-line no-await-in-loop
    const buffer = Buffer.from(await response.arrayBuffer())
    const workbook = new ExcelJS.Workbook()
    // eslint-disable-next-line no-await-in-loop
    await workbook.xlsx.load(buffer)
    assert.ok(!workbook.getWorksheet('START HERE'), `${moduleKey}: must not have a START HERE sheet`)
    const sheet = workbook.worksheets[0]
    assert.ok(cellTextIsHeader(sheet.getCell(1, 1).value), `${moduleKey}: row 1 must be headers`)
    assert.equal(sheet.getCell(2, 1).value, null, `${moduleKey}: row 2 must be empty, not an example`)
  }
})

function cellTextIsHeader(value) {
  return typeof value === 'string' && value.length > 0
}
