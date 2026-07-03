import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { getDashboardSummary } from '../repositories/dashboard.repository.js'

export const dashboardRouter = Router()
dashboardRouter.use(requireAuth)

dashboardRouter.get('/summary', async (req, res) => {
  res.json(await getDashboardSummary({ month: req.query.month }))
})
