"""Bill photos sent by field supervisors (WhatsApp photos of tickets, receipts, app screenshots).

The accountant uploads the photos for a supervisor. FieldLedger reads each photo with the local OCR
(Tesseract) and suggests a date, category and amount where the print is clear. Nothing is added to an
expense sheet by itself: the accountant checks each photo, corrects the suggestion and presses
"Add to sheet", which adds one line to the supervisor's draft sheet with the photo linked to it.
Handwritten slips and Marathi/Hindi print are usually not readable; then the accountant types the figures.
"""
import hashlib
import io
import json
import re
from pathlib import Path

from database import DATA, audit, clean, day, insert, now, one, require, rows
import supervisor_expenses as se

SCHEMA = """
CREATE TABLE IF NOT EXISTS fs_bill(
 id INTEGER PRIMARY KEY, supervisor INTEGER NOT NULL REFERENCES fs_supervisor(id),
 name TEXT NOT NULL, digest TEXT NOT NULL, uploaded_by INTEGER, uploaded_at TEXT NOT NULL,
 text TEXT NOT NULL DEFAULT '', guess TEXT NOT NULL DEFAULT '{}', status TEXT NOT NULL DEFAULT 'To check',
 sheet INTEGER, line INTEGER, note TEXT NOT NULL DEFAULT '', done_by INTEGER, done_at TEXT);
CREATE INDEX IF NOT EXISTS fs_bill_sup ON fs_bill(supervisor, status);
"""
IMAGES = {".jpg", ".jpeg", ".png", ".webp", ".pdf"}
MAX_BYTES = 15 * 1024 * 1024


def migrate(db):
    db.executescript(SCHEMA)


# Words on common bills -> expense category used on the paper form.
_CATS = [
    ("Hotel / Lodge", r"guest ?house|hotel|lodge|room booked|tariff|traiff|check ?out|cheque out"),
    ("Courier", r"parcel|courier|luggage|transport|lr no|delivery receipt"),
    ("Porter & labour", r"hamali|loading|unloading|labour|porter|8ft|1ton|tempo|trip details"),
    ("Auto", r"auto ride|\bauto\b|rickshaw|rapido|bajaj re"),
    ("Travelling", r"ticket|journey|railway|metro|fare|cidco|uts|msrtc|bus|\bkm\b|cab|uber|ola"),
    ("Xerox", r"xerox|print ?out|photocopy|zerox"),
    ("Stationery", r"stationery|stationary|pen|file"),
    ("Water bottle", r"water|bisleri|पाणी|pani"),
    ("Fooding", r"meal|food|thali|restaurant|hotel bill|lunch|dinner|tea"),
    ("Mobile recharge", r"recharge|prepaid"),
]
_MONTHS = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}


def guess(text, uploaded_on=""):
    """Best-effort suggestion from OCR text. Every field may be blank; the accountant always checks it."""
    t = text or ""
    low = t.lower()
    if re.search(r"expenses? period|name & contact|name of the project co", low):
        # A whole filled-in expense form, not a single bill: it is typed in with "Enter bill".
        return dict(date="", category="", amount="", whole_sheet=True)
    category = next((c for c, pat in _CATS if re.search(pat, low)), "")
    date = ""
    year_now = int((uploaded_on or now())[:4])
    for d, m, y in re.findall(r"\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b", t):
        y = int(y) + (2000 if len(y) == 2 else 0)
        if 1 <= int(d) <= 31 and 1 <= int(m) <= 12 and year_now - 2 <= y <= year_now + 1:
            date = f"{y:04d}-{int(m):02d}-{int(d):02d}"
            break
    if not date:
        hit = re.search(r"\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b", low)
        if hit:
            date = f"{year_now:04d}-{_MONTHS[hit[2]]:02d}-{int(hit[1]):02d}"
    amount = ""
    patterns = [r"(?:total|trip fare|fare|amount|rs\.?|inr|₹)\s*[:=\-]?\s*(\d{1,6}(?:\.\d{1,2})?)",
                r"(\d{1,6}\.\d{2})\s*-\s*[a-z]"]
    for pat in patterns:
        found = [x for x in re.findall(pat, low) if 0 < float(x) <= 200000]
        if found:
            amount = found[0]
            break
    return dict(date=date, category=category, amount=amount)


def _ocr(raw, ext):
    try:
        from PIL import Image
        import intake
        if ext == ".pdf":
            import pypdfium2 as pdfium
            with pdfium.PdfDocument(raw) as pdf:
                return intake.ocr(pdf[0].render(scale=1.6).to_pil())
        with Image.open(io.BytesIO(raw)) as im:
            return intake.ocr(im)
    except Exception:
        return ""


def upload(db, u, supervisor, name, raw):
    se.writer(u)
    sup = se._supervisor(db, int(supervisor))
    name = Path(str(name or "bill.jpg").replace("\\", "/")).name[:200]
    ext = Path(name).suffix.lower()
    require(ext in IMAGES, "Upload a photo (JPG, PNG, WEBP) or a PDF of the bill.")
    require(0 < len(raw) <= MAX_BYTES, "Each photo must be under 15 MB.")
    digest = hashlib.sha256(raw).hexdigest()
    same = db.execute("SELECT id FROM fs_bill WHERE supervisor=? AND digest=?", (sup["id"], digest)).fetchone()
    if same:
        return dict(id=same["id"], duplicate=True)
    target = DATA / "files" / digest
    if not target.exists():
        tmp = target.with_suffix(".tmp"); tmp.write_bytes(raw); tmp.replace(target)
    text = _ocr(raw, ext)
    g = guess(text)
    bid = insert(db, "fs_bill", supervisor=sup["id"], name=name, digest=digest, uploaded_by=u["id"], uploaded_at=now(),
                 text=text[:20000], guess=json.dumps(g), status="To check")
    audit(db, u["id"], "Uploaded bill photo", "fs_bill", bid, f"{sup['name']} · {name}")
    return dict(id=bid, duplicate=False)


def _row(r):
    x = dict(r)
    x["guess"] = json.loads(x.get("guess") or "{}")
    x["readable"] = bool(x["guess"].get("amount") or x["guess"].get("date"))
    x.pop("text", None)
    return x


def listing(db, u, supervisor=0, status=""):
    se.reader(u)
    sql = ("SELECT b.*, s.name sup_name, s.code sup_code, e.period_start, e.period_end FROM fs_bill b JOIN fs_supervisor s ON s.id=b.supervisor "
           "LEFT JOIN fs_expense_sheet e ON e.id=b.sheet WHERE 1=1")
    args = []
    if supervisor:
        sql += " AND b.supervisor=?"; args.append(int(supervisor))
    if status:
        sql += " AND b.status=?"; args.append(status)
    return [_row(r) for r in rows(db, sql + " ORDER BY b.status='To check' DESC, b.id DESC LIMIT 500", tuple(args))]


def file(db, u, bid):
    se.reader(u)
    b = one(db, "SELECT * FROM fs_bill WHERE id=?", (bid,))
    return DATA / "files" / b["digest"], b["name"]


def drafts(db, u, supervisor):
    se.reader(u)
    return rows(db, "SELECT id,period_start,period_end FROM fs_expense_sheet WHERE supervisor=? AND COALESCE(status,'Draft')='Draft' "
                    "ORDER BY period_end DESC", (int(supervisor),))


def add_to_sheet(db, u, bid, p):
    """One line on the supervisor's draft sheet, from the checked figures. into_sheet = an existing draft sheet
    (its period widens to the bill date if needed); without it a new sheet is made for the bill date."""
    se.writer(u)
    b = one(db, "SELECT * FROM fs_bill WHERE id=?", (bid,))
    require(b["status"] == "To check", "This photo is already dealt with.")
    when = day(p.get("date") or "")
    category = p.get("category") or ""
    require(category in se.CATEGORIES, "Choose the expense category.")
    line = dict(date=when, description=clean(p.get("description"), 500) or b["name"], amounts={category: p.get("amount")},
                payment_mode=clean(p.get("payment_mode"), 100), note=f"Bill photo: {b['name']}")
    body = dict(supervisor=b["supervisor"], period_start=when, period_end=when, lines=[line], bill=f"Photo {b['id']}")
    if p.get("into_sheet"):
        body["into_sheet"] = int(p["into_sheet"])
    else:
        # The bill form's other destination is a separate draft for the receipt date.
        body["overlap"] = "separate"
    out = se.add_bill(db, u, body)
    line_id = db.execute("SELECT max(id) FROM fs_expense_line WHERE sheet=?", (out["id"],)).fetchone()[0]
    db.execute("UPDATE fs_bill SET status='Added', sheet=?, line=?, done_by=?, done_at=? WHERE id=?", (out["id"], line_id, u["id"], now(), bid))
    audit(db, u["id"], "Added bill photo to expense sheet", "fs_bill", bid, f"Sheet no. {out['id']}")
    return out


def attach(db, u, bid, p):
    """A bill that arrives after its expense was entered (often after it was paid): file the photo against that line.
    The line's amounts and the sheet's approval or payment do not change."""
    se.writer(u)
    b = one(db, "SELECT * FROM fs_bill WHERE id=?", (bid,))
    require(b["status"] == "To check", "This photo is already dealt with.")
    line = one(db, "SELECT l.id,l.sheet,e.supervisor FROM fs_expense_line l JOIN fs_expense_sheet e ON e.id=l.sheet WHERE l.id=?", (int(p.get("line") or 0),))
    require(line["supervisor"] == b["supervisor"], "That expense line is on another supervisor's sheet.")
    out = se.bill_status(db, u, line["id"], dict(action="received", note=clean(p.get("note"), 200) or f"Photo {b['name']}", photo=b["id"]))
    db.execute("UPDATE fs_bill SET status='Added', sheet=?, line=?, note=?, done_by=?, done_at=? WHERE id=?",
               (line["sheet"], line["id"], "Bill for an expense already entered", u["id"], now(), bid))
    audit(db, u["id"], "Filed late bill photo against expense line", "fs_bill", bid, f"Sheet no. {line['sheet']}, line {line['id']}")
    return out


def attach_to_line(db, u, line_id, name, raw):
    """Upload a bill photo straight onto an expense line, at any step (draft, approved or paid). Amounts never change.
    A line waiting for its bill is marked received; otherwise the photo is kept with the line."""
    se.writer(u)
    line = one(db, "SELECT l.*,e.supervisor,e.name sup_name,coalesce(e.status,'Draft') status FROM fs_expense_line l "
                   "JOIN fs_expense_sheet e ON e.id=l.sheet WHERE l.id=?", (int(line_id),))
    require(line["status"] != "Rejected", "This sheet is rejected.")
    name = Path(str(name or "bill.jpg").replace("\\", "/")).name[:200]
    ext = Path(name).suffix.lower()
    require(ext in IMAGES, "Upload a photo (JPG, PNG, WEBP) or a PDF of the bill.")
    require(0 < len(raw) <= MAX_BYTES, "Each photo must be under 15 MB.")
    digest = hashlib.sha256(raw).hexdigest()
    same = db.execute("SELECT b.id,b.status,b.line FROM fs_bill b WHERE b.supervisor=? AND b.digest=?", (line["supervisor"], digest)).fetchone()
    if same and same["status"] == "Added":
        raise ValueError("This photo is already attached" + (" to this line." if same["line"] == line["id"] else " to another expense line."))
    if same:
        bid = same["id"]
    else:
        target = DATA / "files" / digest
        if not target.exists():
            tmp = target.with_suffix(".tmp"); tmp.write_bytes(raw); tmp.replace(target)
        bid = insert(db, "fs_bill", supervisor=line["supervisor"], name=name, digest=digest, uploaded_by=u["id"], uploaded_at=now(),
                     text="", guess="{}", status="To check")
    d = json.loads(line["details"] or "{}")
    label = f"{se._ddmm(line['date'])} {line['description'] or ''}".strip()
    if d.get("bill_pending"):
        out = se.bill_status(db, u, line["id"], dict(action="received", note=f"Photo {name}", photo=bid))
        d = json.loads(one(db, "SELECT details FROM fs_expense_line WHERE id=?", (line["id"],))["details"] or "{}")
    else:
        s = se._sheet_row(db, line["sheet"])
        version = s["version"] + 1
        db.execute("UPDATE fs_expense_sheet SET version=?,modified=? WHERE id=?", (version, now(), s["id"]))
        se._history(db, u, s["id"], version, "Bill photo added", f"{label}: {name}. Amounts not changed.")
        out = dict(id=s["id"], version=version)
    d["bill_photos"] = list(dict.fromkeys([*(d.get("bill_photos") or []), bid]))
    db.execute("UPDATE fs_expense_line SET details=? WHERE id=?", (json.dumps(d), line["id"]))
    db.execute("UPDATE fs_bill SET status='Added', sheet=?, line=?, note=?, done_by=?, done_at=? WHERE id=?",
               (line["sheet"], line["id"], "Uploaded on the expense line", u["id"], now(), bid))
    audit(db, u["id"], "Uploaded bill photo on expense line", "fs_bill", bid, f"{line['sup_name']} · {name} · {label}")
    out["bill"] = bid
    return out


def skip(db, u, bid, p):
    se.writer(u)
    b = one(db, "SELECT * FROM fs_bill WHERE id=?", (bid,))
    require(b["status"] == "To check", "This photo is already dealt with.")
    note = clean(p.get("note"), 300)
    require(note, "Say why this photo is not added (for example: duplicate, already on the paper sheet, not a bill).")
    db.execute("UPDATE fs_bill SET status='Not added', note=?, done_by=?, done_at=? WHERE id=?", (note, u["id"], now(), bid))
    audit(db, u["id"], "Bill photo not added", "fs_bill", bid, note)
    return dict(ok=True)


def reopen(db, u, bid):
    se.writer(u)
    b = one(db, "SELECT * FROM fs_bill WHERE id=?", (bid,))
    require(b["status"] == "Not added", "Only a photo marked not added can be put back to check.")
    db.execute("UPDATE fs_bill SET status='To check', note='', done_by=NULL, done_at=NULL WHERE id=?", (bid,))
    return dict(ok=True)
