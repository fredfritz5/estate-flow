ALTER TABLE invoices
  MODIFY COLUMN charge_type ENUM('Rent', 'Water', 'Garbage', 'Security', 'Other') NOT NULL DEFAULT 'Rent';
