ALTER TABLE owners
  ADD COLUMN kra_pin VARCHAR(20) NULL AFTER phone,
  ADD COLUMN id_number VARCHAR(80) NULL AFTER kra_pin,
  ADD INDEX idx_owners_kra_pin (kra_pin),
  ADD INDEX idx_owners_id_number (id_number);
