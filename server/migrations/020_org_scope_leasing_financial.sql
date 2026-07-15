ALTER TABLE leases ADD COLUMN organization_id INT NULL AFTER id;
UPDATE leases SET organization_id = 1;
ALTER TABLE leases
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_leases_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_leases_organization (organization_id);

ALTER TABLE invoices ADD COLUMN organization_id INT NULL AFTER id;
UPDATE invoices SET organization_id = 1;
ALTER TABLE invoices
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_invoices_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_invoices_organization (organization_id);

ALTER TABLE payments ADD COLUMN organization_id INT NULL AFTER id;
UPDATE payments SET organization_id = 1;
ALTER TABLE payments
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_payments_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_payments_organization (organization_id);

ALTER TABLE ledger_transactions ADD COLUMN organization_id INT NULL AFTER id;
UPDATE ledger_transactions SET organization_id = 1;
ALTER TABLE ledger_transactions
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_ledger_transactions_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_ledger_transactions_organization (organization_id);

ALTER TABLE journal_batches ADD COLUMN organization_id INT NULL AFTER id;
UPDATE journal_batches SET organization_id = 1;
ALTER TABLE journal_batches
  MODIFY organization_id INT NOT NULL,
  ADD CONSTRAINT fk_journal_batches_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT,
  ADD INDEX idx_journal_batches_organization (organization_id);
