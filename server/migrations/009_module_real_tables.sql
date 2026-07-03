ALTER TABLE sales_leads
  MODIFY stage ENUM('New', 'Contacted', 'Qualified', 'Viewing', 'Negotiating', 'Negotiation', 'Reserved', 'Lost', 'Won') NOT NULL DEFAULT 'New';

CREATE TABLE report_presets (
  id INT AUTO_INCREMENT PRIMARY KEY,
  report_type VARCHAR(120) NOT NULL,
  property_id VARCHAR(80) NULL,
  owner_id INT NULL,
  status VARCHAR(80) NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  export_format ENUM('On screen', 'PDF', 'Excel') NOT NULL DEFAULT 'On screen',
  created_by_user_id VARCHAR(40) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_report_presets_type (report_type),
  CONSTRAINT fk_report_presets_property
    FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE SET NULL,
  CONSTRAINT fk_report_presets_owner
    FOREIGN KEY (owner_id) REFERENCES owners(id) ON DELETE SET NULL,
  CONSTRAINT fk_report_presets_user
    FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
