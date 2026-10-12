import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import { db } from '../config/database.js'

// Not every tool that produces a technically-valid .xlsx writes it the way Excel itself
// does. Some generators (seen in practice with at least one real customer-provided test
// file) declare every spreadsheetml element under a custom namespace prefix (e.g.
// <x:workbook>, <x:sheet>) instead of the unprefixed default-namespace convention almost
// every other tool uses - exceljs's parser doesn't recognize the prefixed form and throws
// deep inside XML parsing rather than producing a clean "unsupported file" error. Since the
// prefix form is still valid OOXML, not actually corrupt, we normalize it away before
// handing the buffer to exceljs rather than rejecting a file that a person reasonably
// expected to work. This is a no-op (just an unzip+rezip) for an ordinary Excel-authored
// file, which never has prefixed elements to strip.
async function normalizeWorkbookBuffer(buffer) {
  const zip = await JSZip.loadAsync(buffer)
  const xmlNames = Object.keys(zip.files).filter((name) => name.endsWith('.xml') && !zip.files[name].dir)
  await Promise.all(xmlNames.map(async (name) => {
    const content = await zip.file(name).async('string')
    if (!/<\w+:(workbook|worksheet|sst|styleSheet)\b/.test(content)) return
    const stripped = content
      .replace(/<(\/?)[a-zA-Z0-9]+:/g, '<$1')
      .replace(/\sxmlns:[a-zA-Z0-9]+="http:\/\/schemas\.openxmlformats\.org\/spreadsheetml\/2006\/main"/g, ' xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"')
    zip.file(name, stripped)
  }))
  return zip.generateAsync({ type: 'nodebuffer' })
}

async function loadWorkbookTolerant(buffer) {
  const workbook = new ExcelJS.Workbook()
  try {
    await workbook.xlsx.load(buffer)
    return workbook
  } catch {
    const normalized = await normalizeWorkbookBuffer(buffer)
    const fallbackWorkbook = new ExcelJS.Workbook()
    try {
      await fallbackWorkbook.xlsx.load(normalized)
      return fallbackWorkbook
    } catch (error) {
      throw Object.assign(new Error('This file could not be read as an Excel workbook. Please re-save it as a standard .xlsx file and try again.'), { status: 400, cause: error })
    }
  }
}

// Bumped whenever the template layout or column contract changes in a way that would break
// parsing of an older downloaded template. V2 switched to a clean "row 1 = headers, row 2
// onward = data" layout with no START HERE sheet and no example row - the marker lives in a
// hidden cell on the data sheet itself now (see writeVersionMarker), not on a separate sheet
// that no longer exists. A workbook carrying the *previous* (V1) layout is detected
// explicitly via its "START HERE" sheet and rejected with a clear message rather than having
// its real row-4 example guessed at or its row-5-onward data silently misaligned - see
// detectTemplateVersion. A workbook with no marker at all (some other tool, or a user's own
// spreadsheet) still gets a best-effort header-name match rather than being hard-rejected,
// since the whole point of this feature is to be usable without needing our exact file.
const TEMPLATE_VERSION = 'RAZZOPROPERTY_IMPORT_V2'
const LEGACY_SHEET_NAME = 'START HERE'

const AVAILABILITY_STATUSES = ['Vacant', 'Occupied', 'Reserved', 'UnderNotice', 'UnderMaintenance', 'OffMarket', 'Archived']
const FEE_TYPES = ['Flat', 'Percentage', 'Tiered']

function isBlank(value) {
  return value === undefined || value === null || (typeof value === 'string' && !value.trim())
}

function cellText(value) {
  if (isBlank(value)) return ''
  if (typeof value === 'object' && value.text) return String(value.text).trim()
  if (typeof value === 'object' && value.result !== undefined) return String(value.result).trim()
  return String(value).trim()
}

function cellNumber(value) {
  const text = cellText(value)
  if (!text) return null
  const num = Number(text.replace(/[, ]+/g, ''))
  return Number.isFinite(num) ? num : undefined // undefined signals "present but invalid"
}

function cellDate(value) {
  if (isBlank(value)) return null
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  const text = cellText(value)
  const parsed = new Date(text)
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString().slice(0, 10)
}

function matchEnum(value, allowed) {
  const text = cellText(value)
  if (!text) return null
  const normalized = text.toLowerCase().replace(/[\s_-]+/g, '')
  for (const candidate of allowed) {
    if (candidate.toLowerCase().replace(/[\s_-]+/g, '') === normalized) return candidate
  }
  return undefined // present but unrecognized
}

// --- Sheet contracts: the single source of truth for both template generation and parsing ---

const SHEETS = {
  owners: {
    name: 'Owners',
    refColumn: 'Owner Ref',
    columns: [
      { key: 'ref', header: 'Owner Ref', required: true, example: 'OWN001' },
      { key: 'fullName', header: 'Owner Name', required: true, example: 'Jane Wanjiku' },
      { key: 'phone', header: 'Phone', required: false, example: '0712345678' },
      { key: 'email', header: 'Email', required: false, example: 'owner@example.com' },
      { key: 'feeType', header: 'Management Fee Type', required: false, enum: FEE_TYPES, example: 'Percentage' },
      { key: 'feeValue', header: 'Management Fee Value', required: false, number: true, example: 10 },
    ],
  },
  properties: {
    name: 'Properties',
    refColumn: 'Property Ref',
    columns: [
      { key: 'ref', header: 'Property Ref', aliases: ['Property Reference'], required: true, example: 'PROP001' },
      { key: 'title', header: 'Property Name', aliases: ['Title'], required: true, example: 'Greenview Apartments' },
      { key: 'ownerRef', header: 'Owner Ref', aliases: ['Owner Reference'], required: true, example: 'OWN001' },
      { key: 'propertyType', header: 'Property Type', required: false, example: 'Apartment Block' },
      { key: 'category', header: 'Category', required: false, enum: ['Residential', 'Commercial', 'Land'], example: 'Residential' },
      { key: 'region', header: 'County', required: false, example: 'Tharaka Nithi' },
      { key: 'city', header: 'Town / Area', aliases: ['City'], required: false, example: 'Chuka' },
      { key: 'addressLine', header: 'Street / Landmark', aliases: ['Location'], required: false, example: 'Near University Gate' },
      { key: 'priceLabel', header: 'Price Label', required: false, example: 'KES 7,500-14,500/mo' },
      { key: 'status', header: 'Status', required: false, enum: ['Draft', 'Active', 'UnderRenovation', 'FullyOccupied', 'Available', 'Sold', 'Decommissioned'], example: 'Active' },
      { key: 'internetReady', header: 'Internet Ready', required: false, enum: ['Yes', 'No'], example: 'Yes' },
      { key: 'sewerType', header: 'Sewer Type', required: false, enum: ['Mains', 'Septic', 'None'], example: 'Mains' },
      { key: 'billableUtilities', header: 'Billable Utilities', required: false, example: 'Water,Garbage' },
      { key: 'notes', header: 'Notes', required: false, example: '' },
    ],
  },
  units: {
    name: 'Units',
    refColumn: 'Unit Ref',
    columns: [
      { key: 'ref', header: 'Unit Ref', required: true, example: 'UNIT001' },
      // Not marked required here even though it almost always is - importing units from
      // inside a specific property's page supplies it as context instead, and that case is
      // enforced by analyzeUnitsImport itself, after the context fallback has had a chance
      // to fill it in.
      { key: 'propertyRef', header: 'Property Ref', required: false, example: 'PROP001' },
      { key: 'unitNumber', header: 'Unit Number / Name', required: true, example: 'A-01' },
      { key: 'unitSubtype', header: 'Unit Type', required: false, example: 'Bedsitter' },
      { key: 'rentAmount', header: 'Monthly Rent (KES)', required: true, number: true, example: 8500 },
      { key: 'securityDeposit', header: 'Deposit Required (KES)', required: false, number: true, example: 8500 },
      { key: 'serviceCharge', header: 'Service Charge (KES)', required: false, number: true, example: 0 },
      { key: 'availabilityStatus', header: 'Occupancy', required: true, enum: AVAILABILITY_STATUSES, example: 'Vacant' },
      { key: 'furnished', header: 'Furnished', required: false, enum: ['Yes', 'No'], example: 'No' },
    ],
  },
  tenantsLeases: {
    name: 'Tenants & Leases',
    refColumn: 'Tenant Ref',
    columns: [
      { key: 'ref', header: 'Tenant Ref', required: true, example: 'TEN001' },
      { key: 'fullName', header: 'Tenant Full Name', required: true, example: 'Peter Mwangi' },
      { key: 'phone', header: 'Tenant Phone', required: false, example: '0700111222' },
      { key: 'email', header: 'Tenant Email', required: false, example: 'tenant@example.com' },
      { key: 'unitRef', header: 'Unit Ref', required: true, example: 'UNIT001' },
      { key: 'startDate', header: 'Lease Start Date', required: true, date: true, example: '2026-01-01' },
      { key: 'endDate', header: 'Lease End Date', required: false, date: true, example: '2026-12-31' },
      { key: 'rentAmount', header: 'Rent Agreed (KES)', required: true, number: true, example: 8500 },
      { key: 'securityDeposit', header: 'Deposit Agreed (KES)', required: false, number: true, example: 8500 },
      { key: 'status', header: 'Tenancy Status', required: false, enum: ['Active', 'Former'], example: 'Active' },
    ],
  },
  vendors: {
    name: 'Vendors',
    refColumn: 'Vendor Ref',
    columns: [
      { key: 'ref', header: 'Vendor Ref', required: true, example: 'VEN001' },
      { key: 'name', header: 'Vendor / Company Name', required: true, example: 'Reliable Plumbing' },
      { key: 'serviceCategory', header: 'Service Category', required: true, example: 'Plumbing' },
      { key: 'phone', header: 'Phone', required: false, example: '0722000000' },
      { key: 'email', header: 'Email', required: false, example: '' },
    ],
  },
}

const ONBOARDING_SHEET_ORDER = ['owners', 'properties', 'units', 'tenantsLeases']
// entity_type values stored in import_references - only ref'd-downstream entities need one.
const REF_ENTITY_TYPE = { owners: 'owner', properties: 'property', units: 'unit' }

const HEADER_ROW = 1
const FIRST_DATA_ROW = 2
const MAX_ROWS_PER_SHEET = 500

// --- Template generation ---
// Row 1 is always the column headers, row 2 onward is always real data - no banner rows, no
// instruction sheet, no example row to confuse with (or silently swallow) a genuine first
// record. All guidance and examples now live in the website's import dialog instead; see
// client/src/modules/import/moduleImportInfo.ts.

function writeVersionMarker(sheet, columnCount) {
  const markerColumn = columnCount + 3
  const cell = sheet.getCell(1, markerColumn)
  cell.value = TEMPLATE_VERSION
  cell.font = { size: 1, color: { argb: 'FFFFFFFF' } } // present only for parsing, never meant to be seen
  sheet.getColumn(markerColumn).hidden = true
}

function writeSheetContract(workbook, contract) {
  const sheet = workbook.addWorksheet(contract.name)

  contract.columns.forEach((col, index) => {
    const colNumber = index + 1
    const headerCell = sheet.getCell(HEADER_ROW, colNumber)
    headerCell.value = col.header + (col.required ? ' *' : '')
    headerCell.font = { bold: true }
    headerCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: col.required ? 'FFFCE8E6' : 'FFF1F3F4' } }
    sheet.getColumn(colNumber).width = Math.max(18, col.header.length + 4)

    if (col.enum) {
      for (let row = FIRST_DATA_ROW; row < FIRST_DATA_ROW + MAX_ROWS_PER_SHEET; row += 1) {
        sheet.getCell(row, colNumber).dataValidation = {
          type: 'list',
          allowBlank: !col.required,
          formulae: [`"${col.enum.join(',')}"`],
        }
      }
    }
  })
  writeVersionMarker(sheet, contract.columns.length)
  return sheet
}

export function generateModuleTemplate(moduleKey) {
  const contract = SHEETS[moduleKey]
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'RazzoProperty'
  writeSheetContract(workbook, contract)
  return workbook
}

export function generateOnboardingTemplate() {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'RazzoProperty'
  ONBOARDING_SHEET_ORDER.forEach((key) => writeSheetContract(workbook, SHEETS[key]))
  return workbook
}

export function generateVendorsTemplate() {
  return generateModuleTemplate('vendors')
}

// --- Parsing ---

// 'old' = the previous (V1) template layout, recognizable by its "START HERE" sheet - never
// guessed at or reinterpreted, always rejected with a clear message (see analyze* functions).
// 'current' = carries this version's hidden marker cell.
// 'unknown' = no marker at all - some other tool's file, or a user's own spreadsheet; still
// given a best-effort header-name match rather than being hard-rejected.
function detectTemplateVersion(workbook) {
  if (workbook.getWorksheet(LEGACY_SHEET_NAME)) return 'old'
  for (const sheet of workbook.worksheets) {
    for (let col = sheet.columnCount; col > sheet.columnCount - 6 && col >= 1; col -= 1) {
      const marker = sheet.getCell(1, col)?.value
      if (marker === TEMPLATE_VERSION) return 'current'
    }
  }
  return 'unknown'
}

function parseSheet(workbook, contract) {
  const sheet = workbook.getWorksheet(contract.name)
  if (!sheet) return { found: false, rows: [] }

  // Find the header row by looking for a row (within the first 3) containing most of our
  // known headers - row 1 for our own current-format files, with a little tolerance for a
  // hand-edited file that added a stray blank row above the headers. Degrades gracefully for
  // a differently-laid-out workbook instead of silently misreading it.
  let headerRowNumber = null
  let columnMap = null
  for (let r = 1; r <= Math.min(3, sheet.rowCount); r += 1) {
    const row = sheet.getRow(r)
    const map = {}
    let matches = 0
    row.eachCell((cell, colNumber) => {
      const text = cellText(cell.value).replace(/\s*\*$/, '')
      const col = contract.columns.find((c) =>
        c.header.toLowerCase() === text.toLowerCase() ||
        c.aliases?.some((alias) => alias.toLowerCase() === text.toLowerCase()))
      if (col) {
        map[col.key] = colNumber
        matches += 1
      }
    })
    if (matches >= Math.ceil(contract.columns.length * 0.6)) {
      headerRowNumber = r
      columnMap = map
      break
    }
  }
  if (!headerRowNumber) return { found: true, headerMismatch: true, rows: [] }

  const rows = []
  for (let r = headerRowNumber + 1; r <= sheet.rowCount && rows.length < MAX_ROWS_PER_SHEET; r += 1) {
    const row = sheet.getRow(r)
    const raw = {}
    let hasAnyValue = false
    for (const col of contract.columns) {
      const colNumber = columnMap[col.key]
      const value = colNumber ? row.getCell(colNumber).value : null
      raw[col.key] = value
      if (!isBlank(value)) hasAnyValue = true
    }
    if (!hasAnyValue) continue
    rows.push({ rowNumber: r, raw })
  }
  return { found: true, headerMismatch: false, rows }
}

function validateCell(col, rawValue) {
  if (col.enum) {
    if (isBlank(rawValue)) return { value: null, error: col.required ? `${col.header} is required.` : null }
    const matched = matchEnum(rawValue, col.enum)
    if (matched === undefined) return { value: null, error: `${col.header} must be one of: ${col.enum.join(', ')}.` }
    return { value: matched, error: null }
  }
  if (col.number) {
    if (isBlank(rawValue)) return { value: null, error: col.required ? `${col.header} is required.` : null }
    const num = cellNumber(rawValue)
    if (num === undefined) return { value: null, error: `${col.header} must be a number.` }
    if (num < 0) return { value: null, error: `${col.header} cannot be negative.` }
    return { value: num, error: null }
  }
  if (col.date) {
    if (isBlank(rawValue)) return { value: null, error: col.required ? `${col.header} is required.` : null }
    const date = cellDate(rawValue)
    if (date === undefined) return { value: null, error: `${col.header} must be a valid date.` }
    return { value: date, error: null }
  }
  const text = cellText(rawValue)
  if (!text) return { value: null, error: col.required ? `${col.header} is required.` : null }
  return { value: text, error: null }
}

function parseAndValidateSheet(workbook, moduleKey) {
  const contract = SHEETS[moduleKey]
  const parsed = parseSheet(workbook, contract)
  if (!parsed.found) return { found: false, headerMismatch: false, rows: [] }
  if (parsed.headerMismatch) return { found: true, headerMismatch: true, rows: [] }
  const rows = []
  const seenRefs = new Set()
  for (const { rowNumber, raw } of parsed.rows) {
    const fields = {}
    const errors = []
    for (const col of contract.columns) {
      const { value, error } = validateCell(col, raw[col.key])
      fields[col.key] = value
      if (error) errors.push({ field: col.header, message: error })
    }
    if (fields.ref && seenRefs.has(fields.ref)) {
      errors.push({ field: contract.refColumn, message: `Duplicate ${contract.refColumn} "${fields.ref}" in this file.` })
    }
    if (fields.ref) seenRefs.add(fields.ref)
    rows.push({ rowNumber, fields, errors, status: errors.length ? 'error' : 'pending' })
  }
  return { found: true, headerMismatch: false, rows }
}

// --- Durable, organization-scoped reference resolution (import_references table) ---

// A ref_code can outlive the record it once pointed to (e.g. someone deletes an
// accidentally-imported owner from inside the app) - trusting a stale mapping blindly would
// mean a later import "successfully" skips against a record that no longer exists, and
// anything downstream that resolves through it (e.g. a property's owner_id) would silently
// break. So every lookup re-verifies the mapped id still exists before treating it as
// resolved; a dangling mapping is treated exactly like no mapping at all.
async function lookupDurableRefs(organizationId, entityType, refCodes) {
  if (!refCodes.length) return new Map()
  const [rows] = await db.query(
    'SELECT ref_code, entity_id FROM import_references WHERE organization_id = ? AND entity_type = ? AND ref_code IN (?)',
    [organizationId, entityType, refCodes],
  )
  if (!rows.length) return new Map()
  const table = { owner: 'owners', property: 'properties', unit: 'units' }[entityType]
  const existsQuery = entityType === 'unit'
    ? 'SELECT u.id FROM units u JOIN properties p ON p.id = u.property_id WHERE p.organization_id = ? AND u.id IN (?)'
    : `SELECT id FROM ${table} WHERE organization_id = ? AND id IN (?)`
  const ids = rows.map((r) => r.entity_id)
  const [existingRows] = await db.query(existsQuery, [organizationId, ids])
  const existingIds = new Set(existingRows.map((r) => String(r.id)))
  return new Map(rows.filter((r) => existingIds.has(String(r.entity_id))).map((r) => [r.ref_code, r.entity_id]))
}

async function recordDurableRef(connection, organizationId, entityType, refCode, entityId, userId) {
  await connection.execute(
    `INSERT INTO import_references (organization_id, entity_type, ref_code, entity_id, created_by_user_id)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE entity_id = entity_id`, // first mapping wins; use the manual-map endpoint to change it deliberately
    [organizationId, entityType, refCode, String(entityId), userId || null],
  )
}

// Up to 8 existing records of this entity type, most-recently-created first, offered to the
// UI so an authorized user can explicitly bind an unresolved reference to a record that was
// created by hand before imports began. There's no reliable automatic signal to match
// against here - the only thing we know about the unresolved reference is its ref code
// (e.g. "OWN042"), which bears no relation to the record's actual name - so this is
// deliberately a browsable shortlist for a human decision, not a fuzzy search.
async function findSuggestedMatches(organizationId, entityType) {
  if (entityType === 'owner') {
    const [rows] = await db.query('SELECT id, full_name AS label FROM owners WHERE organization_id = ? ORDER BY created_at DESC LIMIT 8', [organizationId])
    return rows
  }
  if (entityType === 'property') {
    const [rows] = await db.query('SELECT id, title AS label FROM properties WHERE organization_id = ? ORDER BY created_at DESC LIMIT 8', [organizationId])
    return rows
  }
  if (entityType === 'unit') {
    const [rows] = await db.query('SELECT u.id, u.unit_number AS label FROM units u JOIN properties p ON p.id=u.property_id WHERE p.organization_id = ? ORDER BY u.created_at DESC LIMIT 8', [organizationId])
    return rows
  }
  return []
}

export async function mapImportReference(organizationId, userId, { entityType, refCode, entityId }) {
  if (!['owner', 'property', 'unit'].includes(entityType)) {
    throw Object.assign(new Error('Unsupported reference type.'), { status: 400 })
  }
  const table = { owner: 'owners', property: 'properties', unit: 'units' }[entityType]
  const orgColumn = entityType === 'unit'
    ? 'SELECT u.id FROM units u JOIN properties p ON p.id = u.property_id WHERE u.id = ? AND p.organization_id = ?'
    : `SELECT id FROM ${table} WHERE id = ? AND organization_id = ?`
  const [[existing]] = await db.query(orgColumn, [entityId, organizationId])
  if (!existing) throw Object.assign(new Error('That record was not found in your organization.'), { status: 404 })
  await db.execute(
    `INSERT INTO import_references (organization_id, entity_type, ref_code, entity_id, created_by_user_id)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE entity_id = VALUES(entity_id), created_by_user_id = VALUES(created_by_user_id)`,
    [organizationId, entityType, refCode, String(entityId), userId || null],
  )
  return { entityType, refCode, entityId }
}

// --- Per-module analysis (preview; no writes) ---

export async function analyzeOwnersImport(organizationId, buffer) {
  const workbook = await loadWorkbookTolerant(buffer)
  const versionOk = detectTemplateVersion(workbook)
  if (versionOk === 'old') return { templateVersionRecognized: false, oldTemplateDetected: true, missingSheets: [], sheets: {}, ok: false }
  const parsed = parseAndValidateSheet(workbook, 'owners')
  if (!parsed.found) return { templateVersionRecognized: versionOk === 'current', missingSheets: ['owners'], sheets: {}, ok: false }
  if (parsed.headerMismatch) return { templateVersionRecognized: versionOk === 'current', missingSheets: [], headerMismatch: true, sheets: {}, ok: false }

  const refs = parsed.rows.filter((r) => r.status === 'pending' && r.fields.ref).map((r) => r.fields.ref)
  const durable = await lookupDurableRefs(organizationId, 'owner', refs)
  const emails = parsed.rows.filter((r) => r.status === 'pending' && r.fields.email).map((r) => r.fields.email)
  const existingByEmail = emails.length
    ? new Map((await db.query('SELECT id, email FROM owners WHERE organization_id = ? AND email IN (?)', [organizationId, emails]))[0].map((r) => [r.email, r.id]))
    : new Map()

  for (const row of parsed.rows) {
    if (row.status !== 'pending') continue
    if (durable.has(row.fields.ref)) {
      row.status = 'skip'
      row.skipReason = 'This reference already points to an existing owner.'
    } else if (row.fields.email && existingByEmail.has(row.fields.email)) {
      row.status = 'skip'
      row.skipReason = 'An owner with this email already exists - this reference will now point to it.'
    } else {
      row.status = 'create'
    }
  }
  const counts = countStatuses(parsed.rows)
  return { templateVersionRecognized: versionOk === 'current', missingSheets: [], sheets: { owners: { rows: parsed.rows, counts } }, ok: counts.error === 0 }
}

export async function commitOwnersImport(organizationId, userId, buffer) {
  const analysis = await analyzeOwnersImport(organizationId, buffer)
  const connection = await db.getConnection()
  let created = 0
  let skipped = 0
  try {
    await connection.beginTransaction()
    for (const row of analysis.sheets.owners.rows) {
      if (row.status === 'skip') {
        skipped += 1
        let entityId = (await lookupDurableRefs(organizationId, 'owner', [row.fields.ref])).get(row.fields.ref)
        if (!entityId && row.fields.email) {
          const [[existing]] = await connection.query('SELECT id FROM owners WHERE organization_id = ? AND email = ?', [organizationId, row.fields.email])
          entityId = existing?.id
        }
        if (entityId) await recordDurableRef(connection, organizationId, 'owner', row.fields.ref, entityId, userId)
        continue
      }
      if (row.status !== 'create') continue
      const [result] = await connection.execute(
        `INSERT INTO owners (organization_id, full_name, email, phone, management_fee_type, management_fee_value, is_active)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [organizationId, row.fields.fullName, row.fields.email || null, row.fields.phone || null, row.fields.feeType || 'Percentage', row.fields.feeValue ?? 0],
      )
      await recordDurableRef(connection, organizationId, 'owner', row.fields.ref, result.insertId, userId)
      created += 1
    }
    await writeImportAudit(connection, organizationId, userId, 'Owners', { created, skipped })
    await connection.commit()
    return { created: { owners: created }, skipped: { owners: skipped }, analysis }
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export async function analyzePropertiesImport(organizationId, buffer) {
  const workbook = await loadWorkbookTolerant(buffer)
  const versionOk = detectTemplateVersion(workbook)
  if (versionOk === 'old') return { templateVersionRecognized: false, oldTemplateDetected: true, missingSheets: [], sheets: {}, ok: false }
  const parsed = parseAndValidateSheet(workbook, 'properties')
  if (!parsed.found) return { templateVersionRecognized: versionOk === 'current', missingSheets: ['properties'], sheets: {}, ok: false }
  if (parsed.headerMismatch) return { templateVersionRecognized: versionOk === 'current', missingSheets: [], headerMismatch: true, sheets: {}, ok: false }

  const ownerRefs = [...new Set(parsed.rows.filter((r) => r.status === 'pending').map((r) => r.fields.ownerRef).filter(Boolean))]
  const durableOwners = await lookupDurableRefs(organizationId, 'owner', ownerRefs)
  const propertyRefs = parsed.rows.filter((r) => r.status === 'pending' && r.fields.ref).map((r) => r.fields.ref)
  const durableProperties = await lookupDurableRefs(organizationId, 'property', propertyRefs)

  for (const row of parsed.rows) {
    if (row.status !== 'pending') continue
    if (durableProperties.has(row.fields.ref)) {
      row.status = 'skip'
      row.skipReason = 'This reference already points to an existing property.'
      continue
    }
    if (!durableOwners.has(row.fields.ownerRef)) {
      row.errors.push({ field: 'Owner Ref', message: `No existing owner found for Owner Ref "${row.fields.ownerRef}". Import that owner first, or map this reference manually below.` })
      row.status = 'error'
      row.unresolvedReference = { entityType: 'owner', refCode: row.fields.ownerRef }
      row.suggestedMatches = await findSuggestedMatches(organizationId, 'owner')
      continue
    }
    row.status = 'create'
  }
  const counts = countStatuses(parsed.rows)
  return { templateVersionRecognized: versionOk === 'current', missingSheets: [], sheets: { properties: { rows: parsed.rows, counts } }, ok: counts.error === 0 }
}

export async function commitPropertiesImport(organizationId, userId, buffer) {
  const analysis = await analyzePropertiesImport(organizationId, buffer)
  const connection = await db.getConnection()
  let created = 0
  let skipped = 0
  try {
    await connection.beginTransaction()
    for (const row of analysis.sheets.properties.rows) {
      if (row.status === 'skip') {
        skipped += 1
        continue
      }
      if (row.status !== 'create') continue
      const ownerId = (await lookupDurableRefs(organizationId, 'owner', [row.fields.ownerRef])).get(row.fields.ownerRef)
      const [[owner]] = await connection.query('SELECT full_name FROM owners WHERE id = ?', [ownerId])
      const location = [row.fields.addressLine, row.fields.city, row.fields.region].filter(Boolean).join(', ') || row.fields.title
      const notesParts = [row.fields.propertyType ? `Property type: ${row.fields.propertyType}` : null, row.fields.notes || null].filter(Boolean)
      const id = `property-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const utilityChargeTypes = row.fields.billableUtilities
        ? JSON.stringify(String(row.fields.billableUtilities).split(',').map((s) => s.trim()).filter(Boolean))
        : null
      await connection.execute(
        `INSERT INTO properties
          (id, organization_id, title, category, location, region, city, address_line, owner_name, owner_id, price_label, status, bedrooms, bathrooms, unit_count, document_count, internet_ready, sewer_type, utility_charge_types, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, ?, ?, ?, ?)`,
        [
          id, organizationId, row.fields.title, row.fields.category || 'Residential', location,
          row.fields.region || null, row.fields.city || null, row.fields.addressLine || null,
          owner?.full_name || 'Unknown', ownerId, row.fields.priceLabel || 'Contact for pricing', row.fields.status || 'Active',
          row.fields.internetReady === 'Yes' ? 1 : 0, row.fields.sewerType || null, utilityChargeTypes,
          notesParts.join(' | ') || null,
        ],
      )
      await recordDurableRef(connection, organizationId, 'property', row.fields.ref, id, userId)
      created += 1
    }
    await writeImportAudit(connection, organizationId, userId, 'Properties', { created, skipped })
    await connection.commit()
    return { created: { properties: created }, skipped: { properties: skipped }, analysis }
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export async function analyzeUnitsImport(organizationId, buffer, { contextPropertyId } = {}) {
  const workbook = await loadWorkbookTolerant(buffer)
  const versionOk = detectTemplateVersion(workbook)
  if (versionOk === 'old') return { templateVersionRecognized: false, oldTemplateDetected: true, missingSheets: [], sheets: {}, ok: false }
  const parsed = parseAndValidateSheet(workbook, 'units')
  if (!parsed.found) return { templateVersionRecognized: versionOk === 'current', missingSheets: ['units'], sheets: {}, ok: false }
  if (parsed.headerMismatch) return { templateVersionRecognized: versionOk === 'current', missingSheets: [], headerMismatch: true, sheets: {}, ok: false }

  // Context-aware: if this import was started from a specific property's page, that property
  // id is trusted (re-verified against the org below) and used whenever a row's own Property
  // Ref doesn't resolve - but a row's explicit, resolvable reference always wins, so a user
  // can still import units for several properties at once from a generic Units page.
  let contextOwnerVerified = null
  if (contextPropertyId) {
    const [[row]] = await db.query('SELECT id FROM properties WHERE id = ? AND organization_id = ?', [contextPropertyId, organizationId])
    contextOwnerVerified = row ? contextPropertyId : null
  }

  const propertyRefs = [...new Set(parsed.rows.filter((r) => r.status === 'pending').map((r) => r.fields.propertyRef).filter(Boolean))]
  const durableProperties = await lookupDurableRefs(organizationId, 'property', propertyRefs)
  const unitRefs = parsed.rows.filter((r) => r.status === 'pending' && r.fields.ref).map((r) => r.fields.ref)
  const durableUnits = await lookupDurableRefs(organizationId, 'unit', unitRefs)

  for (const row of parsed.rows) {
    if (row.status !== 'pending') continue
    if (durableUnits.has(row.fields.ref)) {
      row.status = 'skip'
      row.skipReason = 'This reference already points to an existing unit.'
      continue
    }
    let resolvedPropertyId = row.fields.propertyRef ? durableProperties.get(row.fields.propertyRef) : null
    if (!resolvedPropertyId && contextOwnerVerified && isBlank(row.fields.propertyRef)) {
      resolvedPropertyId = contextOwnerVerified
    }
    if (!resolvedPropertyId && isBlank(row.fields.propertyRef)) {
      row.errors.push({ field: 'Property Ref', message: 'Property Ref is required unless you import from inside a specific property\'s Units page.' })
      row.status = 'error'
      continue
    }
    if (!resolvedPropertyId) {
      row.errors.push({ field: 'Property Ref', message: `No existing property found for Property Ref "${row.fields.propertyRef}". Import that property first, or map this reference manually below.` })
      row.status = 'error'
      row.unresolvedReference = { entityType: 'property', refCode: row.fields.propertyRef }
      row.suggestedMatches = await findSuggestedMatches(organizationId, 'property')
      continue
    }
    row.resolvedPropertyId = resolvedPropertyId
    row.status = 'create'
  }

  // Duplicate unit-number check, scoped per resolved property.
  const [existingUnits] = await db.query(
    `SELECT u.property_id, u.unit_number FROM units u JOIN properties p ON p.id = u.property_id WHERE p.organization_id = ?`,
    [organizationId],
  )
  const existingSet = new Set(existingUnits.map((u) => `${u.property_id}::${u.unit_number}`))
  const seenThisFile = new Set()
  for (const row of parsed.rows) {
    if (row.status !== 'create') continue
    const key = `${row.resolvedPropertyId}::${row.fields.unitNumber}`
    if (existingSet.has(key) || seenThisFile.has(key)) {
      row.status = 'skip'
      row.skipReason = 'A unit with this number already exists for this property.'
      continue
    }
    seenThisFile.add(key)
  }

  const counts = countStatuses(parsed.rows)
  return { templateVersionRecognized: versionOk === 'current', missingSheets: [], sheets: { units: { rows: parsed.rows, counts } }, ok: counts.error === 0 }
}

export async function commitUnitsImport(organizationId, userId, buffer, context = {}) {
  const analysis = await analyzeUnitsImport(organizationId, buffer, context)
  const connection = await db.getConnection()
  let created = 0
  let skipped = 0
  try {
    await connection.beginTransaction()
    for (const row of analysis.sheets.units.rows) {
      if (row.status === 'skip') {
        skipped += 1
        continue
      }
      if (row.status !== 'create') continue
      const [result] = await connection.execute(
        `INSERT INTO units
          (organization_id, property_id, unit_type, unit_category, unit_subtype, listing_type, unit_number,
           rent_amount, security_deposit, service_charge, availability_status, furnishing, is_active)
         VALUES (?, ?, 'Apartment', 'Residential', ?, 'ForRent', ?, ?, ?, ?, ?, ?, 1)`,
        [
          organizationId, row.resolvedPropertyId, row.fields.unitSubtype || null, row.fields.unitNumber,
          row.fields.rentAmount, row.fields.securityDeposit ?? null, row.fields.serviceCharge ?? null,
          row.fields.availabilityStatus, row.fields.furnished === 'Yes' ? 'Furnished' : (row.fields.furnished === 'No' ? 'Unfurnished' : null),
        ],
      )
      await recordDurableRef(connection, organizationId, 'unit', row.fields.ref, result.insertId, userId)
      await connection.execute('UPDATE properties SET unit_count = unit_count + 1 WHERE id = ?', [row.resolvedPropertyId])
      created += 1
    }
    await writeImportAudit(connection, organizationId, userId, 'Units', { created, skipped })
    await connection.commit()
    return { created: { units: created }, skipped: { units: skipped }, analysis }
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export async function analyzeTenantsLeasesImport(organizationId, buffer) {
  const workbook = await loadWorkbookTolerant(buffer)
  const versionOk = detectTemplateVersion(workbook)
  if (versionOk === 'old') return { templateVersionRecognized: false, oldTemplateDetected: true, missingSheets: [], sheets: {}, ok: false }
  const parsed = parseAndValidateSheet(workbook, 'tenantsLeases')
  if (!parsed.found) return { templateVersionRecognized: versionOk === 'current', missingSheets: ['tenantsLeases'], sheets: {}, ok: false }
  if (parsed.headerMismatch) return { templateVersionRecognized: versionOk === 'current', missingSheets: [], headerMismatch: true, sheets: {}, ok: false }

  const unitRefs = [...new Set(parsed.rows.filter((r) => r.status === 'pending').map((r) => r.fields.unitRef).filter(Boolean))]
  const durableUnits = await lookupDurableRefs(organizationId, 'unit', unitRefs)

  const pendingEmails = parsed.rows.filter((r) => r.status === 'pending' && r.fields.email).map((r) => r.fields.email)
  const existingTenantEmails = pendingEmails.length
    ? new Set((await db.query('SELECT email FROM tenants WHERE organization_id = ? AND email IN (?)', [organizationId, pendingEmails]))[0].map((r) => r.email))
    : new Set()

  // A unit can only take on one active tenant row per import run, and must not already have
  // a live lease from before - occupancy conflicts are exactly what section 7 asks to guard.
  const unitIds = [...durableUnits.values()]
  const [activeLeaseRows] = unitIds.length
    ? await db.query(`SELECT unit_id FROM leases WHERE unit_id IN (?) AND status IN ('Active', 'Renewed')`, [unitIds])
    : [[]]
  const unitsWithActiveLease = new Set(activeLeaseRows.map((r) => r.unit_id))
  const seenUnitsThisFile = new Set()

  for (const row of parsed.rows) {
    if (row.status !== 'pending') continue
    const unitId = durableUnits.get(row.fields.unitRef)
    if (!unitId) {
      row.errors.push({ field: 'Unit Ref', message: `No existing unit found for Unit Ref "${row.fields.unitRef}". Import that unit first, or map this reference manually below.` })
      row.status = 'error'
      row.unresolvedReference = { entityType: 'unit', refCode: row.fields.unitRef }
      row.suggestedMatches = await findSuggestedMatches(organizationId, 'unit')
      continue
    }
    if (row.fields.endDate && row.fields.startDate && row.fields.endDate < row.fields.startDate) {
      row.errors.push({ field: 'Lease End Date', message: 'Lease End Date must be after Lease Start Date.' })
      row.status = 'error'
      continue
    }
    if (row.fields.email && existingTenantEmails.has(row.fields.email)) {
      row.errors.push({ field: 'Tenant Email', message: 'A tenant with this email already exists in this organization. Remove this row or add the lease from inside the app.' })
      row.status = 'error'
      continue
    }
    const status = row.fields.status || 'Active'
    if (status !== 'Former') {
      if (unitsWithActiveLease.has(unitId) || seenUnitsThisFile.has(unitId)) {
        row.errors.push({ field: 'Unit Ref', message: 'This unit already has an active lease - end it first, or mark this row as Former.' })
        row.status = 'error'
        continue
      }
      seenUnitsThisFile.add(unitId)
    }
    row.resolvedUnitId = unitId
    row.status = 'create'
  }

  const counts = countStatuses(parsed.rows)
  return { templateVersionRecognized: versionOk === 'current', missingSheets: [], sheets: { tenantsLeases: { rows: parsed.rows, counts } }, ok: counts.error === 0 }
}

export async function commitTenantsLeasesImport(organizationId, userId, buffer) {
  const analysis = await analyzeTenantsLeasesImport(organizationId, buffer)
  const connection = await db.getConnection()
  let created = 0
  const skipped = 0
  try {
    await connection.beginTransaction()
    for (const row of analysis.sheets.tenantsLeases.rows) {
      if (row.status !== 'create') continue
      const status = row.fields.status || 'Active'
      const [tenantResult] = await connection.execute(
        `INSERT INTO tenants (organization_id, full_name, email, phone, status) VALUES (?, ?, ?, ?, ?)`,
        [organizationId, row.fields.fullName, row.fields.email || null, row.fields.phone || null, status === 'Former' ? 'Former' : 'Active'],
      )
      const endDate = row.fields.endDate || (() => {
        const d = new Date(row.fields.startDate)
        d.setFullYear(d.getFullYear() + 1)
        return d.toISOString().slice(0, 10)
      })()
      await connection.execute(
        `INSERT INTO leases (organization_id, tenant_id, unit_id, start_date, end_date, rent_amount, security_deposit, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [organizationId, tenantResult.insertId, row.resolvedUnitId, row.fields.startDate, endDate, row.fields.rentAmount, row.fields.securityDeposit ?? 0, status === 'Former' ? 'Terminated' : 'Active'],
      )
      if (status !== 'Former') {
        await connection.execute(`UPDATE units SET availability_status = 'Occupied' WHERE id = ?`, [row.resolvedUnitId])
      }
      created += 1
    }
    await writeImportAudit(connection, organizationId, userId, 'TenantsLeases', { created, skipped })
    await connection.commit()
    return { created: { leases: created }, skipped: { leases: skipped }, analysis }
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export async function analyzeVendorsWorkbook(organizationId, buffer) {
  const workbook = await loadWorkbookTolerant(buffer)
  const versionOk = detectTemplateVersion(workbook)
  if (versionOk === 'old') return { templateVersionRecognized: false, oldTemplateDetected: true, missingSheets: [], sheets: {}, ok: false }
  const parsed = parseAndValidateSheet(workbook, 'vendors')
  if (!parsed.found) return { templateVersionRecognized: versionOk === 'current', missingSheets: ['vendors'], sheets: {}, ok: false }
  if (parsed.headerMismatch) return { templateVersionRecognized: versionOk === 'current', missingSheets: [], headerMismatch: true, sheets: {}, ok: false }

  const names = parsed.rows.filter((r) => r.status === 'pending').map((r) => r.fields.name)
  const existing = names.length
    ? new Set((await db.query('SELECT name FROM vendors WHERE organization_id = ? AND name IN (?)', [organizationId, names]))[0].map((r) => r.name))
    : new Set()
  for (const row of parsed.rows) {
    if (row.status !== 'pending') continue
    row.status = existing.has(row.fields.name) ? 'skip' : 'create'
    if (row.status === 'skip') row.skipReason = 'A vendor with this name already exists.'
  }
  const counts = countStatuses(parsed.rows)
  return { templateVersionRecognized: versionOk === 'current', missingSheets: [], sheets: { vendors: { rows: parsed.rows, counts } }, ok: counts.error === 0 }
}

export async function commitVendorsImport(organizationId, userId, buffer) {
  const analysis = await analyzeVendorsWorkbook(organizationId, buffer)
  const connection = await db.getConnection()
  let created = 0
  let skipped = 0
  try {
    await connection.beginTransaction()
    for (const row of analysis.sheets.vendors.rows) {
      if (row.status === 'skip') {
        skipped += 1
        continue
      }
      if (row.status !== 'create') continue
      await connection.execute(
        `INSERT INTO vendors (organization_id, name, service_category, phone, email, is_active) VALUES (?, ?, ?, ?, ?, 1)`,
        [organizationId, row.fields.name, row.fields.serviceCategory, row.fields.phone || null, row.fields.email || null],
      )
      created += 1
    }
    await writeImportAudit(connection, organizationId, userId, 'Vendors', { created, skipped })
    await connection.commit()
    return { created: { vendors: created }, skipped: { vendors: skipped }, analysis }
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

function countStatuses(rows) {
  return {
    total: rows.length,
    create: rows.filter((r) => r.status === 'create').length,
    skip: rows.filter((r) => r.status === 'skip').length,
    error: rows.filter((r) => r.status === 'error').length,
  }
}

async function writeImportAudit(connection, organizationId, userId, entityId, details) {
  await connection.execute(
    `INSERT INTO audit_logs (organization_id, user_id, action, entity_type, entity_id, details)
     VALUES (?, ?, 'BULK_IMPORT', 'Import', ?, ?)`,
    [organizationId, userId, entityId, JSON.stringify(details)],
  )
}

// --- Combined onboarding workbook (kept for backward compatibility - see
// ESTATEFLOW_MODULE_LEVEL_EXCEL_IMPORT_REPORT.md section on the centralized page's fate).
// Rewritten to use the same durable import_references table as the per-module importers,
// so a combined-workbook import and later per-module imports stay consistent with each
// other instead of being two separate duplicate-detection systems. ---

export async function analyzeOnboardingWorkbook(organizationId, buffer) {
  const workbook = await loadWorkbookTolerant(buffer)
  const versionOk = detectTemplateVersion(workbook)
  if (versionOk === 'old') return { templateVersionRecognized: false, oldTemplateDetected: true, missingSheets: [], sheets: {}, ok: false }

  const parsed = {}
  for (const key of ONBOARDING_SHEET_ORDER) parsed[key] = parseSheet(workbook, SHEETS[key])
  const missingSheets = ONBOARDING_SHEET_ORDER.filter((key) => !parsed[key].found)
  const result = { templateVersionRecognized: versionOk === 'current', missingSheets, sheets: {} }

  for (const key of ONBOARDING_SHEET_ORDER) {
    const contract = SHEETS[key]
    const rows = []
    const seenRefs = new Set()
    for (const { rowNumber, raw } of parsed[key].rows) {
      const fields = {}
      const errors = []
      for (const col of contract.columns) {
        const { value, error } = validateCell(col, raw[col.key])
        fields[col.key] = value
        if (error) errors.push({ field: col.header, message: error })
      }
      if (fields.ref && seenRefs.has(fields.ref)) errors.push({ field: contract.refColumn, message: `Duplicate ${contract.refColumn} "${fields.ref}" in this sheet.` })
      if (fields.ref) seenRefs.add(fields.ref)
      rows.push({ rowNumber, fields, errors, status: errors.length ? 'error' : 'pending' })
    }
    result.sheets[key] = rows
  }

  // Resolve against durable refs first (records from earlier, separate imports), falling
  // back to this same workbook's own earlier sheets for backward compatibility.
  const durableOwners = await lookupDurableRefs(organizationId, 'owner', result.sheets.owners.filter((r) => r.fields.ref).map((r) => r.fields.ref))
  const inFileOwners = new Map(result.sheets.owners.filter((r) => r.status !== 'error' && r.fields.ref).map((r) => [r.fields.ref, r]))
  for (const row of result.sheets.properties) {
    if (row.status === 'error') continue
    if (!durableOwners.has(row.fields.ownerRef) && !inFileOwners.has(row.fields.ownerRef)) {
      row.errors.push({ field: 'Owner Ref', message: `No Owner Ref "${row.fields.ownerRef}" found.` })
      row.status = 'error'
    }
  }

  const durableProperties = await lookupDurableRefs(organizationId, 'property', result.sheets.properties.filter((r) => r.fields.ref).map((r) => r.fields.ref))
  const inFileProperties = new Map(result.sheets.properties.filter((r) => r.status !== 'error' && r.fields.ref).map((r) => [r.fields.ref, r]))
  const seenUnitNumbersPerProperty = new Set()
  for (const row of result.sheets.units) {
    if (row.status === 'error') continue
    if (!durableProperties.has(row.fields.propertyRef) && !inFileProperties.has(row.fields.propertyRef)) {
      row.errors.push({ field: 'Property Ref', message: `No Property Ref "${row.fields.propertyRef}" found.` })
      row.status = 'error'
      continue
    }
    const key = `${row.fields.propertyRef}::${row.fields.unitNumber}`
    if (seenUnitNumbersPerProperty.has(key)) {
      row.errors.push({ field: 'Unit Number / Name', message: `Duplicate unit number "${row.fields.unitNumber}" for this property in this sheet.` })
      row.status = 'error'
    } else {
      seenUnitNumbersPerProperty.add(key)
    }
  }

  const durableUnits = await lookupDurableRefs(organizationId, 'unit', result.sheets.units.filter((r) => r.fields.ref).map((r) => r.fields.ref))
  const inFileUnits = new Map(result.sheets.units.filter((r) => r.status !== 'error' && r.fields.ref).map((r) => [r.fields.ref, r]))
  const seenUnitRefsThisImport = new Set()
  for (const row of result.sheets.tenantsLeases) {
    if (row.status === 'error') continue
    if (!durableUnits.has(row.fields.unitRef) && !inFileUnits.has(row.fields.unitRef)) {
      row.errors.push({ field: 'Unit Ref', message: `No Unit Ref "${row.fields.unitRef}" found.` })
      row.status = 'error'
      continue
    }
    if (row.fields.endDate && row.fields.startDate && row.fields.endDate < row.fields.startDate) {
      row.errors.push({ field: 'Lease End Date', message: 'Lease End Date must be after Lease Start Date.' })
      row.status = 'error'
      continue
    }
    if (seenUnitRefsThisImport.has(row.fields.unitRef)) {
      row.errors.push({ field: 'Unit Ref', message: `Unit Ref "${row.fields.unitRef}" already has a tenant row earlier in this sheet.` })
      row.status = 'error'
      continue
    }
    seenUnitRefsThisImport.add(row.fields.unitRef)
  }

  // Duplicate detection: durable ref first (true cross-upload dedup, fixes the old
  // same-titled-property-twice problem), then email/unit-number as a fallback for refs that
  // have never been seen before.
  for (const row of result.sheets.owners) {
    if (row.status !== 'pending') continue
    if (durableOwners.has(row.fields.ref)) { row.status = 'skip'; row.skipReason = 'This reference already points to an existing owner.'; continue }
    row.status = 'pending' // resolved in the email pass below
  }
  if (result.sheets.owners.some((r) => r.status === 'pending')) {
    const emails = result.sheets.owners.filter((r) => r.status === 'pending' && r.fields.email).map((r) => r.fields.email)
    const existing = emails.length
      ? new Set((await db.query('SELECT email FROM owners WHERE organization_id = ? AND email IN (?)', [organizationId, emails]))[0].map((r) => r.email))
      : new Set()
    for (const row of result.sheets.owners) {
      if (row.status !== 'pending') continue
      row.status = row.fields.email && existing.has(row.fields.email) ? 'skip' : 'create'
      if (row.status === 'skip') row.skipReason = 'An owner with this email already exists.'
    }
  }

  for (const row of result.sheets.properties) {
    if (row.status !== 'pending') continue
    row.status = durableProperties.has(row.fields.ref) ? 'skip' : 'create'
    if (row.status === 'skip') row.skipReason = 'This reference already points to an existing property.'
  }

  for (const row of result.sheets.units) {
    if (row.status !== 'pending') continue
    row.status = durableUnits.has(row.fields.ref) ? 'skip' : 'create'
    if (row.status === 'skip') row.skipReason = 'This reference already points to an existing unit.'
  }

  {
    const pendingTenantEmails = result.sheets.tenantsLeases.filter((r) => r.status === 'pending' && r.fields.email).map((r) => r.fields.email)
    const existingTenantEmails = pendingTenantEmails.length
      ? new Set((await db.query('SELECT email FROM tenants WHERE organization_id = ? AND email IN (?)', [organizationId, pendingTenantEmails]))[0].map((r) => r.email))
      : new Set()
    for (const row of result.sheets.tenantsLeases) {
      if (row.status !== 'pending') continue
      if (row.fields.email && existingTenantEmails.has(row.fields.email)) {
        row.errors.push({ field: 'Tenant Email', message: 'A tenant with this email already exists in this organization. Remove this row or add the lease from inside the app.' })
        row.status = 'error'
        continue
      }
      row.status = 'create'
    }
  }

  for (const key of ONBOARDING_SHEET_ORDER) {
    const rows = result.sheets[key]
    result.sheets[key] = { rows, counts: countStatuses(rows) }
  }
  result.ok = !missingSheets.length && ONBOARDING_SHEET_ORDER.every((k) => result.sheets[k].counts.error === 0)
  return result
}

export async function commitOnboardingImport(organizationId, userId, buffer) {
  const analysis = await analyzeOnboardingWorkbook(organizationId, buffer)
  const connection = await db.getConnection()
  const refToId = { owners: new Map(), properties: new Map(), units: new Map() }
  const created = { owners: 0, properties: 0, units: 0, leases: 0 }
  const skipped = { owners: 0, properties: 0, units: 0, leases: 0 }

  try {
    await connection.beginTransaction()

    for (const row of analysis.sheets.owners.rows) {
      if (row.status === 'skip') {
        skipped.owners += 1
        let id = (await lookupDurableRefs(organizationId, 'owner', [row.fields.ref])).get(row.fields.ref)
        if (!id && row.fields.email) {
          const [[existing]] = await connection.query('SELECT id FROM owners WHERE organization_id = ? AND email = ?', [organizationId, row.fields.email])
          id = existing?.id
        }
        if (id) { refToId.owners.set(row.fields.ref, id); await recordDurableRef(connection, organizationId, 'owner', row.fields.ref, id, userId) }
        continue
      }
      if (row.status !== 'create') continue
      const [result] = await connection.execute(
        `INSERT INTO owners (organization_id, full_name, email, phone, management_fee_type, management_fee_value, is_active)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [organizationId, row.fields.fullName, row.fields.email || null, row.fields.phone || null, row.fields.feeType || 'Percentage', row.fields.feeValue ?? 0],
      )
      refToId.owners.set(row.fields.ref, result.insertId)
      await recordDurableRef(connection, organizationId, 'owner', row.fields.ref, result.insertId, userId)
      created.owners += 1
    }

    for (const row of analysis.sheets.properties.rows) {
      if (row.status === 'skip') {
        skipped.properties += 1
        const id = (await lookupDurableRefs(organizationId, 'property', [row.fields.ref])).get(row.fields.ref)
        if (id) refToId.properties.set(row.fields.ref, id)
        continue
      }
      if (row.status !== 'create') continue
      const ownerId = refToId.owners.get(row.fields.ownerRef) || (await lookupDurableRefs(organizationId, 'owner', [row.fields.ownerRef])).get(row.fields.ownerRef)
      const [[owner]] = await connection.query('SELECT full_name FROM owners WHERE id = ?', [ownerId])
      const location = [row.fields.addressLine, row.fields.city, row.fields.region].filter(Boolean).join(', ') || row.fields.title
      const notesParts = [row.fields.propertyType ? `Property type: ${row.fields.propertyType}` : null, row.fields.notes || null].filter(Boolean)
      const id = `property-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      await connection.execute(
        `INSERT INTO properties
          (id, organization_id, title, category, location, region, city, address_line, owner_name, owner_id, price_label, status, bedrooms, bathrooms, unit_count, document_count, internet_ready, notes)
         VALUES (?, ?, ?, 'Residential', ?, ?, ?, ?, ?, ?, 'Contact for pricing', 'Active', 0, 0, 0, 0, 0, ?)`,
        [id, organizationId, row.fields.title, location, row.fields.region || null, row.fields.city || null, row.fields.addressLine || null, owner?.full_name || 'Unknown', ownerId, notesParts.join(' | ') || null],
      )
      refToId.properties.set(row.fields.ref, id)
      await recordDurableRef(connection, organizationId, 'property', row.fields.ref, id, userId)
      created.properties += 1
    }

    for (const row of analysis.sheets.units.rows) {
      if (row.status === 'skip') { skipped.units += 1; continue }
      if (row.status !== 'create') continue
      const propertyId = refToId.properties.get(row.fields.propertyRef) || (await lookupDurableRefs(organizationId, 'property', [row.fields.propertyRef])).get(row.fields.propertyRef)
      const [result] = await connection.execute(
        `INSERT INTO units
          (organization_id, property_id, unit_type, unit_category, unit_subtype, listing_type, unit_number,
           rent_amount, security_deposit, service_charge, availability_status, furnishing, is_active)
         VALUES (?, ?, 'Apartment', 'Residential', ?, 'ForRent', ?, ?, ?, ?, ?, ?, 1)`,
        [
          organizationId, propertyId, row.fields.unitSubtype || null, row.fields.unitNumber,
          row.fields.rentAmount, row.fields.securityDeposit ?? null, row.fields.serviceCharge ?? null,
          row.fields.availabilityStatus, row.fields.furnished === 'Yes' ? 'Furnished' : (row.fields.furnished === 'No' ? 'Unfurnished' : null),
        ],
      )
      refToId.units.set(row.fields.ref, result.insertId)
      await recordDurableRef(connection, organizationId, 'unit', row.fields.ref, result.insertId, userId)
      created.units += 1
      await connection.execute('UPDATE properties SET unit_count = unit_count + 1 WHERE id = ?', [propertyId])
    }

    for (const row of analysis.sheets.tenantsLeases.rows) {
      if (row.status !== 'create') continue
      const unitId = refToId.units.get(row.fields.unitRef) || (await lookupDurableRefs(organizationId, 'unit', [row.fields.unitRef])).get(row.fields.unitRef)
      const status = row.fields.status || 'Active'
      const [tenantResult] = await connection.execute(
        `INSERT INTO tenants (organization_id, full_name, email, phone, status) VALUES (?, ?, ?, ?, ?)`,
        [organizationId, row.fields.fullName, row.fields.email || null, row.fields.phone || null, status === 'Former' ? 'Former' : 'Active'],
      )
      const endDate = row.fields.endDate || (() => {
        const d = new Date(row.fields.startDate)
        d.setFullYear(d.getFullYear() + 1)
        return d.toISOString().slice(0, 10)
      })()
      await connection.execute(
        `INSERT INTO leases (organization_id, tenant_id, unit_id, start_date, end_date, rent_amount, security_deposit, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [organizationId, tenantResult.insertId, unitId, row.fields.startDate, endDate, row.fields.rentAmount, row.fields.securityDeposit ?? 0, status === 'Former' ? 'Terminated' : 'Active'],
      )
      if (status !== 'Former') await connection.execute(`UPDATE units SET availability_status = 'Occupied' WHERE id = ?`, [unitId])
      created.leases += 1
    }

    await writeImportAudit(connection, organizationId, userId, 'Onboarding', { created, skipped })
    await connection.commit()
    return { created, skipped, analysis }
  } catch (error) {
    await connection.rollback()
    throw error
  } finally {
    connection.release()
  }
}

export { SHEETS, ONBOARDING_SHEET_ORDER, REF_ENTITY_TYPE, TEMPLATE_VERSION }
