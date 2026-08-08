# Rename "Business Function" to "Business Department" and surface it everywhere

The field already exists on every employee (selected during employee creation). This work renames it in all user-facing copy and makes it a first-class identity attribute shown next to the hierarchy role, so a person reads as **Department · Role** across the app.

## 1. Rename the label

Change all visible text from "Business function" / "Business vertical" / "Function" to **Business Department** (and "Select a business department", "No business departments configured").

Touched copy:
- Employee create form label and placeholders
- Admin master-data editor section title and description
- Bulk upload template column header, sample rows, and validation messages (keep accepting old header names "business function", "business vertical", "department" on import so existing sheets still work)
- Translation files for English, Hindi and Tamil

The database column stays as-is (no migration, no data change) — this is a labelling and presentation change only.

## 2. Show department on every employee surface

- **Employee profile header**: add a department badge right next to the role badge, so the identity line reads `Name · Code · Department · Role`.
- **Employee profile details**: add a "Business Department" field (editable inline in the same edit mode that already handles designation/manager).
- **Employees list (table view)**: add a Business Department column; keep the existing badge in card view but relabel any tooltip/aria text.
- **Peer profile sheet in Chat**: show department alongside designation.
- **Duty roster / team views, appraisal pickers, referral and payroll exports**: use "Business Department" wherever the current label says function/vertical/department.
- **Analytics header**: the existing distribution grouping keeps working, retitled to "Business Department".

## 3. Treat it as required

- Make Business Department a required field when creating an employee (same validation style as role/location).
- On profiles where it is missing, show a subtle "No department set" hint for MD/HR so gaps are visible and fixable.

## Technical notes

- Column `employees.business_function_id` and table `business_functions` are unchanged; only labels and UI surfaces change.
- Employee list/table rows already receive `business_function_id`; resolve names through the existing `useBusinessFunctions()` hook rather than adding new queries.
- `src/lib/bulkTemplate.ts` header aliases stay backward compatible; only the emitted template header and error strings change.
- Colour styling reuses `departmentBadgeClass` from `src/lib/employeeColors.ts`.
