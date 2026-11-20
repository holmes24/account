"""Compare explicit work-count columns from two source spreadsheets."""
import re
from decimal import Decimal
from pathlib import Path
from openpyxl.utils.cell import column_index_from_string
from accounts import allow_doc, finance
from database import DATA, amount, fmt, require
from intake import sheet_data, cell

def source_counts(db,u,s):
    document=allow_doc(db,u,s["doc"])
    ext=Path(document["name"]).suffix.lower()
    require(ext in {".csv",".xlsx",".xls"},"Choose a spreadsheet or CSV source.")
    data=sheet_data((DATA/"files"/document["digest"]).read_bytes(),ext)
    idx=int(s.get("sheet") or 1)-1
    require(0<=idx<len(data),"Worksheet number is outside the workbook.")
    sheet,table=data[idx]
    key=column_index_from_string(str(s["key"]).upper())-1
    value=column_index_from_string(str(s["count"]).upper())-1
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

