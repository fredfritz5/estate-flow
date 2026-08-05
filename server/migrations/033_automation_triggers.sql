-- Replaces the hardcoded 5-stage reminder logic with a real event-trigger model: each row is
-- one reminder point an owner can add/edit/remove/reorder, carrying its own per-channel
-- template content directly rather than pointing at a fixed template_key. event_type starts
-- at 'InvoiceDue' only; widening the enum is how future automations (lease renewal, lease
-- expiry, payment received, maintenance updates, welcome messages) get added later without
-- another schema rewrite.
CREATE TABLE IF NOT EXISTS automation_triggers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  organization_id INT NOT NULL,
  event_type ENUM('InvoiceDue') NOT NULL DEFAULT 'InvoiceDue',
  label VARCHAR(120) NOT NULL,
  offset_days INT NOT NULL,
  audience JSON NOT NULL,
  channels JSON NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A late fee is billed as its own invoice line, same pattern already used for utility
-- charges, rather than mutating the original Rent invoice's amount_due.
ALTER TABLE invoices
  MODIFY COLUMN charge_type ENUM('Rent', 'Water', 'Garbage', 'Security', 'Other', 'LateFee') NOT NULL;
