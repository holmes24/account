# FieldLedger user guide (Accounts workbench)

Navigation is grouped as **Overview**, **Operations**, **Finance**, **Reports** and **Administration**. Dates show as DD/MM/YYYY and amounts in ₹.

## 1. Set up Scanify (Signatory)

1. **Administration → Integrations.** Paste the bearer token and select **Save token** (or have IT set `SCANIFY_TOKEN`).
2. Check the endpoints. Leave **house url** empty until the provider confirms it.
3. Select **Test connection**. The status becomes *Connected* only if the test succeeds.
4. Select **Synchronize ULB list**. In the ULB master, tick the ULBs you work with and enter your local ULB name.
5. Select **Synchronize employees (relevant ULBs)**.

## 2. Map categories and identities

- **Scanify plate totals.** H combines house and house master plates, S combines street and street master plates, L combines liquid and liquid master plates, and D uses dump plates. The separate payable M count is zero because the master plates are included in H/S/L. Raw counts remain available in the Excel export.
- **Scanify Data → Employees & identities.** Link each Scanify ID to the FieldLedger person who actually did the work (Self, Works under this ID, or Shared team). Duplicate names are flagged; check the ID, not the name. Confirming a new mapping closes the previous one from the effective date.

## 3. Fetch counts

**Scanify Data → Fetch.** Choose the ULB, period and employee (or all), then **Fetch**. The job runs in the background; you can leave the page. If the API is unavailable, use **Excel import** with the Scanify export instead. Each result is a snapshot under **Snapshots**. Use **Use selected snapshot for wage comparison** to start a comparison from it.

## 4. Wage comparison

1. **Operations → Wage comparison → New comparison.** Pick the ULB, exact period, wage type and the Scanify snapshot (or Accounts workbook).
2. Enter each worker or shared team, the supervisor counts per category, the Accounts rate and payees. For a shared team, every payee is shown separately; each is rounded half-up to the rupee.
3. The table shows Field, Accounts and Accepted (lower) counts per category, differences highlighted, and unique plates counted once.
4. Clear all **blocking issues**, then **Submit for approval**. The snapshot is locked.
5. The assigned coordinator selects **Confirm**; the Signatory then **Approves**. Return, Reject and Revise need a note.
6. Download **Excel** or **PDF**. Optionally **Create wage claims** for linked payees. Approval is not payment: record the transfer under **Finance → Payments**.

## 5. Expenses

- **Administration → Rate master.** Select **Load reference policies** to load the SOP rates as *Pending*. A Signatory confirms each with an effective date. Only confirmed policies are used.
- On an expense claim, **Verify against expense policies** shows eligible amounts per line, manual-review flags (car without authorization, auto over 23.50 km, native-place water/fooding) and duplicate bills. **Propose deductions** creates *Proposed* deductions only; a Signatory decides them.
- **Document inbox → open a document.** Correct extracted fields, then **Verify**. Every correction is kept with its before and after values. Verified records are locked unless reopened.

## 6. Fooding

Create a Monday–Sunday roster, or open last week's and select **Prepare next week**. Review the changed days and the rate (from a confirmed weekly meal-rate policy, where one exists), tick *eligibility reviewed*, add a note, then submit. The coordinator confirms, then the Signatory approves.

## 7. Advances

**Operations → Advances → Advance register.** Expenses are due 7 days after the actual issue date. Overdue advances are listed for follow-up. Salary is never deducted automatically.

## 8. Payments and reconciliation

**Finance → Payments** records actual transfers. **Finance → Reconciliation** shows unallocated, partially and fully allocated payments and outstanding payables. A payment cannot be allocated beyond its amount or the claim balance. Employee-paid QR evidence never counts as a company payment.

## 9. Reports and audit

**Reports → Report centre** has 15 reports with ULB, employee, coordinator, date and status filters, exported as Excel or PDF. **Administration → Audit log** lists every important action. The **Auditor** role can read registers, reports and the audit log and can record allocations, attach evidence and review individual expense lines under **Expenses → Expense audit**. The Signatory decides proposed deductions.

## 10. Field supervisor expenses: cash, paying early and late bills

**Expenses → Supervisor expenses**, open a sheet.

* **How paid.** Under *Approval and payment → Record a payment*, choose **Bank transfer**, **Cash** or **UPI / QR**. Only a bank transfer needs the supervisor's bank account and the UTR. Cash takes an optional voucher number; UPI takes an optional UPI reference. A reference can be used only once. *Pay supervisors* lists and exports every payment with how it was paid. Payments recorded before this change are bank transfers.
* **Pay now, before approval.** On a draft sheet or one waiting for approval, press **Pay now, before approval**, choose cash, UPI or bank, and the amount. It is kept as an advance and taken off this sheet at once, so the Settlement shows *Less paid now*, the Signatory approves only what is left, and the advances list shows it as *Paid now*. A wrong entry can be cancelled (with the reason) until the sheet is approved.
* **Bills that come later.** In the **Bill** column of a line, press **Bill to come** (add a note if you like). The sheet can still be approved and paid. When the bill arrives, press **Attach bill** on the line, or **Attach a bill to the sheet** below the lines, even after approval or payment. The line then shows *Bill received*. Attaching never changes an amount; it is written in the sheet's history. **Paper bill received** closes a line without a photo, and **Not coming** (with the reason) stops waiting. *Bills still to come*, on the Supervisor expenses page, lists every line still waiting.
