CREATE TABLE owner_statements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  owner_id INT NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  rental_income DECIMAL(14,2) NOT NULL DEFAULT 0,
  other_income DECIMAL(14,2) NOT NULL DEFAULT 0,
  expenses DECIMAL(14,2) NOT NULL DEFAULT 0,
  management_fees DECIMAL(14,2) NOT NULL DEFAULT 0,
  payout_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  status ENUM('Draft', 'Approved', 'Paid') NOT NULL DEFAULT 'Draft',
  generated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by_user_id VARCHAR(40) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_owner_statement_period (owner_id, period_start, period_end),
  INDEX idx_owner_statements_status (status),
  CONSTRAINT fk_owner_statements_owner
    FOREIGN KEY (owner_id) REFERENCES owners(id) ON DELETE CASCADE,
  CONSTRAINT fk_owner_statements_user
    FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE owner_payouts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  owner_id INT NOT NULL,
  statement_id INT NULL,
  amount DECIMAL(14,2) NOT NULL,
  payout_date DATE NOT NULL,
  channel ENUM('BankTransfer', 'MobileMoney', 'Cash', 'Cheque') NOT NULL DEFAULT 'BankTransfer',
  reference_number VARCHAR(120) NULL,
  status ENUM('Pending', 'Approved', 'Paid', 'Failed', 'Cancelled') NOT NULL DEFAULT 'Pending',
  notes TEXT NULL,
  created_by_user_id VARCHAR(40) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_owner_payouts_owner_date (owner_id, payout_date),
  INDEX idx_owner_payouts_status (status),
  CONSTRAINT fk_owner_payouts_owner
    FOREIGN KEY (owner_id) REFERENCES owners(id) ON DELETE CASCADE,
  CONSTRAINT fk_owner_payouts_statement
    FOREIGN KEY (statement_id) REFERENCES owner_statements(id) ON DELETE SET NULL,
  CONSTRAINT fk_owner_payouts_user
    FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE chart_accounts (
  code VARCHAR(40) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  account_type ENUM('Asset', 'Liability', 'Equity', 'Income', 'Expense') NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO chart_accounts (code, name, account_type)
VALUES
  ('1000', 'Cash', 'Asset'),
  ('1100', 'Bank', 'Asset'),
  ('2000', 'Owner payable', 'Liability'),
  ('4000', 'Rental income', 'Income'),
  ('4100', 'Sales income', 'Income'),
  ('5000', 'Maintenance expense', 'Expense'),
  ('5100', 'Management fees', 'Income')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  account_type = VALUES(account_type),
  is_active = 1;
