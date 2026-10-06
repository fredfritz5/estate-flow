import { apiClient } from './http'

export type DashboardMetric = {
  key: 'portfolioValue' | 'activeListings' | 'occupancyRate' | 'openWorkOrders'
  label: string
  value: string
  helper: string
}

export type DashboardSummary = {
  metrics: DashboardMetric[]
  financials: {
    month: string | null
    expectedMonthlyRent: number
    billedAmount: number
    collectedAmount: number
    outstandingAmount: number
    collectionRate: number
    overdueInvoices: number
  }
  inventory: {
    propertyCount: number
    activeProperties: number
    unitCount: number
    occupiedUnits: number
    vacantUnits: number
    maintenanceUnits: number
    occupancyRate: number
  }
  onboarding: {
    propertyCount: number
    unitCount: number
    teamSize: number
    tenantCount: number
  }
  activities: {
    title: string
    detail: string
    time: string
  }[]
  inbox: {
    label: string
    path: string
  }[]
}

export const dashboardApi = {
  summary: (month?: string) => apiClient.get<DashboardSummary>('/dashboard/summary', { params: month ? { month } : undefined }),
}
