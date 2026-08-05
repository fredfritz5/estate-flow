-- Unit type taxonomy: adds a category + free-text subtype pair (VARCHAR, validated in
-- the app layer, same pattern already used by properties.status) covering the full
-- ~60-item type list, so it can grow without a migration each time. Deliberately
-- ADDITIVE rather than replacing the existing unit_type column - unit_type is read by
-- 13 different files across the backend, frontend, and tests, and a hard cutover right
-- now is a bigger, riskier change than this deadline allows. unit_type keeps working
-- exactly as it does today; unit_category/unit_subtype are the richer fields the new
-- unit form writes to going forward. A later pass can migrate all 13 call sites off
-- unit_type and drop it once nothing depends on it.
ALTER TABLE units
  ADD COLUMN unit_category VARCHAR(20) NOT NULL DEFAULT 'Residential' AFTER unit_type,
  ADD COLUMN unit_subtype VARCHAR(60) NULL AFTER unit_category,
  ADD INDEX idx_units_category (unit_category);

UPDATE units SET
  unit_category = CASE unit_type
    WHEN 'Apartment' THEN 'Residential'
    WHEN 'House' THEN 'Residential'
    WHEN 'Office' THEN 'Commercial'
    WHEN 'Shop' THEN 'Commercial'
    WHEN 'Land' THEN 'Land'
    ELSE 'Residential'
  END,
  unit_subtype = unit_type;

-- "Both" (a unit simultaneously listed for rent and for sale) alongside the existing
-- ForRent/ForSale values.
ALTER TABLE units
  MODIFY COLUMN listing_type ENUM('ForRent', 'ForSale', 'Both') NOT NULL DEFAULT 'ForRent';

-- Full availability lifecycle instead of the current 4 states.
ALTER TABLE units
  MODIFY COLUMN availability_status
    ENUM('Vacant', 'Occupied', 'Reserved', 'UnderNotice', 'UnderMaintenance', 'OffMarket', 'Archived')
    NOT NULL DEFAULT 'Vacant';

-- Physical details - all optional, filled in as known.
ALTER TABLE units
  ADD COLUMN block_wing VARCHAR(80) NULL AFTER unit_number,
  ADD COLUMN area_sqm DECIMAL(10, 2) NULL,
  ADD COLUMN toilets INT NULL,
  ADD COLUMN kitchens INT NULL,
  ADD COLUMN balconies INT NULL,
  ADD COLUMN parking_spaces INT NULL,
  ADD COLUMN furnishing ENUM('Unfurnished', 'SemiFurnished', 'Furnished') NULL,
  ADD COLUMN year_built YEAR NULL,
  ADD COLUMN unit_orientation VARCHAR(60) NULL;

-- Pricing detail beyond the existing rent_amount/sale_price - rent-side only, since
-- sale-side pricing is just sale_price (already there) plus currency (already there).
ALTER TABLE units
  ADD COLUMN security_deposit DECIMAL(12, 2) NULL,
  ADD COLUMN service_charge DECIMAL(12, 2) NULL,
  ADD COLUMN billing_frequency ENUM('Monthly', 'Quarterly', 'Annual') NULL DEFAULT 'Monthly';

-- Utilities metadata - useful for reconciling meter-based bills against what a tenant
-- is charged, and for tenant-facing "is this unit internet-ready" type questions.
ALTER TABLE units
  ADD COLUMN water_meter_number VARCHAR(60) NULL,
  ADD COLUMN electricity_meter_number VARCHAR(60) NULL,
  ADD COLUMN internet_ready TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN sewer_type ENUM('Mains', 'Septic', 'None') NULL;
