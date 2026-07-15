ALTER TABLE units
  ADD COLUMN listing_type ENUM('ForRent', 'ForSale') NOT NULL DEFAULT 'ForRent' AFTER unit_type,
  ADD INDEX idx_units_listing_type (listing_type);

UPDATE units
SET listing_type = CASE
  WHEN (sale_price IS NOT NULL AND sale_price > 0) AND (rent_amount IS NULL OR rent_amount = 0) THEN 'ForSale'
  ELSE 'ForRent'
END;
