# Bringing Your Properties into RazzoProperty

A guide for property owners and managers moving their existing records into RazzoProperty from a spreadsheet, paper records, or another system.

## The basic idea

Each page in RazzoProperty — Owners, Properties, Units, Tenants — has its own **Import from Excel** button, right next to the usual **Add** button. You don't need to go anywhere special: open the page you want to add records to, click Import, and follow the steps there.

You also don't have to do everything in one sitting. Import your owners today, your properties next week, your units after that, and your tenants whenever you're ready. RazzoProperty remembers the short reference codes you use (like `OWN001` or `PROP001`) permanently, so an import you do next month will still correctly recognize an owner or property you imported today — as long as you reuse the same reference code.

**The order that matters**: Owners → Properties → Units → Tenants & Leases. Each one links to records from the step before it, so import them in that order (you can still do each one on a separate day).

## Importing Owners

Open the **Owners** page and click **Import from Excel**.

- **Owner Ref**: a short code you make up, like `OWN001`. Write this down (or just reuse it later) — you'll need it when you import Properties, even if that's weeks from now.
- **Owner Name**: required.
- **Phone**, **Email**: good to include, not required.
- **Management Fee Type** and **Management Fee Value**: if you charge a management fee, enter it here. Leave blank to set it later in the app.

Uploading the same file twice is safe — an owner whose reference you've already used, or whose email already exists, is skipped rather than duplicated.

## Importing Properties

Open the **Properties** page and click **Import from Excel**.

- **Property Ref**: a short code like `PROP001`. You'll need this later for Units.
- **Property Name**: required — e.g. "Greenview Apartments."
- **Owner Ref**: must match an Owner Ref you've already imported (from today, or from a previous import — it doesn't matter when).
- **Property Type**, **County**, **Town/Area**, **Street/Landmark**: describe the property — helpful, not required.

If the Owner Ref doesn't match anything, RazzoProperty will show you a list of your existing owners to pick from by hand, in case you just typed the reference slightly differently than before.

Uploading the same file twice is safe — a property whose reference you've already used is skipped, not duplicated.

## Importing Units

Open the **Units** page and click **Import from Excel**.

Two ways to do this:
- **From inside a specific property** (click into a property, then go to its Units tab): the Property Ref column can be left blank — RazzoProperty already knows which property you're adding units to.
- **From the main Units page**: fill in Property Ref on every row, matching a property you've already imported.

Columns:
- **Unit Ref**: a short code like `UNIT001` — you'll need this for Tenants & Leases.
- **Unit Number/Name**: required — e.g. "A-01."
- **Unit Type**: a description like "Bedsitter" or "Two Bedroom Apartment."
- **Monthly Rent**: required. **Deposit Required**, **Service Charge**: optional.
- **Occupancy**: Vacant, Occupied, Reserved, Under Notice, Under Maintenance, Off Market, or Archived.
- **Furnished**: Yes or No.

Uploading the same file twice is safe — a unit whose reference you've already used is skipped, and so is a unit number that already exists for that property.

## Importing Tenants & Leases

Open the **Tenants** page and click **Import from Excel**. Only add a row for a unit that's actually occupied — leave vacant units out entirely.

- **Tenant Ref**: a short code, not reused anywhere else.
- **Tenant Full Name**, **Phone**, **Email**: the tenant's details.
- **Unit Ref**: must match a Unit Ref you've already imported.
- **Lease Start Date**: required. **Lease End Date**: leave blank to default to one year after the start date.
- **Rent Agreed**: required — what this tenant actually pays. **Deposit Agreed**: optional.
- **Tenancy Status**: Active or Former.

If a tenant's email already exists in your organization, that row is flagged as a problem rather than silently skipped — you'll need to either fix it or add that lease by hand, so nothing gets lost quietly.

## Importing Vendors

Open the **Vendors** page and click **Import from Excel** — one row per service provider: name, service category, phone, email. Uploading the same file twice skips a vendor whose name already exists.

## The preview, every time

No matter which page you're importing from, the Import dialog itself walks you through it: a short introduction, numbered steps, an example table showing exactly what filled-in rows should look like, and an expandable **"What does each column mean?"** section explaining every field in plain language. You don't need this guide open at the same time - everything you need is right there when you click Import.

The steps are the same for every module:

1. **Download the template** — a clean Excel file with just the column headings in row 1. There is no example row inside the file itself (the example lives in the website, in the dialog) and no extra instructional sheet - row 2 is genuinely the first row for your data.
2. **Fill it in**, starting immediately below the headings, and save.
3. **Upload it** — RazzoProperty reads it immediately and shows you a preview, before anything is saved: how many rows will be created, how many already exist and will be skipped, and how many have a problem.
4. **Fix anything listed as an error** — the row number and exactly what's wrong are shown. If the problem is a reference that doesn't match anything, you may see a short list of your existing records to pick from instead, so you can fix it right there without re-typing your file.
5. **Confirm** — only available once there are no errors left. Your records appear immediately, exactly as if you'd entered them by hand.

If you have an Excel template you downloaded before this update, it won't be accepted - you'll see a message asking you to download a fresh one. This is deliberate: the old template had an example row built into the file itself, and we'd rather tell you clearly than risk misreading your data.

## If you'd rather do everything at once

Under **Settings → Data Import**, there's also a combined workbook with all four sheets — Owners, Properties, Units, and Tenants & Leases — in one file, for bringing in an entire portfolio from scratch in a single upload. The per-module pages described above are usually easier once you're adding to a workspace that already has some records in it; the combined workbook is there for the very first import into a brand-new RazzoProperty account.

## What this importer does not do yet

- It doesn't bring in rent payment history, old invoices, or accounting records — those need to be entered through the normal app screens for now, so the numbers stay accurate.
- It doesn't bring in past maintenance requests.
- It doesn't invite staff members in bulk.

If any of these would help you, mention it — they may be added later.
