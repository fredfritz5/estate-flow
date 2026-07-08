ALTER TABLE tenants
  ADD COLUMN kra_pin VARCHAR(20) NULL AFTER national_id_number,
  ADD INDEX idx_tenants_kra_pin (kra_pin);

ALTER TABLE vendors
  ADD COLUMN kra_pin VARCHAR(20) NULL AFTER email,
  ADD INDEX idx_vendors_kra_pin (kra_pin);

ALTER TABLE units
  ADD COLUMN currency ENUM('KES', 'USD') NOT NULL DEFAULT 'KES' AFTER sale_price;
