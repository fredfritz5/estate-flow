CREATE TABLE work_order_quotes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  maintenance_request_id INT NOT NULL,
  vendor_id INT NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  submitted_at DATE NOT NULL,
  valid_until DATE NULL,
  status ENUM('Submitted', 'Approved', 'Rejected', 'Expired') NOT NULL DEFAULT 'Submitted',
  notes TEXT NULL,
  approved_by_user_id VARCHAR(40) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_quotes_request_status (maintenance_request_id, status),
  CONSTRAINT fk_quotes_request FOREIGN KEY (maintenance_request_id) REFERENCES maintenance_requests(id) ON DELETE CASCADE,
  CONSTRAINT fk_quotes_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT,
  CONSTRAINT fk_quotes_approver FOREIGN KEY (approved_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE work_orders
  ADD COLUMN quote_id INT NULL AFTER maintenance_request_id,
  ADD COLUMN approved_cost DECIMAL(12,2) NULL AFTER cost_amount,
  ADD COLUMN completed_by_user_id VARCHAR(40) NULL AFTER assigned_user_id,
  ADD COLUMN inspected_by_user_id VARCHAR(40) NULL AFTER completed_by_user_id,
  ADD INDEX idx_work_orders_quote (quote_id),
  ADD CONSTRAINT fk_work_orders_quote FOREIGN KEY (quote_id) REFERENCES work_order_quotes(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_work_orders_completed_by FOREIGN KEY (completed_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_work_orders_inspected_by FOREIGN KEY (inspected_by_user_id) REFERENCES users(id) ON DELETE SET NULL;

CREATE TABLE vendor_bills (
  id INT AUTO_INCREMENT PRIMARY KEY,
  work_order_id INT NOT NULL,
  vendor_id INT NOT NULL,
  property_id VARCHAR(80) NOT NULL,
  invoice_number VARCHAR(120) NOT NULL,
  invoice_date DATE NOT NULL,
  due_date DATE NULL,
  amount DECIMAL(14,2) NOT NULL,
  paid_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  status ENUM('Draft', 'Approved', 'PartiallyPaid', 'Paid', 'Cancelled') NOT NULL DEFAULT 'Draft',
  approved_by_user_id VARCHAR(40) NULL,
  notes TEXT NULL,
  created_by_user_id VARCHAR(40) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_vendor_bills_work_order (work_order_id),
  UNIQUE KEY uq_vendor_bills_vendor_invoice (vendor_id, invoice_number),
  INDEX idx_vendor_bills_status_due (status, due_date),
  CONSTRAINT fk_vendor_bills_work_order FOREIGN KEY (work_order_id) REFERENCES work_orders(id) ON DELETE RESTRICT,
  CONSTRAINT fk_vendor_bills_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE RESTRICT,
  CONSTRAINT fk_vendor_bills_property FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE RESTRICT,
  CONSTRAINT fk_vendor_bills_approver FOREIGN KEY (approved_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_vendor_bills_creator FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vendor_payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  vendor_bill_id INT NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  channel ENUM('Cash', 'BankTransfer', 'MobileMoney', 'Cheque', 'Online') NOT NULL,
  reference_number VARCHAR(120) NULL,
  status ENUM('Pending', 'Completed', 'Reversed') NOT NULL DEFAULT 'Completed',
  paid_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  recorded_by_user_id VARCHAR(40) NULL,
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_vendor_payments_bill_status (vendor_bill_id, status),
  CONSTRAINT fk_vendor_payments_bill FOREIGN KEY (vendor_bill_id) REFERENCES vendor_bills(id) ON DELETE RESTRICT,
  CONSTRAINT fk_vendor_payments_user FOREIGN KEY (recorded_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE expenses
  ADD COLUMN work_order_id INT NULL AFTER vendor_id,
  ADD COLUMN vendor_bill_id INT NULL AFTER work_order_id,
  ADD COLUMN approved_by_user_id VARCHAR(40) NULL AFTER description,
  ADD UNIQUE KEY uq_expenses_vendor_bill (vendor_bill_id),
  ADD CONSTRAINT fk_expenses_work_order FOREIGN KEY (work_order_id) REFERENCES work_orders(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_expenses_vendor_bill FOREIGN KEY (vendor_bill_id) REFERENCES vendor_bills(id) ON DELETE CASCADE,
  ADD CONSTRAINT fk_expenses_approver FOREIGN KEY (approved_by_user_id) REFERENCES users(id) ON DELETE SET NULL;

INSERT INTO chart_accounts (code, name, account_type)
VALUES ('2100', 'Vendor payable', 'Liability')
ON DUPLICATE KEY UPDATE name = VALUES(name), account_type = VALUES(account_type), is_active = 1;

ALTER TABLE documents
  MODIFY entity_type ENUM(
    'Lease', 'Property', 'Tenant', 'Owner', 'Unit', 'Sale', 'Invoice', 'Payment',
    'Maintenance', 'MaintenanceRequest', 'WorkOrder', 'Vendor', 'Expense',
    'Quote', 'VendorBill', 'VendorPayment'
  ) NOT NULL;
