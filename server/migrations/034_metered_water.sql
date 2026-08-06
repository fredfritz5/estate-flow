-- Water is the one utility charge that genuinely varies per unit (usage-based), unlike
-- garbage/security/other which stay a flat fee. pricing_mode lets an owner flip Water between
-- the two without touching the rest of property_utility_prices' shape - amount means "flat fee
-- per period" when Flat, "rate per unit of consumption" when Metered.
ALTER TABLE property_utility_prices
  ADD COLUMN pricing_mode ENUM('Flat', 'Metered') NOT NULL DEFAULT 'Flat' AFTER charge_type;

-- One row per unit per billing period a meter reading was actually recorded. rate_per_unit is
-- a snapshot of the property's rate at entry time so a later rate change never rewrites the
-- amount of an already-billed period. The unique key doubles as idempotency for re-entering a
-- corrected reading for the same period (staff typo fix), not just duplicate prevention.
CREATE TABLE IF NOT EXISTS unit_meter_readings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  organization_id INT NOT NULL,
  unit_id INT NOT NULL,
  charge_type ENUM('Water') NOT NULL DEFAULT 'Water',
  period_start DATE NOT NULL,
  previous_reading DECIMAL(12,2) NOT NULL,
  current_reading DECIMAL(12,2) NOT NULL,
  rate_per_unit DECIMAL(12,2) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  recorded_by_user_id VARCHAR(80),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_unit_meter_period (unit_id, charge_type, period_start),
  FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
