"""Bill photos sent by field supervisors (WhatsApp photos of tickets, receipts, app screenshots).

The accountant uploads the photos for a supervisor. FieldLedger reads each photo with the local OCR
(Tesseract) and suggests a date, category and amount where the print is clear. Nothing is added to an
expense sheet by itself: the accountant checks each photo, corrects the suggestion and presses
"Add to sheet", which adds one line to the supervisor's draft sheet with the photo linked to it.
Handwritten slips and Marathi/Hindi print are usually not readable; then the accountant types the figures.

Bills that arrive later: a line can be marked "Bill to come" when the supervisor is paid before the bill
is in hand. When the bill arrives, its photo is attached to the line (or to the sheet), even after the sheet
is approved or paid. Attaching a bill never changes an amount; it is kept in the sheet's history.
"""
import hashlib
import io
import json
import re
from pathlib import Path

from database import DATA, audit, clean, day, fmt, insert, now, one, require, rows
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
    cols = {r["name"] for r in db.execute("PRAGMA table_info(fs_expense_line)")}
    # bill_status: '' (nothing to track), 'To come' (bill not received yet), 'Received' (arrived later).
    for name in ("bill_status", "bill_note"):
        if name not in cols:
            db.execute(f"ALTER TABLE fs_expense_line ADD COLUMN {name} TEXT NOT NULL DEFAULT ''")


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
    out = se.add_bill(db, u, body)
    line_id = db.execute("SELECT max(id) FROM fs_expense_line WHERE sheet=?", (out["id"],)).fetchone()[0]
    db.execute("UPDATE fs_bill SET status='Added', sheet=?, line=?, done_by=?, done_at=? WHERE id=?", (out["id"], line_id, u["id"], now(), bid))
    audit(db, u["id"], "Added bill photo to expense sheet", "fs_bill", bid, f"Sheet no. {out['id']}")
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


# ---------------- Bills that arrive later ----------------

BILL_STATES = {"To come": "Bill to come", "Received": "Bill received", "": "Bill not tracked"}


def _line_and_sheet(db, line_id):
    line = one(db, "SELECT * FROM fs_expense_line WHERE id=?", (int(line_id),))
    return line, se._sheet_row(db, line["sheet"])


def _bump(db, u, sheet_id, event, detail):
    db.execute("UPDATE fs_expense_sheet SET version=version+1,modified=? WHERE id=?", (now(), sheet_id))
    version = one(db, "SELECT version FROM fs_expense_sheet WHERE id=?", (sheet_id,))["version"]
    se._history(db, u, sheet_id, version, event, detail)
    return dict(id=sheet_id, version=version)


def set_line_bill(db, u, line_id, p):
    """Mark a line "Bill to come", "Received" (paper bill in hand, no photo) or clear it. Allowed at every step,
    including after approval and payment, because it never changes an amount."""
    se.writer(u)
    line, s = _line_and_sheet(db, line_id)
    status = clean(p.get("status"), 20)
    require(status in BILL_STATES, "Choose: bill to come, bill received, or not needed.")
    note = clean(p.get("note"), 300)
    if status == "":
        require(line["bill_status"], "This line is not waiting for a bill.")
        require(len(note) >= 3, "Say why the bill is no longer expected (for example: bill not given, amount accepted without it).")
    db.execute("UPDATE fs_expense_line SET bill_status=?,bill_note=? WHERE id=?", (status, note if status != "" else "", line["id"]))
    what = {"To come": "Bill to come", "Received": "Bill received", "": "Bill no longer expected"}[status]
    return _bump(db, u, s["id"], what, f"{se._ddmm(line['date'])} {line['description'] or '-'}" + (f": {note}" if note else "") + ". Amounts not changed.")


def attach(db, u, sheet_id, line_id, name, raw):
    """Attach a bill photo to a line or to the whole sheet, at any step. Amounts never change."""
    se.writer(u)
    s = se._sheet_row(db, int(sheet_id))
    line = None
    if line_id:
        line = one(db, "SELECT * FROM fs_expense_line WHERE id=?", (int(line_id),))
        require(line["sheet"] == s["id"], "That line is on another sheet.")
    name = Path(str(name or "bill.jpg").replace("\\", "/")).name[:200]
    ext = Path(name).suffix.lower()
    require(ext in IMAGES, "Upload a photo (JPG, PNG, WEBP) or a PDF of the bill.")
    require(0 < len(raw) <= MAX_BYTES, "Each photo must be under 15 MB.")
    digest = hashlib.sha256(raw).hexdigest()
    same = db.execute("SELECT b.*,e.period_start,e.period_end FROM fs_bill b LEFT JOIN fs_expense_sheet e ON e.id=b.sheet "
                      "WHERE b.supervisor=? AND b.digest=?", (s["supervisor"], digest)).fetchone()
    where = f"line {se._ddmm(line['date'])} {line['description'] or '-'}" if line else "the sheet"
    if same:
        same = dict(same)
        require(same["status"] != "Added", "This photo is already attached" + (
            f" to the sheet for {se._ddmm(same['period_start'])} to {se._ddmm(same['period_end'])}." if same["period_start"] else "."))
        bid = same["id"]
        db.execute("UPDATE fs_bill SET status='Added',sheet=?,line=?,note=?,done_by=?,done_at=? WHERE id=?",
                   (s["id"], line["id"] if line else None, "Attached later", u["id"], now(), bid))
    else:
        target = DATA / "files" / digest
        if not target.exists():
            tmp = target.with_suffix(".tmp"); tmp.write_bytes(raw); tmp.replace(target)
        bid = insert(db, "fs_bill", supervisor=s["supervisor"], name=name, digest=digest, uploaded_by=u["id"], uploaded_at=now(),
                     text="", guess="{}", status="Added", sheet=s["id"], line=line["id"] if line else None,
                     note="Attached later", done_by=u["id"], done_at=now())
    if line and line["bill_status"] == "To come":
        db.execute("UPDATE fs_expense_line SET bill_status='Received' WHERE id=?", (line["id"],))
    audit(db, u["id"], "Attached bill photo", "fs_bill", bid, f"{s['name']} · {name} · {where}")
    out = _bump(db, u, s["id"], "Bill photo attached", f"{name} attached to {where}. Amounts not changed.")
    out["bill"] = bid
    return out


def photos(db, sheet_id):
    """Bill photos linked to a sheet: {line id or 0 for the whole sheet: [photos]}."""
    out = {}
    for b in rows(db, "SELECT id,name,line,note,uploaded_at,done_at FROM fs_bill WHERE sheet=? AND status='Added' ORDER BY id", (sheet_id,)):
        out.setdefault(b["line"] or 0, []).append(b)
    return out


def waiting(db, u, supervisor=0):
    """Every line still waiting for its bill, oldest first, with the sheet's approval and payment state."""
    se.reader(u)
    import supervisor_payments as sp
    sql = ("SELECT l.id line,l.sheet,l.date,l.description,l.amounts,l.bill_note,l.payment_mode,e.name,e.supervisor,s.code supervisor_code,"
           "e.pc_name,e.ulb,e.period_start,e.period_end FROM fs_expense_line l JOIN fs_expense_sheet e ON e.id=l.sheet "
           "JOIN fs_supervisor s ON s.id=e.supervisor WHERE l.bill_status='To come'")
    args = []
    if supervisor:
        sql += " AND e.supervisor=?"; args.append(int(supervisor))
    out = rows(db, sql + " ORDER BY l.date,l.id", args)
    states = sp.pay_states(db, sorted({x["sheet"] for x in out}))
    for x in out:
        x["amounts"] = json.loads(x["amounts"])
        x["total"] = fmt(sum((se.Decimal(v) for v in x["amounts"].values()), se.Decimal(0)))
        x["state"] = states[x["sheet"]]["state"]
    return out
