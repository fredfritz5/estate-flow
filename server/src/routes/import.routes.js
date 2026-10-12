import { Router } from 'express'
import multer from 'multer'
import { requireAuth, resolveOrgScope } from '../middleware/auth.js'
import { permissions } from '../security/permissions.js'
import {
  analyzeOnboardingWorkbook,
  analyzeOwnersImport,
  analyzePropertiesImport,
  analyzeTenantsLeasesImport,
  analyzeUnitsImport,
  analyzeVendorsWorkbook,
  commitOnboardingImport,
  commitOwnersImport,
  commitPropertiesImport,
  commitTenantsLeasesImport,
  commitUnitsImport,
  commitVendorsImport,
  generateModuleTemplate,
  generateOnboardingTemplate,
  generateVendorsTemplate,
  mapImportReference,
} from '../services/bulkImport.service.js'

// Bulk-import workbooks are parsed entirely in memory and never written to disk - unlike
// the documents module, the uploaded file itself isn't a record worth keeping, only the
// rows it produces.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter(req, file, callback) {
    const allowed = new Set([
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
    ])
    if (allowed.has(file.mimetype)) return callback(null, true)
    return callback(Object.assign(new Error('Please upload an .xlsx file.'), { status: 400 }))
  },
})

const ONBOARDING_PERMISSIONS = [
  permissions.OWNER_MANAGE,
  permissions.PROPERTY_CREATE,
  permissions.UNIT_CREATE,
  permissions.TENANT_CREATE,
  permissions.LEASE_CREATE,
]

function requireAllPermissions(required) {
  return (req, res, next) => {
    const missing = required.filter((permission) => !req.user?.permissions?.includes(permission))
    if (missing.length) {
      return res.status(403).json({ message: 'You do not have permission to perform this import.', missingPermissions: missing })
    }
    return next()
  }
}

function moduleRoutes(router, { path, permission, template, analyze, commit, buildContext }) {
  router.get(`/${path}/template`, requireAllPermissions([permission]), async (req, res) => {
    const workbook = template()
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', `attachment; filename="RazzoProperty-${path}-Template.xlsx"`)
    await workbook.xlsx.write(res)
    res.end()
  })

  router.post(`/${path}/preview`, requireAllPermissions([permission]), upload.single('file'), async (req, res) => {
    if (!req.file) return res.status(400).json({ message: 'An .xlsx file is required.' })
    const context = buildContext ? buildContext(req) : undefined
    const analysis = await analyze(resolveOrgScope(req), req.file.buffer, context)
    return res.json(analysis)
  })

  router.post(`/${path}/confirm`, requireAllPermissions([permission]), upload.single('file'), async (req, res) => {
    if (!req.file) return res.status(400).json({ message: 'An .xlsx file is required.' })
    const context = buildContext ? buildContext(req) : undefined
    const result = await commit(resolveOrgScope(req), req.user.id, req.file.buffer, context)
    return res.status(201).json(result)
  })
}

export const importRouter = Router()
importRouter.use(requireAuth)

// Per-module imports - the primary, day-to-day way to bring data into a specific page.
moduleRoutes(importRouter, {
  path: 'owners',
  permission: permissions.OWNER_MANAGE,
  template: () => generateModuleTemplate('owners'),
  analyze: analyzeOwnersImport,
  commit: commitOwnersImport,
})
moduleRoutes(importRouter, {
  path: 'properties',
  permission: permissions.PROPERTY_CREATE,
  template: () => generateModuleTemplate('properties'),
  analyze: analyzePropertiesImport,
  commit: commitPropertiesImport,
})
moduleRoutes(importRouter, {
  path: 'units',
  permission: permissions.UNIT_CREATE,
  template: () => generateModuleTemplate('units'),
  analyze: (organizationId, buffer, context) => analyzeUnitsImport(organizationId, buffer, context),
  commit: (organizationId, userId, buffer, context) => commitUnitsImport(organizationId, userId, buffer, context),
  // Importing from a specific property's page (?propertyId=...) pre-fills that property for
  // any row that leaves Property Ref blank - the id itself is re-verified against the
  // caller's own organization server-side before it's trusted for anything.
  buildContext: (req) => ({ contextPropertyId: req.query.propertyId || req.body.propertyId || null }),
})
// Tenants & Leases rows always create a lease too, so this needs both permissions - handled
// directly rather than through the single-permission `moduleRoutes` helper above.
const requireTenantAndLease = requireAllPermissions([permissions.TENANT_CREATE, permissions.LEASE_CREATE])
importRouter.get('/tenants-leases/template', requireTenantAndLease, async (req, res) => {
  const workbook = generateModuleTemplate('tenantsLeases')
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.setHeader('Content-Disposition', 'attachment; filename="RazzoProperty-tenants-leases-Template.xlsx"')
  await workbook.xlsx.write(res)
  res.end()
})
importRouter.post('/tenants-leases/preview', requireTenantAndLease, upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'An .xlsx file is required.' })
  const analysis = await analyzeTenantsLeasesImport(resolveOrgScope(req), req.file.buffer)
  return res.json(analysis)
})
importRouter.post('/tenants-leases/confirm', requireTenantAndLease, upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'An .xlsx file is required.' })
  const result = await commitTenantsLeasesImport(resolveOrgScope(req), req.user.id, req.file.buffer)
  return res.status(201).json(result)
})

moduleRoutes(importRouter, {
  path: 'vendors',
  permission: permissions.MAINTENANCE_WRITE,
  template: generateVendorsTemplate,
  analyze: analyzeVendorsWorkbook,
  commit: commitVendorsImport,
})

// Manual reference mapping - lets an authorized user bind an unresolved reference (e.g. a
// Property Ref the Units importer couldn't find) to an existing record created by hand
// before imports began, instead of the importer guessing.
importRouter.post('/references/map', async (req, res) => {
  const { entityType, refCode, entityId } = req.body || {}
  if (!entityType || !refCode || !entityId) {
    return res.status(400).json({ message: 'entityType, refCode, and entityId are all required.' })
  }
  const permissionByType = { owner: permissions.OWNER_MANAGE, property: permissions.PROPERTY_CREATE, unit: permissions.UNIT_CREATE }
  const required = permissionByType[entityType]
  if (!required || !req.user?.permissions?.includes(required)) {
    return res.status(403).json({ message: 'You do not have permission to map this type of reference.' })
  }
  try {
    const result = await mapImportReference(resolveOrgScope(req), req.user.id, { entityType, refCode, entityId })
    return res.status(201).json(result)
  } catch (error) {
    return res.status(error.status || 500).json({ message: error.message || 'Could not map this reference.' })
  }
})

// Combined onboarding workbook - kept as an optional "advanced" path for bringing everything
// in at once; the primary experience is the per-module imports above. See
// ESTATEFLOW_MODULE_LEVEL_EXCEL_IMPORT_REPORT.md for why this was kept rather than removed.
importRouter.get('/onboarding/template', requireAllPermissions(ONBOARDING_PERMISSIONS), async (req, res) => {
  const workbook = generateOnboardingTemplate()
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.setHeader('Content-Disposition', 'attachment; filename="RazzoProperty-Onboarding-Template.xlsx"')
  await workbook.xlsx.write(res)
  res.end()
})

importRouter.post('/onboarding/preview', requireAllPermissions(ONBOARDING_PERMISSIONS), upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'An .xlsx file is required.' })
  const analysis = await analyzeOnboardingWorkbook(resolveOrgScope(req), req.file.buffer)
  return res.json(analysis)
})

importRouter.post('/onboarding/confirm', requireAllPermissions(ONBOARDING_PERMISSIONS), upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'An .xlsx file is required.' })
  const result = await commitOnboardingImport(resolveOrgScope(req), req.user.id, req.file.buffer)
  return res.status(201).json(result)
})
