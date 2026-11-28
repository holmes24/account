# FieldLedger business rules and source audit

**Rule handling:** `Confirmed` means explicit in the provided SOP or an accepted user instruction. `Needs setup` means the app can capture it but has no active policy/provider. `Gap` means the data model or workflow must be added. `Conflict` means the references disagree; preserve the source and ask Accounts to choose the applicable dated policy instead of hard-coding a guess.

## Wages and Scanify reconciliation

| Rule | Source | Required behavior | Current state |
|---|---|---|---|
| Compare the supervisor/field sheet against the ULB-specific Scanify/Accounts workbook. | Work SOP, “Details of Regular Wages Process”; user-approved examples | Keep both source links, source row/page and comparison result. | Implemented for workbook sources; photo/handwriting requires manual entry. |
| Confirm aliases where the download name differs from the person actually working. | SOP identity note; field sheet sample | Store actual worker, downloaded Scanify identity and who confirmed the mapping. Stop approval while identity is unresolved. | Partially implemented; confirmation is captured in the comparison flow. |
| Confirm one ULB and work period before comparing. | SOP and final account-sheet example | Reject cross-ULB/cross-period comparisons; preserve source dates and normalized match. | Implemented for wage-approval sheets. |
| Compare House, Scanning, Liquid, Dump and M separately; use the lower available count in each category. | User instruction; sample comparison | Display field, Scanify/Accounts, approved-lower and variance per category. Do not merely lower the grand total. | Implemented and regression-tested. |
| M defaults to Street + Slum + CT/PT/U. | User request and Accounts sample workbook columns | Label the mapping in the preview and exported workbook; do not silently omit mapped categories. | Implemented; preserve selected mapping with the approval. |
| Use Accounts rate, not the field sheet’s implied wage rate. | SOP; final account example | Show rate and source row; require a valid, positive rate before an approval workbook can be saved. | Implemented for the comparison tool. |
| Shared work must show one payable per person and the agreed allocation. | SOP; Panvel example | Keep total group plate count distinct from person count. Never pay the group total to every member. | Implemented in the approval export; group split still needs human confirmation. |
| Round each payee’s amount half-up to the nearest rupee. | Accepted final sample: 797×₹7.50→₹5,978 for each of two; 789×₹8→₹6,312 for each of two | Round per worker first; group total is the sum of those rounded amounts. | Implemented and regression-tested. |
| Separate regular, FE and scanning wage rules. | Expense SOP | Regular and FE can be weekly; FE may also be monthly. Scanning may be daily, weekly or monthly. Preserve the line type/frequency. | Claim types exist; keep separate in IA. |
| Weekly regular wages are processed Wednesday; monthly FE after month close. | Expense SOP | Show due timing as workflow guidance, not an automated transfer. | Not currently scheduled. |
| The supplied Panvel sheet is one illustrative ULB/period, distinct from TEST-NAGAR and July Scanify examples. | User clarification | Never join sample records by name alone; keep demo sources isolated and label them as examples. | Regression test asserts Panvel is fixture-only. |
| Saving/approving a comparison does not create a claim or execute a payment. | User clarification and current workflow | Make the artifact and its next step explicit: save/download/approve, then create or reconcile a claim only if policy calls for it; record actual payment separately. | Approval-sheet screen now names each step and repeats that approval does not submit a claim or payment. |

## Expense rules

| Rule | Source | Required behavior | Current state |
|---|---|---|---|
| Petrol entitlement is ₹2.12 × verified Tracko-field km; passing is the lower of valid bill amount and entitlement. | Work SOP; handwritten note on Auto/Petrol chart | Keep bill, kilometre source, calculation, lower amount and deduction reason visible. | Dated rate cards can represent rules; no Tracko integration or preloaded policy. |
| Local car travel is ₹6/km subject to special authority confirmation. | Work SOP | Capture authority, reference and confirmation date before passing. | Gap in dedicated control. |
| Auto uses the approved distance chart effective 1 Jan 2026, not a linear rate. | “List Of Auto Charges & Petrol Rate.jpg.jpeg” | Bands: 0.00–1.50 km ₹30, then one-km bands starting 1.51–2.50 ₹40 and increasing by ₹10 per band through 22.51–23.50 ₹250. Applicable/passing chart amount and claimed amount: use lower. QR preferred; separate auto requires senior-authority permission. Distance above 23.50 km is unspecified. | Gap unless an effective dated rate card is entered; chart is not encoded. |
| Travel evidence is category-specific: tickets, lodge/hotel tariff and cross-call, cab trip details, platform tickets, parking, toll, etc. | Work SOP and Expenses Format | Keep trip/bill evidence and verification note per line. | Generic evidence and line-detail fields exist; actual checklist is incomplete. |
| Room accessories use approved maximum price and unit caps. | “List of Room Accessories.xlsx”; work SOP | Use a dated chart, cap permitted units and retain receipt. Chart items include bucket, mug, tube light, bulb, broom, supali, water heater, fan, mop, footrest, bathroom brush and Harpic. SOP also mentions mattress, lock and cooler, not all present in chart. | Rate card can represent caps; no seeded chart. Confirm missing items before policy publication. |
| Water bottle: ₹20/day, generally one a day, no native-place eligibility; water-cane users cannot also claim bottles. | Work SOP | Check place/eligibility, days and exclusivity; special 2–3 bottle instructions need an authority reference. | Gap in explicit validation. |
| Water cane: ₹30–₹50 per 15–20 litre cane every 2–3 days, coordinator approval. | Work SOP | Record quantity, size, interval and coordinator approval. | Gap in explicit validation. |
| Fooding within regular expense claims is a separate benefit from weekly fooding; no bill in the specified case; exclude native-place workers and do not also allow bottle claim. | Work SOP | Keep an expense-meal claim distinct from weekly roster; apply the effective approved rate. | Generic Fooding claim exists; policy checks need work. |
| Stationery, room, training, parcel/courier, medical, repair/hardware, promotional, penalties, etc. require category-specific evidence or coordinator/final-authority confirmation as noted in SOP. | Work SOP; Expenses Format.xlsx | Support configurable category policy, evidence checklist, amount basis and authority exception per line. | Generic flexible category input and evidence exist; policy checklist/permissions are incomplete. |
| Expense form columns contain daily amounts and per-line totals; the bottom summary is manually annotated with total, deductions, advances, QR payments, holds and net payable. | Expenses Format.xlsx; SOP | Recompute from lines; show advance/QR/deduction/hold as distinct ledger components. | Claim settlement has these components; original workbook print area is only B1:AQ5 despite 72 rows and needs correction in the source template. |

## Fooding rules

| Rule | Source | Required behavior | Current state |
|---|---|---|---|
| Weekly fooding is Monday–Sunday, reviewed by coordinator and final authority. | Work SOP | Separate recurring roster; approval/hold per person/week, preserve changes and sign-off. | First-class roster table and submit → assigned PCS confirmation → Signatory approval flow are implemented. |
| Record eligibility by day and meal; support additions, leave, exit, hold, rate change, and meal-specific exclusion. | Work SOP; Fooding Format 4.11.26.xlsx | Calculate breakfast, lunch and dinner independently by eligible days × approved rate. | App calculates each included meal per day and retains day notes for leave, additions and exclusions; rates remain selected from an approved source or Accounts note. |
| Next Monday attendance/issues may adjust the next week’s advance only after coordinator confirmation. | Work SOP | Record prior period, confirmed issue, reviewer and following-week adjustment; no automatic salary deduction. | Adjustment requires previous-week reference and reason, then separate coordinator confirmation; coordinator and Signatory notes remain separately recorded. |
| Fooding claim inside Expenses is separate; SOP lists ₹210, ₹310 or ₹350 as approved rates. | Work SOP | Apply approved effective rate per worker/location and prevent bottle double claim. | **Conflict:** workbook examples also show other daily totals/rates. Do not hard-code a global rate; use dated authorized rate and show its source. |
| The workbook has inconsistent formulas. Rows 6 onward calculate lunch/dinner with `G` rather than each meal’s own day column `J`/`M`; the payable formula in rows 6 onward subtracts lunch rather than adding it, unlike row 5. | Fooding Format 4.11.26.xlsx | Recalculate from the input day/rate cells, flag formula/cached-value differences, and do not treat template formulas as policy. | Import must warn for differences; confirm/replace workbook formulas after Accounts validates the intended treatment. |

## Advances, approval and payment

| Rule | Source | Required behavior | Current state |
|---|---|---|---|
| Check last advance, whether expenses were submitted, prior period and amount before a new request. | SOP; New-Bank Adv.format.pdf | Show previous advances and pending/late expense submissions beside request. | New requests require Accounts to record previous-advance status/date/amount and previous expense status/date/amount. This is a documented human check, not a provider lookup. |
| Bank advance form captures dates, employee/department, location, requested period, previous advance/submission, approved amount, items/services, purpose, quantity and approximate value. | New-Bank Adv.format.pdf | Preserve these as structured fields, checker and approver. | Dedicated Advances form retains department, assigned ULB, requested period, prior-history check, purpose and one or more item/quantity/amount lines. |
| Expense report due within 7 days. | New-Bank Adv.format.pdf | Show due date and overdue exception for Accounts review. The form says eventual salary deduction, but SOP does not authorize automatic deduction. | Due date possible in payment record; automatic deduction forbidden. |
| Verify worker-to-beneficiary before bank-sheet export. | App schema and user screenshots | Require verified mapping and bank details; mask account values except where Signatory export is explicitly authorized. | Implemented in backend, visible approval flow. |
| Approval is separate from payment execution. | SOP and accepted user clarification | Require approved balance before payment allocation; payment reference must be unique. | Implemented and tested. |
| Employee/field QR payment is evidence, not a company payment. | Financial workflow tests | Never settle a claim based on the worker-paid QR field alone. | Implemented and tested. |
| No over-allocation. Excess requires explicit, evidenced Signatory review as recovery due. | App approval rules | Do not initiate collection or money movement. | Implemented and regression-tested. |

## Reference data defects and ambiguities

- `Expenses Format.xlsx` has a print area through row 5 while its visible/used form extends to row 72. Repair only a generated/copy template after review; preserve the original.
- `Fooding Format 4.11.26.xlsx` has formula inconsistencies described above and examples whose rates do not match the SOP’s named rate set. Preserve raw workbook evidence; calculate from confirmed policy.
- Auto chart provides no rule above 23.50 km; do not extrapolate.
- SOP mentions accessories absent from the maximum-rate chart and does not state their prices.
- Expense exception paths (car ₹6/km, bottled-water exceptions, undocumented late fees) require named authority/coordinator confirmation, not automatic pass-through.
