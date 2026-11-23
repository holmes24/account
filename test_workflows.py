"""Regression and integration tests use an isolated temporary database."""
import io
import os
import tempfile
import unittest
import zipfile
from pathlib import Path
from decimal import Decimal

sandbox=tempfile.TemporaryDirectory(prefix="fieldledger-tests-")
os.environ["FIELDLEDGER_DATA"]=sandbox.name
from fastapi.testclient import TestClient
from server import app
from database import connect, apply_rate, DATA
from intake import extract
from openpyxl import Workbook

class Workflows(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.context=TestClient(app)
        cls.api=cls.context.__enter__()
        cls.api.post("/api/setup",json=dict(name="Test signatory",login="owner",password="test-only-secret")).raise_for_status()
        cls.pcs=cls.put("people",name="Test coordinator",role="PCS",ulb="Fixture ULB")
        cls.worker=cls.put("people",name="Test worker",role="FS",pcs=cls.pcs,ulb="Fixture ULB",login="worker",password="worker-only-secret")
        cls.payee=cls.put("beneficiaries",name="Different beneficiary",bank="Fixture Bank",ifsc="TEST0000001",account_no="000000001")
        cls.put("mappings",person=cls.worker,beneficiary=cls.payee,note="Verified test mapping")
        cls.doc=cls.upload("review.txt",b"Test-only evidence for controlled calculation")
    @classmethod
    def tearDownClass(cls):
        cls.context.__exit__(None,None,None)
    @classmethod
    def put(cls,resource,**p):
        r=cls.api.post("/api/records/"+resource,json=p);r.raise_for_status();return r.json()["id"]
    @classmethod
    def upload(cls,name,b):
        r=cls.api.post("/api/upload",files={"file":(name,b)});r.raise_for_status();return r.json()["files"][0]["id"]
    def claim(self,kind="Expenses",category="Travel",when="2026-08-18",**line):
        line=dict(category=category,qty="1",gross="25.05",source=self.doc)|line
        return self.put("claims",kind=kind,person=self.worker,ulb="Fixture ULB",beneficiary=self.payee,title="Test "+category,start=when,end=when,lines=[line])
    def get(self,ident):return self.api.get(f"/api/claims/{ident}").json()
    def act(self,ident,action,**data):
        r=self.api.post(f"/api/claims/{ident}/action",json=dict(action=action,version=self.get(ident)["version"],**data));r.raise_for_status()
    def authorize(self,ident):
        self.act(ident,"Verify");self.act(ident,"Approve",note="Verified fixture evidence.")
    def test_panvel_is_only_a_fixture(self):
        c=self.claim(gross="5872.31")
        self.act(c,"Propose deduction",amount="418",line=self.get(c)["lines"][0]["id"],source=self.doc,note="Adjustment documented on sample review sheet; reason verified for test only")
        self.assertEqual(self.get(c)["balance"],"5872.31")
        proposal=self.get(c)["deduction_rows"][0]
        self.assertEqual((proposal["status"],proposal["reviewer_name"],proposal["source"]),("Proposed","Test signatory",self.doc))
        self.act(c,"Approve deduction",deduction=proposal["id"])
        self.assertEqual(self.get(c)["balance"],"5454.31")
        self.authorize(c)
        for typ,n,ref in [("Advance issued","2000","TEST-ADV"),("Company QR","3000","TEST-QR")]:
            pm=self.put("payments",type=typ,person=self.worker,beneficiary=self.payee,date="2026-08-19",amount=n,purpose="Fixture",ref=ref,source=self.doc,source_locator=typ)
            self.put("allocations",payment=pm,claim=c,amount=n)
            self.assertNotEqual(self.api.post("/api/records/allocations",json=dict(payment=pm,claim=c,amount="0.01")).status_code,200)
            self.assertEqual(self.api.post("/api/records/payments",json=dict(type=typ,person=self.worker,beneficiary=self.payee,date="2026-08-19",amount=n,purpose="Fixture",ref=ref.lower())).status_code,409)
        self.assertEqual(self.get(c)["balance"],"454.31")
    def test_dated_rate_and_decimal(self):
        for start,rate in [("2026-01-01","2.123"),("2026-07-01","3.10")]:
            self.put("rates",method="Per unit",category="Test petrol",ulb="*",start=start,value=rate,source=self.doc)
        old=self.claim(category="Test petrol",when="2026-03-01",qty="11.11",gross="100")
        self.assertEqual(self.get(old)["lines"][0]["allowed"],"23.58653")
        new=self.claim(category="Test petrol",when="2026-07-01",qty="11.11",gross="100")
        self.assertEqual(self.get(new)["lines"][0]["allowed"],"34.4410")
        self.put("rates",method="Per unit",category="Test petrol",ulb="*",start="2026-02-01",value="1",source=self.doc)
        self.assertEqual(self.get(old)["lines"][0]["allowed"],"23.58653")
    def test_wages_meals_and_unverified_payee(self):
        c=self.claim("Wages","Scanning",basis="Per day",qty="2",unit_rate="400",description="119 plates counted")
        self.assertEqual(self.get(c)["gross"],"800")
        ben=self.put("beneficiaries",name="Unverified alternate")
        self.act(c,"Payee",beneficiary=ben);self.act(c,"Verify")
        r=self.api.post(f"/api/claims/{c}/action",json=dict(action="Approve",version=self.get(c)["version"],note="test"))
        self.assertEqual(r.status_code,400)
        c=self.put("claims",kind="Fooding",person=self.worker,beneficiary=self.payee,start="2026-11-02",end="2026-11-08",ulb="Fixture ULB",title="Partial meals",lines=[dict(category=cat,basis="Per meal",qty=q,unit_rate=r,source=self.doc) for cat,q,r in [("Breakfast","5","50"),("Lunch","5","80"),("Dinner","4","80")]])
        self.assertEqual(self.get(c)["gross"],"970")
        self.act(c,"Record PCS confirmation",note="Coordinator checked meal counts",source=self.doc)
        self.authorize(c)
        self.assertEqual(self.get(c)["stage"],"Approved")
    def test_file_idempotency_and_partial_batch(self):
        raw=io.BytesIO()
        with zipfile.ZipFile(raw,"w") as z:
            z.writestr("valid.txt","Evidence for ZIP");z.writestr("invalid.exe","Unsupported")
        r=self.api.post("/api/upload",files={"file":("test.zip",raw.getvalue())}).json()["files"]
        self.assertIn("id",r[0]);self.assertIn("error",r[1])
        self.assertEqual(self.upload("duplicate.txt",b"Evidence for ZIP"),r[0]["id"])
        w=Workbook();s=w.active;s.append(["Description","Date","Amount"]);s.append(["Fare","2026-01-01","19.010"]);buf=io.BytesIO();w.save(buf)
        name=DATA/"sheet.xlsx";name.write_bytes(buf.getvalue())
        self.assertEqual(extract(name,name.name)["candidates"][0]["amount"],"19.010")
    def test_permissions(self):
        outsider=TestClient(app)
        self.assertEqual(outsider.get("/api/state").status_code,401)
        outsider.post("/api/login",json={"login":"worker","password":"worker-only-secret"}).raise_for_status()
        self.assertEqual(outsider.post("/api/records/beneficiaries",json={"name":"Denied"}).status_code,400)
        private=self.upload("private.txt",b"Unrelated private office file")
        self.assertEqual(outsider.get(f"/api/documents/{private}/original").status_code,400)
        self.assertEqual(outsider.get("/api/export").status_code,400)
        self.assertEqual(outsider.post("/api/records/people",json={},headers={"origin":"https://elsewhere.invalid"}).status_code,403)
    def test_employee_qr_never_settles_and_no_overallocation(self):
        claim=self.claim(category="QR verification");self.authorize(claim)
        pm=self.put("payments",type="Employee paid",person=self.worker,date="2026-08-18",amount="20",ref="SELF-1",purpose="Self-paid fare")
        self.assertEqual(self.api.post("/api/records/allocations",json=dict(payment=pm,claim=claim,amount="20")).status_code,400)
        pm=self.put("payments",type="Company QR",person=self.worker,date="2026-08-18",amount="20",ref="COMPANY-1",purpose="Shared bill")
        self.assertEqual(self.api.post("/api/records/allocations",json=dict(payment=pm,claim=claim,amount="21")).status_code,400)
        self.put("allocations",payment=pm,claim=claim,amount="12.01")
        other=self.claim(category="Other allocation");self.authorize(other)
        self.put("allocations",payment=pm,claim=other,amount="7.99")
        self.assertEqual(self.get(claim)["balance"],"13.04")

    def test_comparison_evidence_and_precision(self):
        left=self.upload("field.csv",b"Worker,Count\nAlias One,5\nAlias One,5\nAlias Two,7\n")
        right=self.upload("scanify.csv",b"Worker,Count\nalias one,10\nAlias Two,8\nAlias Three,4\n")
        def columns(ident):
            return dict(doc=ident,sheet=1,key="A",count="B",first=2,last=4)
        r=self.api.post("/api/compare",json=dict(field=columns(left),system=columns(right)))
        self.assertEqual({x["status"] for x in r.json()["rows"]},{"Match","Count mismatch","Missing from field sheet"})
        c=self.claim(category="Correctable claim")
        self.act(c,"Correct amount",line=self.get(c)["lines"][0]["id"],amount="25.0111",note="Verified receipt")
        self.assertEqual(self.get(c)["gross"],"25.0111")
        self.assertIn("25.05",self.get(c)["history"][0]["detail"])
        p=dict(type="Company QR",person=self.worker,date="2026-08-18",amount="1.1111",purpose="Fixture",source=left)
        self.put("payments",ref="INTAKE-REF-1",**p)
        r=self.api.post("/api/records/payments",json=dict(ref="OTHER-REF",**p))
        self.assertEqual(r.status_code,400)

    def test_exports_and_signed_whatsapp_retry(self):
        import hashlib,hmac,json
        from unittest.mock import patch
        env=dict(WA_TOKEN="fixture",WA_APP_SECRET="fixture",WA_PHONE_ID="1",WA_GRAPH_VERSION="v1.0",WA_VERIFY_TOKEN="fixture")
        raw=json.dumps({"entry":[{"changes":[{"value":{"metadata":{"phone_number_id":"1"},"messages":[{"id":"fixture-message","type":"text","from":"fixture","text":{"body":"Sample test message"}}]}}]}]}).encode()
        with patch.dict(os.environ,env):
            self.assertEqual(self.api.post("/api/whatsapp",content=raw).status_code,403)
            headers={"x-hub-signature-256":"sha256="+hmac.new(b"fixture",raw,hashlib.sha256).hexdigest()}
            for _ in range(2): self.api.post("/api/whatsapp",content=raw,headers=headers).raise_for_status()
            with connect() as db:self.assertEqual(db.execute("SELECT COUNT(*) FROM inbound WHERE message='fixture-message'").fetchone()[0],1)
        self.assertTrue(self.api.get("/api/export?format=xlsx").content.startswith(b"PK"))
        self.assertIn("Approved deductions",self.api.get("/api/export").text)

    def test_demo_examples_are_public_and_isolated(self):
        with TestClient(app) as guest:
            data=guest.get("/api/scanify/demo").json()
            self.assertEqual(data["mode"],"demo")
            self.assertEqual(sum(sum(row[k] for k in "hsldm") for row in data["wage"]["days"]),119)
            self.assertEqual((data["expense"]["before"],data["expense"]["after"]),("872.31","454.31"))
            self.assertEqual(guest.get("/api/state").status_code,401)
        self.assertFalse(any(p["name"]=="Anika Rao" for p in self.api.get("/api/state").json()["people"]))

    def test_sheet_persistence_and_review(self):
        evidence=self.upload("worksheet.txt",b"Supporting bill for the worksheet test")
        cid=self.claim(category="Auto",attachments=[evidence],fields={"bill_number":"000015","distance_km":"2.50","payer":"Employee"})
        c=self.get(cid);line=c["lines"][0]
        self.assertEqual(line["fields"]["bill_number"],"000015")
        self.assertIn(evidence,line["attachments"])
        self.assertIsNone(c["employee_id"])
        self.assertEqual(c["employee_name"],"Test worker")
        self.act(cid,"Review line",line=line["id"],decision="On hold",note="Clarify the route")
        self.act(cid,"Verify")
        r=self.api.post(f"/api/claims/{cid}/action",json=dict(action="Approve",note="Review",version=self.get(cid)["version"]))
        self.assertEqual(r.status_code,400)
        self.act(cid,"Review line",line=line["id"],decision="Accepted",note="Route verified")
        self.authorize(cid)
        from openpyxl import load_workbook
        book=load_workbook(io.BytesIO(self.api.get(f"/api/statements/{cid}/xlsx").content))
        self.assertIn("Expense sheet",book.sheetnames)
        self.assertEqual(book["Expense sheet"]["D3"].value,"25.05")

    def test_wage_types_and_counts(self):
        for category,frequency in [("Regular wages","Work period"),("FE wages","Monthly"),("Scanning","Weekly")]:
            cid=self.claim("Wages",category,basis="Per day",qty="2",unit_rate="400.15",frequency=frequency,workers="1",
                           source_person="External account",confirmation="Coordinator confirmed",
                           days=[dict(date="2026-08-18",h=0,s=28,l=24,d=0,m=0)])
            c=self.get(cid)
            self.assertEqual(c["gross"],"800.30")
            self.assertEqual(c["lines"][0]["days"][0]["s"],28)
            self.assertEqual(c["lines"][0]["frequency"],frequency)
        bad=dict(kind="Wages",person=self.worker,ulb="Fixture ULB",title="Bad frequency",start="2026-08-18",
                 lines=[dict(category="FE wages",frequency="Daily",gross="40")])
        self.assertEqual(self.api.post("/api/records/claims",json=bad).status_code,400)

    def test_payment_batch_approval_and_partial_settlement(self):
        cid=self.claim(category="Batch fixture")
        self.authorize(cid)
        draft=dict(name="Test batch",claims=[cid])
        bid=self.api.post("/api/payment-batches",json=draft).json()["id"]
        self.assertEqual(self.api.post("/api/payment-batches",json=draft).status_code,400)
        url=f"/api/payment-batches/{bid}"
        for version,status in enumerate(["Pending Verification","Verified","Awaiting Approval","Approved","Payment Processing"],1):
            self.api.post(url,json=dict(status=status,version=version)).raise_for_status()
        pm=self.put("payments",type="Company QR",person=self.worker,date="2026-08-18",amount="10",ref="BATCH-PARTIAL",purpose="Batch test")
        self.put("allocations",payment=pm,claim=cid,amount="10")
        batch=next(b for b in self.api.get("/api/state").json()["batches"] if b["id"]==bid)
        self.assertEqual((batch["payment_status"],batch["remaining"]),("Partially Paid","15.05"))

    def test_three_way_wage_reconciliation(self):
        cid=self.claim("Wages","Regular wages",basis="Per day",qty="2",unit_rate="400")
        c=self.get(cid)
        def source(name,content):return dict(doc=self.upload(name,content),sheet=1,key="A",count="B",first=2,last=2)
        p=dict(claim=cid,version=c["version"],line=c["lines"][0]["id"],field=source("submitted-worker.csv",b"ID,Count\nActual,119"),
               system=source("downloaded-worker.csv",b"ID,Count\nDownloaded,118"),field_key="Actual",system_key="Downloaded",
               approved_count="119",field_rate="400",system_rate="390",note="Actual worker confirmed by coordinator")
        self.api.post("/api/wage-checks",json=p).raise_for_status()
        check=self.get(cid)["lines"][0]["checks"][0]
        self.assertEqual((check["field_count"],check["system_count"],check["approved_count"]),("119","118","119"))
        self.assertEqual(self.api.post("/api/wage-checks",json=p).status_code,400)

    def test_recovery_requires_review_and_actual_company_payment(self):
        cid=self.claim(category="Recovery fixture",gross="24.95")
        self.authorize(cid)
        pid=self.put("payments",type="Company QR",person=self.worker,date="2026-08-18",amount="25.00",ref="EXCESS-5P",purpose="Confirmed transfer fixture")
        allocation=dict(claim=cid,payment=pid,amount="25.00")
        self.assertEqual(self.api.post("/api/records/allocations",json=allocation).status_code,400)
        self.put("allocations",**allocation,confirm_recovery=True,source=self.doc,note="Both amounts verified from transaction")
        c=self.get(cid)
        self.assertEqual((c["stage"],c["balance"],c["recoverable"]),("Recovery due","-0.05","0.05"))

    def test_rejected_and_held_lines_retain_original(self):
        cid=self.put("claims",kind="Expenses",person=self.worker,ulb="Fixture ULB",title="Split review",
            start="2026-08-18",beneficiary=self.payee,lines=[dict(category="Auto",gross="30.15"),dict(category="Travel",gross="10.11")])
        first,second=self.get(cid)["lines"]
        self.act(cid,"Review line",line=first["id"],decision="Rejected",note="Duplicate charge")
        self.act(cid,"Review line",line=second["id"],decision="On hold",note="Ticket pending")
        c=self.get(cid)
        self.assertEqual((c["gross"],c["rejected"],c["hold_amount"],Decimal(c["payable"])),("40.26","30.15","10.11",Decimal(0)))
        self.act(cid,"Review line",line=second["id"],decision="Accepted",note="Ticket checked")
        self.authorize(cid)
        self.assertEqual(self.get(cid)["balance"],"10.11")

if __name__=="__main__":unittest.main(verbosity=2)

