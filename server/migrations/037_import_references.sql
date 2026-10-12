-- Durable, organization-scoped mapping from a user-facing Excel reference code (e.g. "OWN001")
-- to the real record it resolves to, so separate module-by-module imports (owners today,
-- properties next week, units after that) can recognize records created in an earlier,
-- completely separate upload - not just references within one workbook. Fully additive:
-- no existing table gains or loses a column.
CREATE TABLE IF NOT EXISTS import_references (
  id INT AUTO_INCREMENT PRIMARY KEY,
  organization_id INT NOT NULL,
  entity_type ENUM('owner', 'property', 'unit') NOT NULL,
  ref_code VARCHAR(40) NOT NULL,
  entity_id VARCHAR(80) NOT NULL,
  created_by_user_id VARCHAR(40) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_import_references_ref (organization_id, entity_type, ref_code),
  KEY idx_import_references_entity (organization_id, entity_type, entity_id),
  CONSTRAINT fk_import_references_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);
