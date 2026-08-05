-- Which charge types actually apply to a property (a JSON array of the invoices.charge_type
-- values: 'Water','Garbage','Security','Other' - 'Rent' is implicit and always applies).
-- Not every property has garbage collection or security billing; this is what lets the
-- billing flow stop assuming every property bills every utility, and drives which charge
-- types get offered when generating invoices for units/tenants in that property.
ALTER TABLE properties
  ADD COLUMN utility_charge_types JSON NULL;

-- Reasonable default for existing properties: assume all four applied, since that's
-- what the app already billed for before this config existed. An admin can narrow it
-- down per property afterward.
UPDATE properties
SET utility_charge_types = JSON_ARRAY('Water', 'Garbage', 'Security', 'Other')
WHERE utility_charge_types IS NULL;
