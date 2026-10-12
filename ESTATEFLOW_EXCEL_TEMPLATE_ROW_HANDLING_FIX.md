# Excel Template Row-Handling Fix

## 1. Confirmed root cause

The suspected cause was correct. In `server/src/services/bulkImport.service.js`, the template generator wrote every downloaded workbook with:

- Row 1–2: a decorative title banner.
- Row 3: column headers.
- **Row 4: a pre-filled example row.**
- Row 5 onward: where the parser started reading data.

The parser (`parseSheet`) hard-coded this assumption directly:

```js
const dataStart = headerRowNumber + (headerRowNumber === HEADER_ROW ? 2 : 1) // skip the example row only in our own layout
```

When a user entered their *first real record* on row 4 — the row the template itself labeled "EXAMPLE" and visually styled in grey italics, but which is also the most natural place to start typing — that row was silently never read. The preview then reported success ("1 row(s): 1 will be created...") because the second record on row 5 parsed fine; nothing in the response indicated a row had been skipped. This matches exactly what was reported: two owners entered, one silently dropped, no error shown.

## 2. Files affected

- `server/src/services/bulkImport.service.js` — template generation (`writeSheetContract`, the removed `styleHeaderBanner`/`writeStartHere`/`MODULE_INSTRUCTIONS`), row-parsing (`parseSheet`), and version detection (`detectTemplateVersion`) all rewritten.
- `server/test/api.test.js` — every test that builds a workbook in code had to move its data rows from the old row-5-onward convention to row-2-onward, plus new tests added (see §9).
- `client/src/modules/import/ImportModal.tsx` — rewritten to host instructions/examples/glossary that used to live inside the Excel file.
- `client/src/modules/import/moduleImportInfo.ts` — new, the per-module instruction/example/glossary content.
- `ESTATEFLOW_BULK_IMPORT_USER_GUIDE.md` — updated (see separate diff).

## 3. Why the first record was skipped — in one sentence

The template's own "fill rows 5 onward, row 4 is an example" instruction was real, but only existed as a text note inside the spreadsheet (easy to miss or ignore) — the one thing a user was actually likely to do (type their first record right below the headers) was the one thing the parser treated as not-data.

## 4. Corrected template structure

Every module's downloaded workbook is now exactly:

- **Row 1**: column headers (required columns marked with `*`), bold, with a light background tint on required columns.
- **Row 2 onward**: empty, ready for real data. No example row, no title banner, no instruction text, no second worksheet.
- Dropdown (data-validation) lists are still applied to every enum column, from row 2 through row 501.
- A template-version marker is still embedded, but as a hidden, white-text cell far to the right of the real columns (column `N+3`, where `N` is the real column count) rather than on a now-removed "START HERE" sheet — see §6.

This is a straight, literal implementation of the row-numbering the task specified: row 1 headers, row 2 the first real record, row 3 the second, and so on.

## 5. New parser behavior

- `HEADER_ROW = 1`, `FIRST_DATA_ROW = 2` (previously 3 and 5).
- Header detection scans rows 1–3 (previously 1–6) looking for a row matching at least 60% of the contract's known column names — row 1 for a normal current-format file, with a little tolerance for someone who added a stray blank row above the headers by hand.
- Once the header row is found, **every subsequent populated row is data**, with no special-cased "skip one more row" logic of any kind. There is no longer a concept of a reserved or assumed-example row anywhere in the parser.
- Every populated row is counted, validated, and reported individually — a file with 2 valid rows now reports 2, a file with 10 reports 10 (verified directly, see §9).

## 6. Handling of older templates

A workbook carrying the *previous* layout is recognized unambiguously by the presence of its `START HERE` worksheet (`LEGACY_SHEET_NAME = 'START HERE'`) — that sheet only ever existed in the old format, so its presence is a reliable, explicit signal, not a guess based on row styling. `detectTemplateVersion` now returns one of three states:

- `'old'` — a `START HERE` sheet is present. The import is rejected immediately, before any row is even parsed, with `oldTemplateDetected: true` and a clear message: *"This file was made with an older RazzoProperty template. Please download a fresh template and copy your data into it."* No attempt is made to reinterpret its row-4 example or shift its row-5 data — exactly what the task asked for ("never silently skip a genuine record just because it occupies a row previously designated as an example").
- `'current'` — the hidden version-marker cell matches today's version string (`RAZZOPROPERTY_IMPORT_V2`).
- `'unknown'` — no marker at all (a hand-built spreadsheet, or a file from another tool). Still given a best-effort header-name match rather than being hard-rejected, since the importer is meant to be usable without requiring our exact file — this is unchanged behavior from before this fix, just no longer conflated with "old RazzoProperty template."

Verified live: a reconstructed old-format workbook (`START HERE` sheet + headers on row 3 + example on row 4 + real data on row 5) is rejected cleanly, with the row-5 record never silently processed or dropped — it simply isn't read at all, and the user is told why.

## 7. Changes across all five modules

The fix is in the shared parsing/generation engine (`writeSheetContract`, `parseSheet`, `detectTemplateVersion`), used identically by Owners, Properties, Units, Tenants & Leases, and Vendors — there was never a second, disconnected implementation to separately patch. A dedicated test (§9) downloads all five live templates and asserts every one has headers on row 1, no `START HERE` sheet, and an empty row 2.

## 8. Preview-count accuracy

Confirmed directly: a workbook with 2 valid new owners (entered on rows 2 and 3, reproducing the exact scenario reported) now previews as `"2 row(s) found: 2 will be created, 0 already exist and will be skipped, 0 have errors"`, and confirming it creates exactly 2 owners in the database — not 1. Every row result still carries its real Excel row number, so an error on, say, row 7 is reported as row 7, not silently renumbered.

## 9. Automated tests added

Five new tests in `server/test/api.test.js`:

1. **The exact reported bug, reproduced and proven fixed**: two owners entered on rows 2 and 3 of a freshly generated template → preview reports 2/2, confirm creates exactly 2 real database rows, both verified to exist afterward by email.
2. **Old-template rejection**: a hand-reconstructed old-format workbook (`START HERE` sheet, row-3 headers, row-4 example, row-5 real data) → confirmed rejected with `oldTemplateDetected: true`, `ok: false`, never silently reinterpreted.
3. **Every template is clean**: all five modules' live-downloaded templates checked for row-1 headers, no `START HERE` sheet, and an empty row 2.
4. Existing header-mismatch test updated for the new row-1 header position.
5. Existing "non-Excel-authored workbook" (prefixed XML namespace) regression test updated for the new row positions, still passing.

Every other existing bulk-import test (duplicate detection, cross-org isolation, context-aware units, manual reference mapping, sequential separate-upload imports) was updated to build its test workbooks starting at row 2 instead of row 5, and all still pass.

## 10. Actual test results

Full suite: **54 of 55 passing.** The one failure (`records invoice payments and recalculates invoice status`) is the same pre-existing, unrelated date-drift issue documented in two earlier reports from this session (hardcoded 2026-08 dates that have since fallen into the past relative to the system clock) — nothing to do with imports.

Also verified directly against the running local dev server, not just the test suite: downloaded the real live Owners template via the actual HTTP endpoint, filled rows 2 and 3 exactly as a user would, uploaded it, and confirmed the preview correctly reports both records.

## 11. Files modified

- `server/src/services/bulkImport.service.js`
- `server/test/api.test.js`
- `client/src/modules/import/ImportModal.tsx`
- `client/src/modules/import/moduleImportInfo.ts` (new)
- `ESTATEFLOW_BULK_IMPORT_USER_GUIDE.md`

No new database migration — this is entirely a template-generation and parsing-logic change, nothing schema-related.

## 12. Remaining limitations

- `moduleImportInfo.ts` (frontend instructions/examples/glossary) is hand-maintained in parallel with the backend's `SHEETS` contract in `bulkImport.service.js`, since the two codebases don't share types. If a column is added, renamed, or reordered on the backend, the frontend glossary needs a matching manual update or it will describe a column that no longer exists exactly that way. This is documented here deliberately rather than silently left as a trap.
- The `'unknown'` tolerance path (best-effort header matching for a file with no version marker at all) still exists for files from other tools or hand-built spreadsheets - this is intentional, not a gap, but it does mean a very unusually-formatted third-party file could still fail to match well enough to parse. That file would get the existing, already-tested `headerMismatch: true` clear error rather than being silently misread.
- Pre-existing combined "onboarding" workbook (the all-four-sheets-in-one path for first-time setup) was updated to the same row-1/row-2 layout and the same old-template rejection, consistent with the per-module imports - not a second, forgotten system.

## 13. Deployment readiness assessment

The specific bug reported - a genuine customer record silently dropped with no indication anything was wrong - is fixed at its root, verified with a test that reproduces the exact reported scenario, and verified again live against the running application rather than only the test suite. Every one of the five modules shares the same fix, not just Owners. No production data was touched, nothing was deployed or pushed, and the fix required no destructive or irreversible change - it only affects how newly-downloaded templates are generated and how uploaded files are parsed going forward.
