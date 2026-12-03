"""API routes for Scanify integration, wage comparison, policies, registers and audit.

Every route enforces its role checks in the backend module it calls.
"""
from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import Response

from database import connect, transaction

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def _file(raw, name, mime=XLSX):
    return Response(raw, media_type=mime, headers={"Content-Disposition": f'attachment; filename="{name}"'})


def build_router(user):
    import scanify
    from accounts import finance, sign
    r = APIRouter(prefix="/api")
    import expense_audit

    @r.get("/expense-audit")
    def audit_sheets(u=Depends(user)):
        with connect() as db:
            return expense_audit.listing(db, u)

    @r.get("/expense-audit/{cid}")
    def audit_sheet(cid: int, u=Depends(user)):
        with connect() as db:
            return expense_audit.detail(db, u, cid)

    @r.post("/expense-audit/{cid}/budget")
    def expense_budget(cid: int, p: dict, u=Depends(user)):
        with transaction() as db:
            expense_audit.save_budget(db, u, cid, p)
        return {"ok": True}

    @r.post("/expense-audit/{cid}/lines/{lid}")
    def audit_expense_line(cid: int, lid: int, p: dict, preview: bool=False, u=Depends(user)):
        with transaction() as db:
            return expense_audit.review_line(db, u, cid, lid, p, preview)

    @r.get("/expense-audit/{cid}/evidence/{did}")
    def expense_evidence(cid: int, did: int, u=Depends(user)):
        from database import DATA
        from fastapi.responses import FileResponse
        expense_audit.reviewer(u)
        with connect() as db:
            expense_audit.sheet(db, cid)
            doc = expense_audit.evidence(db, cid, did)
        return FileResponse(DATA/"files"/doc["digest"], filename=doc["name"])

    @r.post("/expense-audit/{cid}/evidence")
    async def attach_audit_evidence(cid: int, version: int=Form(...), file: UploadFile=File(...), u=Depends(user)):
        from intake import MAX_BYTES, enqueue
        expense_audit.reviewer(u)
        raw = await file.read(MAX_BYTES+1)
        with transaction() as db:
            expense_audit.editable(db, u, cid, {"version": version})
            did, _ = enqueue(db, file.filename or "evidence", raw, u["id"], "Expense audit")
            db.execute("INSERT OR IGNORE INTO evidence VALUES(?,?)", (cid, did))
            expense_audit.record_change(db, u, cid, "Attached expense audit evidence", f"Document {did}")
        return {"id": did}

    # ---------------- Integrations ----------------
    @r.get("/integrations/scanify")
    def scanify_status(u=Depends(user)):
        finance(u)
        with connect() as db:
            data = scanify.status(db)
            data["jobs"] = scanify.list_jobs(db, 20)
            data["tests"] = [dict(x) for x in db.execute("SELECT t.ok,t.http_status,t.message,t.tested,p.name tested_by FROM integration_test t LEFT JOIN person p ON p.id=t.tested_by WHERE provider='scanify' ORDER BY t.id DESC LIMIT 10")]
            return data

    @r.post("/integrations/scanify/settings")
    def scanify_settings(p: dict, u=Depends(user)):
        with transaction() as db:
            return scanify.save_settings(db, u, p)

    @r.post("/integrations/scanify/token")
    def scanify_token(p: dict, u=Depends(user)):
        with transaction() as db:
            scanify.store_token(db, u, p.get("token", ""))
        return {"ok": True}

    @r.post("/integrations/scanify/test")
    def scanify_test(u=Depends(user)):
        with transaction() as db:
            return scanify.test_connection(db, u)

    # ---------------- Scanify data ----------------
    @r.get("/scanify/ulbs")
    def scanify_ulbs(search: str = "", relevant: str = "", u=Depends(user)):
        finance(u)
        with connect() as db:
            return scanify.list_ulbs(db, search, relevant)

    @r.post("/scanify/ulbs/{app_id}")
    def scanify_ulb_update(app_id: str, p: dict, u=Depends(user)):
        with transaction() as db:
            return {"app_id": scanify.update_ulb(db, u, app_id, p)}

    @r.get("/scanify/employees")
    def scanify_employees(app_id: str, search: str = "", u=Depends(user)):
        finance(u)
        with connect() as db:
            return scanify.list_employees(db, app_id, search)

    @r.post("/scanify/jobs")
    def scanify_job(p: dict, u=Depends(user)):
        with transaction() as db:
            return {"id": scanify.create_job(db, u, p)}

    @r.get("/scanify/jobs")
    def scanify_jobs(u=Depends(user)):
        finance(u)
        with connect() as db:
            return scanify.list_jobs(db)

    @r.get("/scanify/jobs/{jid}")
    def scanify_job_detail(jid: int, u=Depends(user)):
        finance(u)
        with connect() as db:
            from database import one
            return one(db, "SELECT * FROM scanify_job WHERE id=?", (jid,))

    @r.post("/scanify/jobs/{jid}/retry")
    def scanify_retry(jid: int, u=Depends(user)):
        with transaction() as db:
            return {"id": scanify.retry_job(db, u, jid)}

    @r.get("/scanify/snapshots")
    def scanify_snapshots(kind: str = "", app_id: str = "", u=Depends(user)):
        finance(u)
        with connect() as db:
            return scanify.list_snapshots(db, kind, app_id)

    @r.get("/scanify/snapshots/{sid}")
    def scanify_snapshot(sid: int, u=Depends(user)):
        finance(u)
        with connect() as db:
            return scanify.snapshot_detail(db, sid)

    @r.get("/scanify/snapshots/{sid}/xlsx")
    def scanify_snapshot_xlsx(sid: int, u=Depends(user)):
        finance(u)
        with connect() as db:
            raw = scanify.snapshot_xlsx(db, sid)
        return _file(raw, f"Scanify-snapshot-{sid}.xlsx")

    @r.post("/scanify/snapshots/{sid}/xlsx")
    def scanify_staff_xlsx(sid: int, staff: dict[str, str], u=Depends(user)):
        finance(u)
        with connect() as db:
            raw = scanify.snapshot_xlsx(db, sid, staff)
        return _file(raw, f"Scanify-snapshot-{sid}.xlsx")

    @r.post("/scanify/import")
    def scanify_import(p: dict, u=Depends(user)):
        with transaction() as db:
            return scanify.import_file(db, u, p)

    @r.get("/scanify/mappings")
    def scanify_mappings(u=Depends(user)):
        finance(u)
        with connect() as db:
            return {"mappings": scanify.mappings(db), "active": scanify.active_mapping(db), "fields": list(scanify.COUNT_FIELDS),
                    "workbook_m": "Accounts workbook: M = Street + Slum + CT/PT/U (kept separately for workbook comparisons)"}

    @r.get("/scanify/identities")
    def scanify_identities(app_id: str = "", qr_emp_id: str = "", u=Depends(user)):
        finance(u)
        with connect() as db:
            return scanify.identities(db, app_id, qr_emp_id)

    @r.post("/scanify/identities")
    def scanify_identity_new(p: dict, u=Depends(user)):
        with transaction() as db:
            return {"id": scanify.propose_identity(db, u, p)}

    @r.post("/scanify/identities/{iid}")
    def scanify_identity_decide(iid: int, p: dict, u=Depends(user)):
        with transaction() as db:
            return {"id": scanify.decide_identity(db, u, iid, p)}

    # ---------------- Wage comparison ----------------
    import wage_comparisons as wc

    @r.get("/wage-comparisons")
    def wc_list(status: str = "", ulb: str = "", u=Depends(user)):
        with connect() as db:
            return wc.listing(db, u, status, ulb)

    @r.post("/wage-comparisons/preview")
    def wc_preview(p: dict, u=Depends(user)):
        with connect() as db:
            return wc.preview(db, u, p)

    @r.post("/wage-comparisons")
    def wc_create(p: dict, u=Depends(user)):
        with transaction() as db:
            return {"id": wc.create(db, u, p)}

    @r.get("/wage-comparisons/{cid}")
    def wc_get(cid: int, u=Depends(user)):
        with connect() as db:
            return wc.get(db, u, cid)

    @r.post("/wage-comparisons/{cid}")
    def wc_update(cid: int, p: dict, u=Depends(user)):
        with transaction() as db:
            return {"id": wc.update(db, u, cid, p)}

    @r.post("/wage-comparisons/{cid}/action")
    def wc_action(cid: int, p: dict, u=Depends(user)):
        with transaction() as db:
            return {"id": wc.action(db, u, cid, p)}

    @r.post("/wage-comparisons/{cid}/claims")
    def wc_claims(cid: int, p: dict, u=Depends(user)):
        with transaction() as db:
            return wc.create_claims(db, u, cid, p)

    @r.get("/wage-comparisons/{cid}/xlsx")
    def wc_xlsx(cid: int, u=Depends(user)):
        with connect() as db:
            raw, c = wc.xlsx(db, u, cid)
        return _file(raw, f"Wage-comparison-WC{cid:05d}.xlsx")

    @r.get("/wage-comparisons/{cid}/pdf")
    def wc_pdf(cid: int, u=Depends(user)):
        with connect() as db:
            raw, c = wc.pdf(db, u, cid)
        return _file(raw, f"Wage-comparison-WC{cid:05d}.pdf", "application/pdf")

    # ---------------- Bank details for wage payees ----------------
    import bank_details as bd

    @r.get("/bank-details")
    def bank_list(search: str = "", u=Depends(user)):
        with connect() as db:
            return {"items": bd.listing(db, u, search), "sources": bd.SOURCES, "relations": bd.RELATIONS}

    @r.get("/bank-details/employees")
    def bank_employees(source: str = "", ulb: str = "", search: str = "", u=Depends(user)):
        with connect() as db:
            return {"employees": bd.employees(db, u, source, ulb, search), "ulbs": bd.ulbs(db, u)}

    @r.get("/bank-details/suggest")
    def bank_suggest(name: str = "", code: str = "", u=Depends(user)):
        with connect() as db:
            return bd.suggestions(db, u, name, code)

    @r.post("/bank-details")
    def bank_new(p: dict, u=Depends(user)):
        with transaction() as db:
            return {"id": bd.create(db, u, p)}

    @r.post("/bank-details/{bid}")
    def bank_edit(bid: int, p: dict, u=Depends(user)):
        with transaction() as db:
            return {"id": bd.update(db, u, bid, p)}

    @r.post("/bank-details/{bid}/delete")
    def bank_delete(bid: int, u=Depends(user)):
        with transaction() as db:
            return bd.remove(db, u, bid)

    @r.post("/bank-details/{bid}/restore")
    def bank_restore(bid: int, u=Depends(user)):
        with transaction() as db:
            return {"id": bd.restore(db, u, bid)}

    @r.get("/wage-comparisons/{cid}/payees")
    def wc_payees(cid: int, u=Depends(user)):
        with connect() as db:
            return bd.payees(db, u, cid)

    @r.post("/wage-comparisons/payees/{pid}/bank")
    def wc_payee_bank(pid: int, p: dict, u=Depends(user)):
        with transaction() as db:
            return {"id": bd.assign_payee(db, u, pid, p)}

    @r.get("/wage-comparisons/{cid}/bank-sheet")
    def wc_bank_sheet(cid: int, paid_from: str = "", remark: str = "", u=Depends(user)):
        with transaction() as db:
            raw = bd.bank_sheet(db, u, cid, paid_from, remark)
        return _file(raw, f"Bank-payments-WC{cid:05d}.xlsx")

    @r.get("/bank-sheets")
    def period_bank_sheet(start: str, end: str, wage_type: str = "", paid_from: str = "", remark: str = "", rows: str = "unpaid", u=Depends(user)):
        with transaction() as db:
            raw = bd.period_sheet(db, u, start, end, wage_type, paid_from, remark, rows != "all")
        return _file(raw, f"Bank-payments-{start}-to-{end}.xlsx")

    # ---------------- Wage payments (marking approved wages paid) ----------------
    import wage_payments as wp

    @r.post("/wage-payments")
    def wage_pay(p: dict, u=Depends(user)):
        with transaction() as db:
            return wp.mark_paid(db, u, p)

    @r.post("/wage-payments/{wid}/reverse")
    def wage_pay_reverse(wid: int, p: dict, u=Depends(user)):
        with transaction() as db:
            return {"id": wp.reverse(db, u, wid, p)}

    @r.get("/wage-payments")
    def wage_pay_list(start: str = "", end: str = "", ulb: str = "", wage_type: str = "", search: str = "", reversed: str = "", u=Depends(user)):
        with connect() as db:
            return wp.listing(db, u, start, end, ulb, wage_type, search, reversed == "1")

    @r.get("/wage-payments/xlsx")
    def wage_pay_xlsx(start: str = "", end: str = "", ulb: str = "", wage_type: str = "", search: str = "", u=Depends(user)):
        with connect() as db:
            raw = wp.xlsx(db, u, start=start, end=end, ulb=ulb, wage_type=wage_type, search=search)
        return _file(raw, "Paid-wages.xlsx")

    @r.get("/wage-payments/status")
    def wage_pay_status(u=Depends(user)):
        with connect() as db:
            return wp.status_counts(db, u)

    @r.post("/wage-payments/import")
    def wage_pay_import(p: dict, u=Depends(user)):
        commit = bool(p.get("commit"))
        with (transaction() if commit else connect()) as db:
            return wp.import_preview(db, u, p.get("document"), p.get("paid_on") or "", p.get("paid_from") or "", commit)

    @r.post("/wage-comparisons/{cid}/pc-name")
    def wc_pc_name(cid: int, p: dict, u=Depends(user)):
        with transaction() as db:
            return {"id": bd.set_pc_name(db, u, cid, p)}

    # ---------------- Expense policies ----------------
    import expense_policies as ep

    @r.get("/policies")
    def policies(u=Depends(user)):
        finance(u)
        with connect() as db:
            return {"policies": ep.listing(db), "codes": ep.CODES}

    @r.post("/policies")
    def policy_new(p: dict, u=Depends(user)):
        with transaction() as db:
            if p.get("load_reference"):
                return {"ids": ep.load_reference(db, u)}
            return {"id": ep.create(db, u, p)}

    @r.post("/policies/{pid}")
    def policy_decide(pid: int, p: dict, u=Depends(user)):
        with transaction() as db:
            return {"id": ep.decide(db, u, pid, p)}

    @r.post("/expenses/evaluate")
    def expense_evaluate(p: dict, u=Depends(user)):
        with connect() as db:
            return ep.preview_line(db, u, p)

    @r.get("/claims/{cid}/policy-check")
    def claim_policy_check(cid: int, u=Depends(user)):
        with connect() as db:
            return ep.claim_check(db, u, cid)

    @r.post("/claims/{cid}/policy-deductions")
    def claim_policy_deductions(cid: int, p: dict, u=Depends(user)):
        with transaction() as db:
            return {"ids": ep.propose_deductions(db, u, cid, p)}

    # ---------------- Document intake review ----------------
    import intake_review as ir

    @r.get("/documents/{did}/review")
    def document_review(did: int, u=Depends(user)):
        with connect() as db:
            return ir.review(db, u, did)

    @r.post("/documents/{did}/review")
    def document_review_save(did: int, p: dict, u=Depends(user)):
        with transaction() as db:
            return {"id": ir.save(db, u, did, p)}

    # ---------------- Registers, dashboard, audit and reports ----------------
    import registers as rg

    @r.get("/dashboard")
    def dashboard(start: str = "", end: str = "", ulb: str = "", u=Depends(user)):
        with connect() as db:
            return rg.dashboard(db, u, start, end, ulb)

    @r.get("/registers/advances")
    def advances(start: str = "", end: str = "", ulb: str = "", person: str = "", u=Depends(user)):
        with connect() as db:
            return rg.advance_register(db, u, start, end, ulb, person)

    @r.get("/registers/payments")
    def payments(start: str = "", end: str = "", ulb: str = "", person: str = "", u=Depends(user)):
        with connect() as db:
            return rg.payment_register(db, u, start, end, ulb, person)

    @r.get("/registers/payables")
    def payables(ulb: str = "", person: str = "", u=Depends(user)):
        with connect() as db:
            return rg.payables(db, u, ulb, person)

    @r.get("/audit")
    def audit_log(entity: str = "", actor: str = "", start: str = "", end: str = "", search: str = "", u=Depends(user)):
        with connect() as db:
            return rg.audit_log(db, u, entity, actor, start, end, search)

    @r.get("/reports")
    def report_list(u=Depends(user)):
        rg.reader(u)
        return rg.REPORTS

    @r.get("/reports/{name}")
    def report(name: str, format: str = "json", ulb: str = "", person: str = "", pcs: str = "", start: str = "", end: str = "", status: str = "", u=Depends(user)):
        filters = dict(ulb=ulb, person=person, pcs=pcs, start=start, end=end, status=status)
        with connect() as db:
            title, headers, data = rg.report(db, u, name, filters)
        if format == "json":
            return {"title": title, "headers": headers, "rows": data}
        raw, mime, ext = rg.export(title, headers, data, "pdf" if format == "pdf" else "xlsx", filters)
        return _file(raw, f"FieldLedger-{name}.{ext}", mime)

    # ---------------- Fooding additions ----------------
    import fooding_rosters as fr

    @r.post("/fooding-rosters/{rid}/edit")
    def fooding_edit(rid: int, p: dict, u=Depends(user)):
        with transaction() as db:
            return {"id": fr.edit_roster(db, u, rid, p)}

    @r.post("/fooding-rosters/{rid}/next-week")
    def fooding_next(rid: int, u=Depends(user)):
        with transaction() as db:
            return {"id": fr.prepare_next_week(db, u, rid)}

    return r
