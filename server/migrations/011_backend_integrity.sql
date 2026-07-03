CREATE TABLE journal_batches (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  reference_number VARCHAR(120) NOT NULL UNIQUE,
  entry_date DATE NOT NULL,
  memo TEXT NOT NULL,
  property_id VARCHAR(80) NULL,
  source_type ENUM('Payment', 'JournalEntry', 'Expense', 'Refund') NOT NULL DEFAULT 'JournalEntry',
  source_id VARCHAR(80) NULL,
  status ENUM('Posted', 'Reversed') NOT NULL DEFAULT 'Posted',
  created_by_user_id VARCHAR(40) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_journal_batches_date (entry_date),
  CONSTRAINT fk_journal_batches_property
    FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE SET NULL,
  CONSTRAINT fk_journal_batches_user
    FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE ledger_transactions
  ADD COLUMN journal_batch_id BIGINT NULL AFTER id,
  ADD INDEX idx_ledger_journal_batch (journal_batch_id),
  ADD CONSTRAINT fk_ledger_journal_batch
    FOREIGN KEY (journal_batch_id) REFERENCES journal_batches(id) ON DELETE RESTRICT;

