"""Compare explicit work-count columns from two source spreadsheets."""
import re
from decimal import Decimal
from pathlib import Path
from openpyxl.utils.cell import column_index_from_string
from accounts import allow_doc, finance, detail
from database import DATA, amount, fmt, require
from intake import sheet_data, cell

def source_counts(db,u,s):
    document=allow_doc(db,u,s["doc"])
    ext=Path(document["name"]).suffix.lower()
    require(ext in {".csv",".xlsx",".xls"},"Choose a spreadsheet or CSV source.")
    data=sheet_data((DATA/"files"/document["digest"]).read_bytes(),ext)
    try: idx=int(s.get("sheet") or 1)-1
    except (TypeError,ValueError): raise ValueError("Enter a valid worksheet number.")
    require(0<=idx<len(data),"Worksheet number is outside the workbook.")
    sheet,table=data[idx]
    try:
        key=column_index_from_string(str(s["key"]).strip().upper())-1
        value=column_index_from_string(str(s["count"]).strip().upper())-1
    except ValueError: raise ValueError("Enter spreadsheet column letters for the ID and count.")
    first=int(s["first"]);last=int(s["last"])
    require(1<=first<=last<=len(table),"Select data rows within the worksheet. Exclude subtotals.")
    counts={}; issues=[]
    for n,row in enumerate(table[first-1:last],first):
        identity=cell(row[key]) if key<len(row) else ""
        count=cell(row[value]) if value<len(row) else ""
        if not identity and not count:continue
        if not identity or not count:
            issues.append(f"{sheet}, row {n}: missing identifier or count");continue
        try: units=amount(count)
        except ValueError:
            issues.append(f"{sheet}, row {n}: invalid work count");continue
        match=" ".join(identity.casefold().split())
        r=counts.setdefault(match,{"label":identity,"units":Decimal(0),"rows":[]})
        r["units"]+=units;r["rows"].append(n)
    return counts,issues

def compare(db,u,p):
    finance(u)
    require(str(p["field"]["doc"])!=str(p["system"]["doc"]),"Select two different source documents.")
    left,a=source_counts(db,u,p["field"]);right,b=source_counts(db,u,p["system"])
    out=[]
    for key in sorted(left.keys()|right.keys()):
        x=left.get(key);y=right.get(key)
        status="Missing from field sheet" if not x else "Missing from system export" if not y else "Match" if x["units"]==y["units"] else "Count mismatch"
        out.append(dict(identity=(x or y)["label"],field=fmt(x["units"]) if x else None,system=fmt(y["units"]) if y else None,field_rows=x["rows"] if x else [],system_rows=y["rows"] if y else [],status=status))
    return {"rows":out,"issues":a+b}

def save_wage_check(db,u,p):
    import json
    from database import audit, clean, insert, now, one
    finance(u); claim=detail(db,u,p["claim"])
    require(claim["kind"]=="Wages" and claim["stage"] in {"Submitted","Verified","On hold"},"Select an open wages submission.")
    require(claim["version"]==p.get("version"),"The wages record changed. Reopen comparison.")
    line=one(db,"SELECT * FROM line WHERE id=? AND claim=?",(p["line"],claim["id"]))
    require(str(p["field"]["doc"])!=str(p["system"]["doc"]),"Select two distinct source documents.")
    left,_=source_counts(db,u,p["field"]);right,_=source_counts(db,u,p["system"])
    a=left.get(" ".join(clean(p.get("field_key")).casefold().split()))
    b=right.get(" ".join(clean(p.get("system_key")).casefold().split()))
    require(a or b,"Choose at least one source identity.")
    reason=clean(p.get("note"));require(reason,"Confirm the actual worker and explain your calculation.")
    external_rate=lambda k:fmt(amount(p[k])) if p.get(k) not in (None,"") else None
    units=amount(line["qty"]);rate=amount(line["unit_rate"]);approved_count=amount(p.get("approved_count"))
    require(approved_count==approved_count.to_integral_value(),"Approved properties must be a whole count.")
    if line["basis"]=="Per plate":
        require(approved_count==units,"Per-plate approved counts must match the wage line units. Resolve the wage line first.")
    ident=insert(db,"wage_check",line=line["id"],field_doc=p["field"]["doc"],system_doc=p["system"]["doc"],
        field_config=json.dumps(p["field"]),system_config=json.dumps(p["system"]),
        field_key=a["label"] if a else None,system_key=b["label"] if b else None,
        field_count=fmt(a["units"]) if a else None,system_count=fmt(b["units"]) if b else None,
        approved_count=fmt(approved_count),field_rate=external_rate("field_rate"),system_rate=external_rate("system_rate"),
        approved_rate=fmt(rate),pay_units=fmt(units),confirmation=reason,reviewer=u["id"],created=now())
    for doc in [p["field"]["doc"],p["system"]["doc"]]:
        db.execute("INSERT OR IGNORE INTO evidence VALUES(?,?)",(claim["id"],doc))
        db.execute("INSERT OR IGNORE INTO line_attachment VALUES(?,?)",(line["id"],doc))
    db.execute("UPDATE claim SET stage=CASE WHEN stage='Verified' THEN 'Submitted' ELSE stage END,version=version+1 WHERE id=?",(claim["id"],))
    audit(db,u["id"],"Reconciled wage sources","claim",claim["id"],f"Line {line['id']} · "+reason)
    return ident

