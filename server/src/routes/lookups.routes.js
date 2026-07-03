import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { getLookups } from '../repositories/lookup.repository.js'

export const lookupsRouter = Router()
lookupsRouter.use(requireAuth)

lookupsRouter.get('/', async (req, res) => {
  res.json(await getLookups())
})
