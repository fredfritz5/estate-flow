-- Correction: amenities (pool, gym, borehole, CCTV, etc.), internet readiness, and sewer
-- type are property-wide facts, not per-unit ones - a property either has a borehole or it
-- doesn't, and every unit in it shares that answer. Move them up to the property so they're
-- set once and apply to every unit under it, instead of re-entering the same data per unit.
-- Water and electricity meter numbers stay on the unit (026/025) since those genuinely are
-- per-unit. Parking spaces is dropped outright - not tracked.

ALTER TABLE properties
  ADD COLUMN internet_ready TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN sewer_type ENUM('Mains', 'Septic', 'None') NULL;

CREATE TABLE IF NOT EXISTS property_amenities (
  property_id VARCHAR(80) NOT NULL,
  amenity_id INT NOT NULL,
  PRIMARY KEY (property_id, amenity_id),
  FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE,
  FOREIGN KEY (amenity_id) REFERENCES amenities(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DROP TABLE IF EXISTS unit_amenities;

ALTER TABLE units
  DROP COLUMN parking_spaces,
  DROP COLUMN internet_ready,
  DROP COLUMN sewer_type;
