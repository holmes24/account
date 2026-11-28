# FieldLedger QA report

Date: 28 November 2026

## Automated checks

| Check | Result |
|---|---|
| Workflow suite | **21 passed** with `python -B test_workflows.py`; test suite uses a temporary SQLite workspace. |
| Python syntax compilation | **Passed** for all top-level Python modules. |
| React bundle | **Passed** with the documented PowerShell esbuild command; output was about 346 KB. |
| Fooding lifecycle | Create, calculate, submit, assigned-coordinator confirmation, Signatory approval, retained decision notes, XLSX export and unchanged payment count passed. |
| Advance request | Missing prior-expense check rejected; complete history and request details persisted. |
| Period register | `source=sample` rejected; an uploaded XLSX loaded and returned its wage row. |
| Wage comparison | Existing source revalidation, H/S/L/D/M category minimums, M mapping, person-level rounding and approval workbook tests passed. |

`npm run build` could not be used in this managed shell because its esbuild relative paths were resolved as package paths outside the readable workspace. The equivalent direct PowerShell command documented in `README.md` built the bundle successfully.

## Isolated data and live workspace

All automated workflow tests ran with `FIELDLEDGER_DATA` pointed at a temporary directory. The live SQLite workspace was inspected read-only before the app restart. App initialization adds the new fooding table; it does not create or alter wage claims, payments or approval rows. Counts are recorded after startup verification.

## Known QA limits

- No live Scanify, Tracko-field, WhatsApp delivery or bank transfer was attempted; those connections are not configured.
- Handwritten counts require human confirmation.
- Authenticated pages were not opened using a real user login. Role permissions and actions are covered by API tests; live account credentials were not used.
