ALTER TABLE leases
  MODIFY status ENUM('Draft', 'Active', 'Renewed', 'Terminated', 'Expired') NOT NULL DEFAULT 'Active';
