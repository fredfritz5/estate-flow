import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { DashboardSummary } from '../../api'

type DashboardChartsProps = {
  selectedMonth: string
  summary?: DashboardSummary | null
  onMonthChange: (month: string) => void
}

const fallbackSummary: Pick<DashboardSummary, 'financials' | 'inventory'> = {
  financials: {
    month: null,
    expectedMonthlyRent: 0,
    billedAmount: 0,
    collectedAmount: 0,
    outstandingAmount: 0,
    collectionRate: 0,
    overdueInvoices: 0,
  },
  inventory: {
    propertyCount: 0,
    activeProperties: 0,
    unitCount: 0,
    occupiedUnits: 0,
    vacantUnits: 0,
    maintenanceUnits: 0,
    occupancyRate: 0,
  },
}

const inventoryColors = ['#2f7d7e', '#f0b84b', '#a04435']

function money(value: number) {
  return `KES ${new Intl.NumberFormat('en-KE').format(value)}`
}

function numericTooltipValue(value: unknown) {
  return Number(value || 0)
}

export function DashboardCharts({ selectedMonth, summary, onMonthChange }: DashboardChartsProps) {
  const dashboard = summary || fallbackSummary
  const inventoryData = [
    { name: 'Occupied', value: dashboard.inventory.occupiedUnits },
    { name: 'Vacant', value: dashboard.inventory.vacantUnits },
    { name: 'Maintenance', value: dashboard.inventory.maintenanceUnits },
  ].filter((item) => item.value > 0)

  const financialData = [
    { name: 'Expected rent', amount: dashboard.financials.expectedMonthlyRent },
    { name: 'Billed', amount: dashboard.financials.billedAmount },
    { name: 'Collected', amount: dashboard.financials.collectedAmount },
    { name: 'Outstanding', amount: dashboard.financials.outstandingAmount },
  ]

  const hasInventory = inventoryData.length > 0
  const hasFinancials = financialData.some((item) => item.amount > 0)

  return (
    <section className="dashboard-chart-grid" aria-label="Dashboard graphs">
      <article className="panel chart-panel">
        <div className="panel-heading compact">
          <div>
            <h2>Unit occupancy</h2>
            <p>{dashboard.inventory.occupancyRate}% occupied across active units.</p>
          </div>
        </div>
        <div className="chart-frame">
          {hasInventory ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={inventoryData} dataKey="value" nameKey="name" innerRadius={54} outerRadius={84} paddingAngle={3}>
                  {inventoryData.map((entry, index) => (
                    <Cell key={entry.name} fill={inventoryColors[index % inventoryColors.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value, name) => [`${numericTooltipValue(value)} units`, name || 'Units']} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="chart-empty">No unit data yet</div>
          )}
        </div>
        <div className="chart-legend">
          {['Occupied', 'Vacant', 'Maintenance'].map((label, index) => (
            <span key={label}>
              <i style={{ background: inventoryColors[index] }} />
              {label}
            </span>
          ))}
        </div>
      </article>

      <article className="panel chart-panel wide">
        <div className="panel-heading compact">
          <div>
            <h2>Rent collection</h2>
            <p>{dashboard.financials.overdueInvoices} overdue invoices need follow-up for the selected month.</p>
          </div>
          <label className="chart-month-filter">
            <span>Month</span>
            <input
              aria-label="Filter rent collection by month"
              type="month"
              value={selectedMonth}
              onChange={(event) => onMonthChange(event.target.value)}
            />
          </label>
        </div>
        <div className="chart-frame">
          {hasFinancials ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={financialData} margin={{ top: 12, right: 8, left: 8, bottom: 0 }}>
                <CartesianGrid stroke="#edf0f2" vertical={false} />
                <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: '#64717d', fontSize: 12 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: '#64717d', fontSize: 12 }} tickFormatter={(value) => `${Number(value) / 1000}k`} />
                <Tooltip formatter={(value) => money(numericTooltipValue(value))} cursor={{ fill: '#f6f8fa' }} />
                <Bar dataKey="amount" radius={[6, 6, 0, 0]} fill="#2f7d7e" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="chart-empty">No rent collection data yet</div>
          )}
        </div>
        <div className="collection-rate">
          <span>Collection rate</span>
          <strong>{dashboard.financials.collectionRate}%</strong>
          <div>
            <i style={{ width: `${Math.min(dashboard.financials.collectionRate, 100)}%` }} />
          </div>
        </div>
      </article>
    </section>
  )
}
