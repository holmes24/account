# FieldLedger

FieldLedger is a local accounts workbench for waste-management field teams. Open http://127.0.0.1:8784 on the computer running the server. The installed Windows copy includes its Python environment and compiled React frontend.

## Try the worksheets

Open **Wages → Worked example** for the 119-plate daily grid. **Expenses → Worked example** opens the settlement. Change the demo deduction status to compare its two balances. The public endpoint `GET /api/scanify/demo` serves an isolated fictional directory and two examples. The authenticated directory in `GET /api/state` uses the local team. External employee IDs and Total Code stay empty until a provider has supplied them. Total Code is an opaque external value. The provider boundary is in `worksheets.py`. Live integration needs the vendor's base URL, authentication contract and employee, ULB and dated work-report schemas.

A submitted sheet saves its identity snapshot, submission date, category or work details and evidence links. Enter known daily counts explicitly, including zero. Blank property cells represent missing counts. In **Wages → Compare sheets**, choose the source ranges, identify the actual worker's open wage line, review the two source identities and record the Accounts calculation. Reconciliation retains both source files and the review reason. In **Payments**, group approved submissions into batches and review them before processing. The partial and paid states follow the allocations recorded against batch items.

The additive SQLite migration creates sheet_header, line_worksheet, wage_day, line_attachment, line_review, original_line, wage_check, payment_batch and batch_item. Existing records without an identity snapshot are labelled as legacy. Existing financial source images and the live database stay outside the distributable. The team directory can include state and city. The running balance separates held and rejected amounts from approved deductions. Only a signatory can record an evidenced overpayment as a recovery due. A confirmed excess never initiates a collection or bank transfer. The existing role and team restrictions apply. Batch and reconciliation writes are authenticated at `POST /api/payment-batches`, `POST /api/payment-batches/{id}` and `POST /api/wage-checks`. A statement downloads from `GET /api/statements/{id}/xlsx`. The review screen also supports printing to PDF.

## First use

1. Select **Set up workspace** and create the first named signatory login. This account can administer the workspace, check records and authorize payments. The application starts with an empty database.
2. Under **Workspace setup → Team**, add your project coordinators first, then the FS, LS and LSS who report to each coordinator. Add Accounts and Signatory logins as needed. A person may be entered without a login.
3. Add beneficiaries separately and verify each worker-to-beneficiary mapping with a confirmation reference. Bank sheet export requires account and IFSC details.
4. Upload approved policies and supporting files in **Document inbox**. Publish dated rates in **Workspace setup → Rate cards**. Enter the category that will appear on claim lines, the location or `*`, the effective date, the band and the source. For room items, use the item name as the category and **Capped units** for the maximum quantity and price per unit. No sample amounts, staff or rate cards are loaded automatically.
5. Open a document to see its source and draft entries. Check the identity, reporting period, amounts and pay basis before submitting. A submission can also be entered directly in its register with multiple evidence-linked lines.

## Registers

| Area | Main workflow |
| --- | --- |
| Wages | Regular, FE and Scanning tabs. Enter plate/day/unit rates, units and source work IDs independently. Shared work can use separate worker lines or submissions with each person's agreed share. Use **Compare sheets** to reconcile selected count columns from a field worksheet and a House Scanify export. Choose matching periods, explicit data row ranges and identifier columns. The comparison displays mismatches, unmatched IDs and source rows. |
| Expenses | Enter dated claim lines, verified units or kilometres and the original amount. Dated rate cards suggest passing amounts. Accounts records corrections or proposes a sourced deduction. Reviewers can attach Tracko-field and bill evidence. |
| Fooding | Review weekly roster rows, breakfast, lunch and dinner quantities and rates, or individual meal claims. Roster imports preserve a source hold and flag differences between meal extensions and the workbook payable. Use individual dates for day-specific overlap checks. |
| Advances | Submit and approve a request. Record the issued advance with a unique reference and settlement due date. Allocate it to the request to track issuance, and later to approved expense or wage claims to track utilization. The request and the settlement have separate effects on the advance balance. |
| Approvals | PCS can confirm team records. Accounts can verify, hold, resume or reject. A signatory authorizes a verified record and decides deduction proposals. Flagged approvals require a written explanation. |
| Reports | Filter by period, team, worker, location and status. Export CSV or Excel or print the filtered report to PDF. Signatories can export an Excel bank sheet for approved balances. Bank execution takes place separately. |

For expense settlement, record the company payment once under **Approvals → Record payment** or **Advances → All payments**. Open the approved claim and select **Allocate payment**. Each allocation is limited by the claim balance and the funds remaining on the payment. Employee-paid evidence keeps its payer classification. It cannot offset the amount due from the company.

## Financial controls

- Monetary API inputs use decimal strings. The database stores the unrounded decimal representation. Inputs outside the supported range or scale are rejected with an error. Display, allocations and exports preserve the decimals, including fractions of a rupee.
- Claim balance equals gross less approved deductions and linked company allocations. A proposed deduction carries its source document, reason and reviewer. The decision records the signatory and time. Proposed and declined deductions do not reduce the balance.
- Claims retain the selected rate ID and suggested allowance at line creation. Newer or backdated cards do not recalculate existing lines. Location-specific schedules take precedence over the general schedule, using the transaction date. A blank allowance means there was no matching rule.
- Transaction references are unique after case and whitespace normalization. Evidence already used for a payment needs a distinct source line when one file documents several transactions. A payment can fund multiple claims up to its available balance.
- Original files are content-addressed. Reuploading the same file for the same submitter returns its existing inbox item. Reuse of source cells and overlapping claims are checked. Similar photos, unrelated references for the same transfer and handwriting ambiguities still require Accounts to compare the evidence.
- Review actions check a record version and use a database transaction. Amount corrections are audited. The app retains original documents, extracted text, reviewer decisions and approved payment allocations.

## Roles and access

| Role | Access |
| --- | --- |
| FS, LS, LSS | Own submissions, documents and status |
| PCS | Own and assigned team submissions and team confirmation |
| Accounts | All teams, evidence, rates, reconciliation, verification and payment recording |
| Signatory | All Accounts functions, authorization, deduction decisions, privileged account setup and bank sheet export |

The first-run account is created on loopback. Sessions use HttpOnly, same-site cookies and expire after 12 hours. Passwords use PBKDF2 with per-user salts. Original documents require a signed-in session. Protect the app data folder with the Windows account's access controls and drive encryption appropriate to the organization.

## Running and maintaining the local installation

Double-click **Start FieldLedger.cmd** to restart the app after a reboot. Run a single server process for this installation. No Docker or database service is needed. The local server listens on 127.0.0.1 port 8784. API documentation is at http://127.0.0.1:8784/docs.

To install a source copy using PowerShell and Python 3.12:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8784
```

The built browser bundle is included. For frontend changes, run `npm ci` and `npm run build`. Run API and financial regression tests with `.\.venv\Scripts\python.exe -B test_workflows.py`. Tests create temporary databases. The Panvel amounts occur only in test fixtures.

The SQLite database, journal and original uploads are under `data/`. To back up the workspace, stop the server and copy the entire data directory to an access-controlled backup destination. Restore the complete directory with the server stopped. The source ZIP excludes operating data, credentials and virtual environments.

## Document extraction and integrations

A durable per-file queue processes supported files independently. The local worker resumes interrupted extractions after restart. The inbox accepts XLSX, XLS, CSV, PDF, PNG, JPEG, WebP, DOCX, text and ZIP. The import limit is 25 MB per file. Spreadsheet extraction reads up to 30 sheets, 5,000 rows and 180 columns per sheet. Split larger inputs for review. CSV imports use UTF-8. Original files remain available to authorized reviewers.

Structured Excel imports use cached financial values and template headings. The original workbook remains the authority for source formulas. The application reads selectable PDF text and uses Tesseract for image-only pages and photos. English OCR is installed on this workstation. Set `TESSERACT_CMD` and `OCR_LANG` for other installations or language packs. Handwritten or complex tables can require manual entry from the original.

For optional local language-model extraction, configure `FIELDLEDGER_OLLAMA_MODEL` with an installed model and run Ollama on the same host at port 11434. The worker asks for source-linked draft lines when ordinary extraction yields none. Accounts reviews all draft amounts. Without a configured model, spreadsheet parsing, PDF extraction, OCR and rule-based draft suggestions operate locally.

WhatsApp export upload works without credentials. For live intake, configure an authorized Meta Business number, a reachable HTTPS webhook routed to `/api/whatsapp`, and these server environment variables before starting the service:

| Variable | Purpose |
| --- | --- |
| WA_PHONE_ID | Registered business phone number ID |
| WA_APP_SECRET | HMAC validation of incoming requests |
| WA_VERIFY_TOKEN | Webhook subscription challenge |
| WA_TOKEN | Authorized media-read credential |
| WA_GRAPH_VERSION | Supported Graph API version for the configured account |
| FIELDLEDGER_HOST | Additional allowed hostname if using a reverse proxy |
| FIELDLEDGER_HTTPS | Set to 1 for secure session cookies behind HTTPS |
| FIELDLEDGER_DATA | Optional private data directory |

WhatsApp media and text attach to the Accounts inbox. The sender reference and provider message ID are retained. Accounts identifies the claimant during review. Live delivery requires the provider setup above. Existing personal phones and chat groups can supply exported files. House Scanify and Tracko-field use file imports. No live bank transfers are executed.

## Source layout

| File | Responsibility |
| --- | --- |
| server.py | FastAPI routes, sessions, reports, private documents and signed webhook |
| database.py | SQLite schema and migrations, decimal arithmetic, transactions and dated rate lookup |
| accounts.py | Claims, deductions, approvals, identities and payment allocation |
| intake.py | Extraction worker, OCR, template readers, ZIP handling and optional local model |
| comparison.py | Source-row work-count reconciliation |
| ui/ | React and TypeScript interface |
| static/ | Browser bundle, stylesheet and app entry point |
| test_workflows.py | Isolated API and financial regression scenarios |

A person links to a PCS and separately to one or more verified beneficiaries. A claim belongs to the person, team, location and period. Its lines link to original evidence, rate snapshots and deduction decisions. Payment allocations join verified cash transactions to claims. Audit events retain the named actor and decision history.

This install is intended for a local Accounts pilot. Shared field access needs an authenticated HTTPS deployment and a backup owner. Direct provider delivery and site-specific SOP exceptions require validation with the organization's own accounts and approved policies.

