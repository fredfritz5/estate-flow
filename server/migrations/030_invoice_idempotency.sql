-- Lets recurring invoice generation use INSERT IGNORE to be safely re-run any number of
-- times without ever double-billing the same lease for the same charge type in the same
-- billing period.
ALTER TABLE invoices
  ADD UNIQUE KEY uq_invoices_lease_charge_period (lease_id, charge_type, period_start);
