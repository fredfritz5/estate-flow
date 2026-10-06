# RazzoProperty – User Guide (Version 1.0)

This guide explains how to use RazzoProperty day to day, from logging in for the first time through to running your monthly rent collection. It is written for property owners, property managers, and their staff – no technical background required. If you manage the technical setup of the system instead, see the separate [Development Documentation](Razzo_RealEstate_Development_Documentation_v1.md).

## 1. Getting Started

RazzoProperty is a shared platform: your organization has its own private workspace, identified by a workspace slug (a short name, e.g. "razzo-africa"), so your data is never visible to any other organization on the platform.

### Signing in

1. Open the RazzoProperty login page.
2. Enter your organization's workspace slug and continue.
3. Choose your role/account, then enter your email and password.
4. You will land on your Dashboard once signed in.

*Forgot your workspace slug? Ask whoever set up your organization's account – it is set once and rarely changes.*

### If you are a brand-new organization

Use "Sign up" on the login page to create your organization's workspace and its first administrator account. From there, that administrator can invite other staff under Settings.

## 2. The Dashboard

The Dashboard is your daily starting point – a snapshot of occupancy, collections, and anything that needs attention right now.

- Unit statistics: how many units are vacant, occupied, or under maintenance, across all your active (non-decommissioned) properties
- Collections summary: what has been billed versus collected for the current period
- Quick links into the pages you use most: Properties, Tenants, Payments

## 3. Managing Properties

A Property is a physical building or estate; each Property contains one or more Units.

- Add a property with its title, category, location, and owner – shared attributes like amenities, internet readiness, and sewer type are set once at the property level, not repeated per unit
- Use "View units" on a property to jump straight to that property's own unit list
- Decommissioning a property removes it and all its units from the dashboard and from vacancy search, without deleting any history – use "Reactivate" to bring it back at any time

*Decommission a property when it is sold, demolished, or otherwise permanently out of service – not simply "empty for now."*

## 4. Managing Units

### Adding units one at a time

Open a property's unit list and use "Add unit." Fill in the unit number, type, bedrooms/bathrooms, and pricing. Electricity and water meter numbers are recorded per unit – everything else shared across a property (amenities, internet, sewer type) is already set at the property level.

### Adding many units at once

Use "Bulk create units" from the Units page. Fill in the shared details once (property, category, pricing, etc.), then add one row per unit with just its number and subtype. All rows are created together – if any single unit number is a duplicate, none of the batch is created, so you can fix the mistake and try again without any partial mess to clean up.

### Finding units

- On the main Units page, filter by property first, then by Active/Archived
- Use the Occupied/Vacant status shown on each row to see what is available to lease right now

### Editing a unit

Open the unit's Edit action to update any field, including its water and electricity meter numbers, at any time – even after the unit already has a tenant.

## 5. Tenants & Leases

A tenant is always attached to a unit and a lease from the moment they are created – there is no such thing as a "tenant with no home" in RazzoProperty, which keeps your records honest.

### Adding a tenant

1. From the Tenants page, choose "Add tenant."
2. Fill in their contact details, then choose the vacant unit they are moving into.
3. Rent, deposit, and billing frequency prefill automatically from that unit's own recorded pricing – review and adjust if this tenant's terms differ, then set the lease start and end dates.
4. Submitting creates the tenant and the lease together, and the unit immediately shows as Occupied.

### Current vs. History

The Tenants page groups everyone into two tabs: Current (holds an active lease today) and History (their lease has ended). This is calculated live from lease records, so it is always accurate – you never need to manually mark someone as a "past tenant."

### Ending a lease

Open the tenant or unit's lease and choose "End lease." The unit becomes Vacant again immediately, and the tenant moves to the History tab automatically.

## 6. Payments & Collections

### Recording a single payment

From the Payments page, record a payment against a specific invoice – amount, channel (cash, bank transfer, mobile money, or online), and an optional reference number.

### Recording one payment against several charges at once

If a tenant hands over one lump sum that should cover more than one outstanding charge (for example, rent and a water bill together), use "Record payment" from the Collections status panel instead of paying each invoice separately. Enter the total amount received; RazzoProperty automatically applies it oldest-charge-first across everything that tenant owes, and tells you exactly which charges it covered.

### Collections status

This panel groups every tenant with an outstanding balance, shows each unpaid charge (rent, water, garbage, security, or other fees), its due date, and whether a reminder has already been sent for it.

### Billing ledger

A month-by-month view, per unit, of every invoice ever issued – not only the outstanding ones – so you can see the full payment history for any unit at a glance.

## 7. Rent Collection Automation

This is where you control how and when tenants are billed and reminded to pay, all from one page under Settings.

### Billing rules

- Billing frequency (Monthly, Quarterly, or Annual)
- How many days before the due date an invoice should be generated in advance
- A grace period before a late charge counts as "overdue"
- An optional late fee, as a flat amount or a percentage of rent
- Accepted payment methods, plus your paybill/bank details – these can be inserted automatically into reminder messages

*Rent due dates are not set to one fixed day for everyone – each tenant is billed on the same day of the month they originally moved in, so the due date always matches their actual lease terms.*

### The reminder timeline

A visual list of every reminder point – for example, 7 days before due, on the due date, 3 days overdue – that fires automatically. Add, remove, reorder, or turn any point on or off. Click any reminder card to edit its message right there, for SMS and/or Email, using placeholders like `{{tenant_name}}`, `{{amount}}`, and `{{due_date}}` that RazzoProperty fills in automatically for each tenant.

### Recipient rules

A master switch to turn the whole automation on or off, plus separate switches for which channels (SMS, Email) are allowed to send at all – turning a channel off here overrides every individual reminder's own setting.

### Automation preview

A live preview showing exactly when a sample tenant would be reminded, updating instantly as you change the timeline – no need to save first to see the effect of a change.

## 8. Maintenance & Vendors

- Log a maintenance request against a property and unit, and assign it to a vendor
- Track a request's status from raised through resolved
- The Vendors page keeps each vendor's contact details and job history in one place, independent of any single request

## 9. Accounting & Reports

- Trial balance and owner statements, generated from the same invoice and payment records you already see elsewhere – there is no separate figure to reconcile
- Collection summaries broken out per charge type, so you can see if, for example, water collection is lagging behind rent
- Exportable reports for a chosen period

## 10. Owners

A staff-facing directory of property owners, their statements, and payout snapshots – separate from the day-to-day tenant-facing operations.

## 11. Settings

- Organization profile: company name, region, and default currency
- Access control: roles and permissions for your staff
- Rent Collection Automation: see section 7 above
- Integrations: connect SMS (AdvantaSMS) and Email so reminders can actually be delivered – use "Send test SMS" to confirm a connection works before relying on it
- Document storage settings

## 12. Notifications

The bell icon in the top bar surfaces things that need your attention – click any item to jump straight to the relevant page.

## 13. Troubleshooting & FAQ

**I can't edit or see something I expect to.**
Most pages are permission-gated by role. If a page or action seems to be missing, ask your organization's administrator to confirm your role has the right permission.

**Why can't I create a tenant without a unit?**
By design – every tenant is created together with the lease that places them somewhere, so there is never an orphaned tenant record floating with no home.

**A reminder didn't send.**
Check Settings → Rent Collection Automation → Recipient rules: confirm the automation is switched on, the right channel is enabled, and that channel shows as "Connected." A reminder also only ever sends once per invoice per stage – it will not resend if it already fired.

**What does Active vs. Archived mean for a unit?**
Active units are part of your normal, currently-managed inventory. Archived units are kept for record-keeping but excluded from vacancy search and day-to-day lists – use the toggle on the Units page to see both.

**Getting further help.**
Contact your system administrator or the RazzoProperty support contact provided by your organization for issues this guide does not cover.
