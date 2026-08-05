-- Owner-configured flat utility prices per property, applied to every unit under it (same
-- "shared building fact" precedent as amenities/internet/sewer type). Lets the recurring
-- invoice generator actually bill Water/Garbage/Security/Other automatically alongside rent,
-- instead of properties.utility_charge_types only ever recording which types apply with no
-- known amount to charge.
CREATE TABLE IF NOT EXISTS property_utility_prices (
  id INT AUTO_INCREMENT PRIMARY KEY,
  organization_id INT NOT NULL,
  property_id VARCHAR(80) NOT NULL,
  charge_type ENUM('Water', 'Garbage', 'Security', 'Other') NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  UNIQUE KEY uq_property_utility_price (property_id, charge_type),
  FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
