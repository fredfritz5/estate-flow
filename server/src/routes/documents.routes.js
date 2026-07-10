import fs from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { Router } from 'express'
import multer from 'multer'
import { requireAuth, requirePermission, resolveOrgScope } from '../middleware/auth.js'
import { validateBody } from '../middleware/validate.js'
import { permissions } from '../security/permissions.js'
import { createDocument, deleteDocument, findDocumentById, listDocuments } from '../repositories/document.repository.js'

const uploadRoot = path.resolve(process.cwd(), 'uploads')
const documentUploadRoot = path.join(uploadRoot, 'documents')
const allowedEntityTypes = new Set([
  'Lease',
  'Property',
  'Tenant',
  'Owner',
  'Unit',
  'Sale',
  'Invoice',
  'Payment',
  'Maintenance',
  'MaintenanceRequest',
  'WorkOrder',
  'Vendor',
  'Expense',
  'Quote',
  'VendorBill',
  'VendorPayment',
])
const allowedMimeTypes = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/jpeg',
  'image/png',
  'image/webp',
])

function safeSegment(value) {
  return String(value || 'general')
    .replace(/[^a-z0-9_-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'general'
}

function safeFileName(fileName) {
  const ext = path.extname(fileName)
  const base = path.basename(fileName, ext)
  return `${safeSegment(base)}-${Date.now()}-${randomUUID()}${ext.toLowerCase()}`
}

const storage = multer.diskStorage({
  async destination(req, file, callback) {
    try {
      const entityType = safeSegment(req.body.entityType)
      const entityId = safeSegment(req.body.entityId)
      const destination = path.join(documentUploadRoot, entityType, entityId)
      await fs.mkdir(destination, { recursive: true })
      callback(null, destination)
    } catch (error) {
      callback(error)
    }
  },
  filename(req, file, callback) {
    callback(null, safeFileName(file.originalname))
  },
})

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 12,
  },
  fileFilter(req, file, callback) {
    if (allowedMimeTypes.has(file.mimetype)) return callback(null, true)
    return callback(Object.assign(new Error('Unsupported file type.'), { status: 400 }))
  },
})

export const documentsRouter = Router()
documentsRouter.use(requireAuth)

documentsRouter.get('/', requirePermission(permissions.DOCUMENT_READ), async (req, res) => {
  const documents = await listDocuments(resolveOrgScope(req), req.query)
  res.json({ data: documents, total: documents.length })
})

documentsRouter.get('/:id/download', requirePermission(permissions.DOCUMENT_READ), async (req, res) => {
  const document = await findDocumentById(resolveOrgScope(req), req.params.id)
  if (!document) return res.status(404).json({ message: 'Document not found.' })
  const filePath = path.resolve(process.cwd(), document.storagePath)
  if (!filePath.startsWith(documentUploadRoot)) return res.status(400).json({ message: 'Document storage path is invalid.' })
  try {
    await fs.access(filePath)
  } catch {
    return res.status(404).json({ message: 'Document file is missing.' })
  }
  return res.download(filePath, document.fileName)
})

documentsRouter.post('/', requirePermission(permissions.DOCUMENT_WRITE), validateBody({ required: ['entityType', 'entityId', 'fileName'] }), async (req, res) => {
  const { entityType, entityId, fileName, storagePath } = req.body
  if (!allowedEntityTypes.has(entityType)) {
    return res.status(400).json({ message: 'Unsupported document entity type.' })
  }
  if (!entityId) return res.status(400).json({ message: 'Document entity id is required.' })
  const document = await createDocument(resolveOrgScope(req), {
    entityType,
    entityId,
    fileName: fileName || `${entityType}-${entityId}`,
    storagePath: storagePath || '',
    publicUrl: req.body.publicUrl || '',
    mimeType: req.body.mimeType || null,
    sizeBytes: req.body.sizeBytes || 0,
    uploadedByUserId: req.user?.id,
  })
  res.status(201).json(document)
})

documentsRouter.post('/upload', requirePermission(permissions.DOCUMENT_WRITE), upload.array('files', 12), async (req, res) => {
  const { entityType, entityId } = req.body
  if (!allowedEntityTypes.has(entityType)) {
    return res.status(400).json({ message: 'Unsupported document entity type.' })
  }
  if (!entityId) {
    return res.status(400).json({ message: 'Document entity id is required.' })
  }
  if (!req.files?.length) {
    return res.status(400).json({ message: 'At least one file is required.' })
  }

  const documents = []
  for (const file of req.files) {
    const relativePath = path.relative(process.cwd(), file.path).replace(/\\/g, '/')
    const publicUrl = `/${relativePath}`
    documents.push(await createDocument(resolveOrgScope(req), {
      entityType,
      entityId,
      fileName: file.originalname,
      storagePath: relativePath,
      publicUrl,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      uploadedByUserId: req.user?.id,
    }))
  }

  res.status(201).json({ data: documents, total: documents.length })
})

documentsRouter.delete('/:id', requirePermission(permissions.DATA_DELETE), async (req, res) => {
  const storagePath = await deleteDocument(resolveOrgScope(req), req.params.id)
  if (!storagePath) return res.status(404).json({ message: 'Document not found.' })

  try {
    await fs.unlink(path.resolve(process.cwd(), storagePath))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }

  return res.status(204).end()
})
