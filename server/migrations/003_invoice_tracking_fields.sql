ALTER TABLE invoices
  ADD COLUMN invoice_number VARCHAR(80) NULL AFTER id,
  ADD COLUMN issued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER lease_id,
  ADD COLUMN paid_at DATETIME NULL AFTER status,
  ADD UNIQUE KEY uq_invoices_invoice_number (invoice_number);
