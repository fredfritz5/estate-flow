-- Amenities as real structured data (a fixed reference list + a join table) instead of
-- a free-text box, so "which units have a swimming pool" is a real query, not a guess
-- based on whatever words someone happened to type.
CREATE TABLE IF NOT EXISTS amenities (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(60) NOT NULL UNIQUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS unit_amenities (
  unit_id INT NOT NULL,
  amenity_id INT NOT NULL,
  PRIMARY KEY (unit_id, amenity_id),
  FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE CASCADE,
  FOREIGN KEY (amenity_id) REFERENCES amenities(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO amenities (name) VALUES
  ('Balcony'), ('Swimming Pool'), ('Gym'), ('Backup Generator'), ('CCTV'), ('Lift'),
  ('Borehole'), ('Garden'), ('Fibre Internet'), ('Solar Power'),
  ('Children''s Playground'), ('Club House'), ('Electric Fence');
