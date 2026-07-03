I’d start with Property Management, then Unit Management.
Reason: almost every other module depends on clean property/unit records. Tenants, leases, sales, rent, maintenance, documents, owner statements, and reports all reference properties or units, so this gives the system its backbone first.
A good build order would be:
Auth + RBAC foundation
Needed before modules so roles/permissions work correctly.

Property Management
Properties, categories, status, location, owner assignment, images/documents.

Unit Management
Units under properties, availability, rent/sale price, bedrooms/bathrooms/amenities.

Tenant + Owner Management
People/entities linked to the inventory.

Lease Management
Links tenant + unit + rent terms.

Rent Collection / Payments
Invoices, receipts, outstanding balances.

For the next actual coding step, I recommend we begin with Property Management UI: property list, add/edit property form, property details page, and sample data structure. Then we can connect it to the backend after the screens and data model settle.