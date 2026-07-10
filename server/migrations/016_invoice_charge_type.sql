ALTER TABLE invoices
  ADD COLUMN charge_type ENUM('Rent', 'Water', 'Garbage', 'Other') NOT NULL DEFAULT 'Rent' AFTER lease_id,
  ADD INDEX idx_invoices_charge_type (charge_type),
  ADD INDEX idx_invoices_lease_charge_due (lease_id, charge_type, due_date);

UPDATE invoices SET charge_type = 'Rent';
