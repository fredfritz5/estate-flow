ALTER TABLE owners
  MODIFY management_fee_type ENUM('Flat', 'Percentage', 'Tiered') NOT NULL DEFAULT 'Percentage';
