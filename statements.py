"""Produce the same statement values as the review screen, keeping decimal text exact."""
from io import BytesIO
from decimal import Decimal
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.utils import get_column_letter

def excel_value(value):
    if isinstance(value,str) and value.lstrip().startswith(("=","+","-","@")):
        return "'"+value
    return value

def statement(c):
    book=Workbook()
    summary=book.active
    summary.title="Statement"
    def append(sheet,*cells):
        sheet.append([excel_value(cell) for cell in cells])
    for label,value in [("Register",c["kind"]),("Submission",f"FL-{c['id']:05d}"),("Description",c["title"]),
                        ("ULB Name",c["ulb"]),("Employee Name",c["employee_name"]),("Employee ID",c["employee_id"]),
                        ("Total Code",c["total_code"]),("Identity source",c["source"]),("Designation",c["designation"]),
                        ("Coordinator",c["pcs_name"]),("From",c["start"]),("To",c["end"]),("Submitted",c["submitted"]),
                        ("Status",c["stage"]),("Claimed",c["gross"]),("Approved deductions",c["deductions"]),
                        ("Rejected amount",c["rejected"]),("After deductions and rejections",c["approved_net"]),("Hold",c["hold_amount"]),("Advances",c["advances"]),("Company QR",c["qr"]),("Direct payments",c["direct"]),("Allocated payments",c["allocated"]),("Balance",c["balance"]),("Recoverable",c["recoverable"])]:
        append(summary,label,value)
    append(summary,"Reviewed by","");append(summary,"Authorized signature","")
    detail=book.create_sheet("Lines")
    append(detail,"Transaction date","Category","Description","Basis","Quantity","Unit rate","Claimed amount","Allowance","Frequency","Workers","Source account","Confirmation","Verification","Source locator")
    for l in c["lines"]:
        append(detail,l["date"],l["category"],l["description"],l["basis"],l["qty"],l["unit_rate"],l["gross"],l["allowed"],l.get("frequency"),l.get("workers"),l.get("source_person"),l.get("confirmation"),(l["review"] or {}).get("decision"),l["locator"])
    if c["kind"]=="Wages":
        sheet=book.create_sheet("Daily work")
        append(sheet,"Line","Date","H","S","L","D","M","Total")
        for l in c["lines"]:
            for d in l["days"]:
                values=[d[k] for k in ("h","s","l","d","m")]
                append(sheet,l["id"],d["date"],*values,sum(values) if None not in values else None)
    if c["kind"]=="Expenses":
        sheet=book.create_sheet("Expense sheet")
        cats=list(dict.fromkeys(l["category"] for l in c["lines"]))
        append(sheet,"Date","Description / route",*cats,"Total")
        grouped={}
        for l in c["lines"]:
            row=grouped.setdefault((l["date"],l["description"],l["id"]),{})
            row[l["category"]]=row.get(l["category"],Decimal(0))+Decimal(l["gross"])
        for (stamp,desc,_),row in grouped.items():
            append(sheet,stamp,desc,*[str(row[k]) if k in row else None for k in cats],str(sum(row.values())))
        append(sheet,"Category totals",None,*[str(sum(r.get(k,0) for r in grouped.values())) for k in cats],c["gross"])
    audit=book.create_sheet("Approval history")
    append(audit,"Event","Recorded by","Date","Reason")
    for r in c["history"]:append(audit,r["event"],r["name"],r["time"],r["detail"])
    for sh in book:
        sh.freeze_panes="B2"
        sh.sheet_properties.pageSetUpPr.fitToPage=True
        sh.page_setup.fitToWidth=1
        sh.page_setup.fitToHeight=0
        sh.page_setup.orientation="landscape"
        for cell in sh[1]:
            cell.font=Font(bold=True,color="FFFFFF")
            cell.fill=PatternFill("solid",fgColor="214839")
        for index,column in enumerate(sh.columns,1):
            sh.column_dimensions[get_column_letter(index)].width=min(55,max(15,max(len(str(cell.value or "")) for cell in column)+3))
    out=BytesIO();book.save(out);return out.getvalue()
