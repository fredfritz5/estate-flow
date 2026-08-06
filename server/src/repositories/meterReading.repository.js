import { db } from '../config/database.js'

const MONTHS_PER_PERIOD = { Monthly: 1, Quarterly: 3, Annual: 12 }

function httpError(status, message) {
  const error = new Error(message)
  error.status = status
  return error
}

// Deliberately uses local date parts, not toISOString() - see billing.repository.js for why
// (server runs in East Africa Time; UTC conversion rolls a local-midnight date back a day).
function dateOnly(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// Same period-anchoring rule generateDueInvoices() uses for the lease's Rent invoice - a
// reading belongs to whatever period the unit's active lease is currently billing, so the
// water charge it produces lines up with the same period as everything else the tenant owes.
function currentBillingPeriodStart(startDate, billingFrequency, today = new Date()) {
  const months = MONTHS_PER_PERIOD[billingFrequency] || 1
  const start = new Date(startDate)
  if (start > today) return null
  let periodStart = new Date(start)
  for (;;) {
    const nextPeriodStart = new Date(periodStart)
    nextPeriodStart.setMonth(nextPeriodStart.getMonth() + months)
    if (nextPeriodStart > today) break
    periodStart = nextPeriodStart
  }
  return periodStart
}

function mapReading(row) {
  return {
    id: row.id,
    unitId: row.unit_id,
    chargeType: row.charge_type,
    periodStart: row.period_start,
    previousReading: Number(row.previous_reading),
    currentReading: Number(row.current_reading),
    ratePerUnit: Number(row.rate_per_unit),
    amount: Number(row.amount),
    recordedByUserId: row.recorded_by_user_id,
    createdAt: row.created_at,
  }
}

// The most recent reading recorded for a unit - used to prefill "previous reading" on the
// entry form (this period's previous reading is simply last period's current reading) and to
// let the UI show whether a unit has ever been metered at all.
export async function getLatestReading(organizationId, unitId) {
  const [rows] = await db.execute(
    `SELECT * FROM unit_meter_readings
     WHERE unit_id = ? AND organization_id = ? AND charge_type = 'Water'
     ORDER BY period_start DESC LIMIT 1`,
    [unitId, organizationId],
  )
  return rows[0] ? mapReading(rows[0]) : null
}

// Records this period's reading for a unit and computes its water charge from the property's
// currently configured rate (snapshotted onto the row, so a later rate change never rewrites
// an already-billed period). Idempotent per (unit, charge_type, period) - re-entering the same
// period updates the row rather than erroring, since staff fixing a typo is a normal case.
export async function recordReading(organizationId, { unitId, currentReading, recordedByUserId }) {
  const reading = Number(currentReading)
  if (!Number.isFinite(reading) || reading < 0) throw httpError(400, 'Enter a valid current reading.')

  const [unitRows] = await db.execute(
    `SELECT u.id, u.property_id, l.start_date, l.billing_frequency
     FROM units u
     LEFT JOIN leases l ON l.unit_id = u.id AND l.status IN ('Active', 'Renewed')
     WHERE u.id = ? AND u.organization_id = ? LIMIT 1`,
    [unitId, organizationId],
  )
  const unit = unitRows[0]
  if (!unit) throw httpError(404, 'Unit not found.')
  if (!unit.start_date) throw httpError(400, 'This unit has no active lease to bill a reading against.')

  const [priceRows] = await db.execute(
    `SELECT pricing_mode, amount FROM property_utility_prices
     WHERE property_id = ? AND charge_type = 'Water' LIMIT 1`,
    [unit.property_id],
  )
  const price = priceRows[0]
  if (!price || price.pricing_mode !== 'Metered') {
    throw httpError(400, 'This property is not set to metered water billing.')
  }
  const ratePerUnit = Number(price.amount)

  const periodStart = currentBillingPeriodStart(unit.start_date, unit.billing_frequency)
  if (!periodStart) throw httpError(400, 'This unit\'s lease has not started yet.')
  const periodStartStr = dateOnly(periodStart)

  // Strictly *before* this period, not just "latest overall" - re-entering a corrected
  // reading for a period that's already recorded must not use its own old value as the
  // baseline, or a typo fix would silently zero out (or corrupt) that period's usage.
  const [previousRows] = await db.execute(
    `SELECT current_reading FROM unit_meter_readings
     WHERE unit_id = ? AND organization_id = ? AND charge_type = 'Water' AND period_start < ?
     ORDER BY period_start DESC LIMIT 1`,
    [unitId, organizationId, periodStartStr],
  )
  const previousReading = previousRows[0] ? Number(previousRows[0].current_reading) : 0
  if (reading < previousReading) {
    throw httpError(400, `Current reading cannot be less than the previous reading (${previousReading}).`)
  }
  const amount = Math.round((reading - previousReading) * ratePerUnit * 100) / 100

  await db.execute(
    `INSERT INTO unit_meter_readings
      (organization_id, unit_id, charge_type, period_start, previous_reading, current_reading, rate_per_unit, amount, recorded_by_user_id)
     VALUES (?, ?, 'Water', ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
      previous_reading = VALUES(previous_reading), current_reading = VALUES(current_reading),
      rate_per_unit = VALUES(rate_per_unit), amount = VALUES(amount), recorded_by_user_id = VALUES(recorded_by_user_id)`,
    [organizationId, unitId, periodStartStr, previousReading, reading, ratePerUnit, amount, recordedByUserId || null],
  )

  return getLatestReading(organizationId, unitId)
}
