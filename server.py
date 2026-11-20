import asyncio
import csv
import io
import mimetypes
import secrets
import threading
import time
from contextlib import asynccontextmanager
from urllib.parse import urlparse
from zipfile import BadZipFile
from fastapi import FastAPI, Request, UploadFile, File, Form, HTTPException, Depends
from fastapi.responses import JSONResponse, FileResponse, Response
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from accounts import *
from intake import enqueue, extract, safe_archive, work, MAX_BYTES, EXT
from comparison import compare
import httpx

@asynccontextmanager
async def lifespan(app):
    init(); stop=threading.Event()
    worker=threading.Thread(target=work,args=(stop,),daemon=True); worker.start()
    yield
    stop.set(); worker.join(timeout=2)

app=FastAPI(title="FieldLedger Accounts API",version="1.0",lifespan=lifespan)
app.add_middleware(TrustedHostMiddleware,allowed_hosts=["localhost","127.0.0.1","testserver"]+([os.environ["FIELDLEDGER_HOST"]] if os.environ.get("FIELDLEDGER_HOST") else []))

@app.middleware("http")
async def local_requests(req,call_next):
    if req.method not in {"GET","HEAD","OPTIONS"}:
        origin=req.headers.get("origin")
        if origin and urlparse(origin).netloc!=req.headers.get("host"):
            return JSONResponse({"detail":"Origin mismatch."},status_code=403)
    response=await call_next(req)
    response.headers["X-Content-Type-Options"]="nosniff"
    response.headers["Referrer-Policy"]="same-origin"
    response.headers["X-Frame-Options"]="SAMEORIGIN"
    response.headers["Cache-Control"]="no-store" if req.url.path.startswith("/api") else "no-cache"
    return response

@app.exception_handler(ValueError)
async def invalid(_,e): return JSONResponse({"detail":str(e)},status_code=400)

@app.exception_handler(KeyError)
async def missing(_,e): return JSONResponse({"detail":"A required field is missing: "+str(e)},status_code=400)

@app.exception_handler(sqlite3.IntegrityError)
async def conflict(_,e): return JSONResponse({"detail":"This identifier, payment reference, mapping or allocation already exists, or references a missing record."},status_code=409)

def user(req:Request):
    token=req.cookies.get("fl_session","")
    with connect() as db:
        r=db.execute("SELECT p.* FROM session s JOIN account a ON a.id=s.account JOIN person p ON p.id=a.person WHERE s.token=? AND s.expires>?",(hashlib.sha256(token.encode()).hexdigest(),int(time.time()))).fetchone()
    if not r: raise HTTPException(401,"Please sign in to the workspace.")
    return dict(r)

def issue(db,account):
    key=secrets.token_urlsafe(36)
    db.execute("DELETE FROM session WHERE expires<=?",(int(time.time()),))
    insert(db,"session",token=hashlib.sha256(key.encode()).hexdigest(),account=account,expires=int(time.time())+43200)
    response=JSONResponse({"ok":True})
    response.set_cookie("fl_session",key,httponly=True,samesite="strict",max_age=43200,secure=os.environ.get("FIELDLEDGER_HTTPS")=="1")
    return response

@app.get("/api/session")
def session(req:Request):
    with connect() as db: setup=db.execute("SELECT count(*) FROM account").fetchone()[0]==0
    try: who=user(req)
    except HTTPException: who=None
    return dict(setup=setup,user=who)

@app.post("/api/setup")
def setup(p:dict,req:Request):
    require(req.client and req.client.host in {"127.0.0.1","::1","testclient"},"Create the first account on the local computer.")
    with transaction() as db:
        require(not db.execute("SELECT 1 FROM account").fetchone(),"The workspace already has an owner.")
        name=clean(p.get("name")); login=clean(p.get("login"),80)
        require(name and login,"Enter your name and login.")
        pid=insert(db,"person",name=name,role="Signatory",pcs=None,ulb="")
        aid=insert(db,"account",person=pid,login=login,password=password_hash(p.get("password","")))
        audit(db,pid,"Opened workspace","person",pid)
        return issue(db,aid)

@app.post("/api/login")
def login(p:dict):
    with transaction() as db:
        r=db.execute("SELECT * FROM account WHERE login=?",(clean(p.get("login")),)).fetchone()
        if not r or not check_password(p.get("password",""),r["password"]): raise HTTPException(401,"Login or password is incorrect.")
        return issue(db,r["id"])

@app.post("/api/logout")
def logout(req:Request):
    with transaction() as db: db.execute("DELETE FROM session WHERE token=?",(hashlib.sha256(req.cookies.get("fl_session","").encode()).hexdigest(),))
    res=JSONResponse({"ok":True}); res.delete_cookie("fl_session"); return res

def state(db,u):
    fin=u["role"] in FINANCE
    people=[p for p in rows(db,"SELECT * FROM person ORDER BY name") if fin or p["id"] in {u["id"],u["pcs"]} or p["pcs"]==u["id"]]
    claims=[c for c in rows(db,"SELECT * FROM claim ORDER BY id DESC") if visible(u,c)]
    for c in claims:
        c.update(balances(db,c["id"]))
        c["categories"]=[r[0] for r in db.execute("SELECT DISTINCT category FROM line WHERE claim=?",(c["id"],))]
    docs=rows(db,"SELECT id,name,owner,channel,received,status,error,json_extract(result,'$.kind') kind FROM document ORDER BY id DESC")
    ownids={p["id"] for p in people if p["id"]==u["id"] or p["pcs"]==u["id"]}
    if not fin:
        docs=[d for d in docs if d["owner"] in ownids]
    payments=[p for p in rows(db,"SELECT * FROM payment ORDER BY id DESC") if fin or p["person"] in ownids]
    for p in payments: p["unallocated"]=fmt(unused(db,p))
    maps=[m for m in rows(db,"SELECT * FROM mapping") if fin or m["person"] in ownids]
    bids={m["beneficiary"] for m in maps}
    beneficiaries=[b for b in rows(db,"SELECT id,name,bank,substr(account_no,-4) last_four,ifsc FROM beneficiary") if fin or b["id"] in bids]
    return dict(people=people,claims=claims,documents=docs,payments=payments,mappings=maps,beneficiaries=beneficiaries,rates=rows(db,"SELECT * FROM rate ORDER BY start DESC,category"),whatsapp=bool(os.environ.get("WA_TOKEN") and os.environ.get("WA_PHONE_ID") and os.environ.get("WA_APP_SECRET") and os.environ.get("WA_VERIFY_TOKEN")),model=os.environ.get("FIELDLEDGER_OLLAMA_MODEL",""))

@app.get("/api/state")
def getstate(u=Depends(user)):
    with connect() as db: return state(db,u)

@app.get("/api/claims/{cid}")
def claim(cid:int,u=Depends(user)):
    with connect() as db: return detail(db,u,cid)

@app.post("/api/claims/{cid}/action")
def action(cid:int,p:dict,u=Depends(user)):
    with transaction() as db: return dict(id=claim_action(db,u,cid,p))

@app.post("/api/records/{resource}")
def create(resource:str,p:dict,u=Depends(user)):
    funcs=dict(people=person_create,beneficiaries=beneficiary_create,mappings=verify_mapping,rates=rate_create,claims=create_claim,payments=record_payment,allocations=allocate)
    require(resource in funcs,"Unknown register.")
    with transaction() as db: return dict(id=funcs[resource](db,u,p))

@app.post("/api/upload")
async def upload(file:UploadFile=File(...),channel:str=Form("Web upload"),u=Depends(user)):
    require(channel in {"Web upload","WhatsApp export","House Scanify","Tracko-field"},"Unknown intake channel.")
    raw=await file.read(MAX_BYTES+1); require(len(raw)<=MAX_BYTES,"File exceeds 25 MB.")
    name=file.filename or "untitled"
    entries=[]
    if name.lower().endswith(".zip"):
        try:
            with safe_archive(raw) as z:
                files=[f for f in z.infolist() if not f.is_dir()]
                require(len(files)<=100,"Import at most 100 files per archive.")
                for f in files:
                    try:
                        require(f.file_size<=MAX_BYTES,"File exceeds 25 MB.")
                        with transaction() as db: ident,dupe=enqueue(db,f.filename,z.read(f),u["id"],channel)
                        entries.append(dict(name=f.filename,id=ident,duplicate=dupe))
                    except (ValueError,BadZipFile,RuntimeError) as e: entries.append(dict(name=f.filename,error=str(e)))
        except BadZipFile: raise ValueError("Unreadable ZIP archive.")
    else:
        with transaction() as db: ident,dupe=enqueue(db,name,raw,u["id"],channel)
        entries.append(dict(name=name,id=ident,duplicate=dupe))
    return dict(files=entries)

@app.get("/api/documents/{did}")
def doc(did:int,u=Depends(user)):
    with connect() as db: d=allow_doc(db,u,did)
    d["result"]=json.loads(d["result"]); d.pop("digest")
    return d

@app.get("/api/documents/{did}/original")
def original(did:int,u=Depends(user)):
    with connect() as db: d=allow_doc(db,u,did)
    inline=Path(d["name"]).suffix.lower() in {".png",".jpg",".jpeg",".webp",".pdf"}
    return FileResponse(DATA/"files"/d["digest"],filename=d["name"],media_type=mimetypes.guess_type(d["name"])[0] or "application/octet-stream",content_disposition_type="inline" if inline else "attachment")

@app.post("/api/documents/{did}/retry")
def retry(did:int,u=Depends(user)):
    with transaction() as db:
        d=allow_doc(db,u,did); require(d["status"]=="Needs attention","Only failed files can be retried.")
        db.execute("UPDATE document SET status='Queued',error='' WHERE id=?",(did,))
    return dict(ok=True)

@app.get("/api/export")
def export(kind:str="All",start:str="",end:str="",pcs:str="",person:str="",ulb:str="",stage:str="",search:str="",format:str="csv",u=Depends(user)):
    from openpyxl import Workbook
    finance(u)
    with connect() as db:
        s=state(db,u); names={x["id"]:x["name"] for x in s["people"]}
        bank=kind=="Bank sheet"
        if bank: sign(u)
        hdr=["Claim","Register","Employee","PCS","ULB","From","To","Description","Status","Claimed","Approved deductions","Allocated","Balance"]
        if bank: hdr+=["Beneficiary","Account number","IFSC","Bank"]
        data=[hdr]
        for c in s["claims"]:
            if kind not in {"All","Bank sheet",c["kind"]} or (start and c["end"]<start) or (end and c["start"]>end) or (pcs and str(c["pcs"])!=pcs) or (person and str(c["person"])!=person) or (ulb and ulb!=c["ulb"]) or (stage and stage!=c["stage"]): continue
            if search and search.casefold() not in " ".join(str(v) for v in (c["title"],c["ulb"],names.get(c["person"]),c["kind"],c["stage"])).casefold(): continue
            if bank and (c["stage"]!="Approved" or Decimal(c["balance"])<=0): continue
            r=[c["id"],c["kind"],names.get(c["person"]),names.get(c["pcs"]),c["ulb"],c["start"],c["end"],c["title"],c["stage"],c["gross"],c["deductions"],c["allocated"],c["balance"]]
            if bank:
                b=one(db,"SELECT * FROM beneficiary WHERE id=?",(c["beneficiary"],)); require(b["account_no"] and b["ifsc"],"An approved beneficiary is missing bank details.")
                r.extend([b["name"],b["account_no"],b["ifsc"],b["bank"]])
            data.append(["'"+v if isinstance(v,str) and v.lstrip().startswith(("=","+","-","@")) else v for v in r])
    if format=="xlsx":
        out=io.BytesIO(); wb=Workbook(); s=wb.active;s.title="Register"
        for r in data:s.append(r)
        s.freeze_panes="A2"; s.auto_filter.ref=s.dimensions; wb.save(out)
        raw=out.getvalue(); mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    else:
        out=io.StringIO(); csv.writer(out).writerows(data);raw=out.getvalue().encode("utf-8-sig");mime="text/csv";format="csv"
    return Response(raw,media_type=mime,headers={"Content-Disposition":f'attachment; filename="fieldledger-{kind.replace(" ","-")}.{format}"'})

@app.get("/api/health")
def health(): return {"status":"ok"}

@app.post("/api/compare")
def compare_sheets(p:dict,u=Depends(user)):
    with connect() as db: return compare(db,u,p)

@app.get("/api/whatsapp")
def verify(req:Request):
    q=req.query_params; token=os.environ.get("WA_VERIFY_TOKEN")
    if not token or q.get("hub.mode")!="subscribe" or not hmac.compare_digest(q.get("hub.verify_token",""),token): raise HTTPException(403)
    return Response(q.get("hub.challenge",""),media_type="text/plain")

@app.post("/api/whatsapp")
async def whatsapp(req:Request):
    secret=os.environ.get("WA_APP_SECRET"); token=os.environ.get("WA_TOKEN"); phone=os.environ.get("WA_PHONE_ID")
    if not all([secret,token,phone]): raise HTTPException(503,"WhatsApp account is not configured.")
    raw=await req.body(); expected="sha256="+hmac.new(secret.encode(),raw,hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected,req.headers.get("x-hub-signature-256","")): raise HTTPException(403)
    version=os.environ.get("WA_GRAPH_VERSION",""); require(version.startswith("v") and version[1:].replace(".","").isdigit(),"Configure the supported Meta Graph version.")
    payload=json.loads(raw)
    for entry in payload.get("entry",[]):
        for change in entry.get("changes",[]):
            v=change.get("value",{})
            if str(v.get("metadata",{}).get("phone_number_id"))!=phone: continue
            for msg in v.get("messages",[]):
                mid=msg["id"]; kind=msg.get("type")
                with connect() as db:
                    if db.execute("SELECT 1 FROM inbound WHERE message=?",(mid,)).fetchone(): continue
                    # Unmatched senders stay in the Accounts inbox until assigned.
                    owner=one(db,"SELECT id FROM person WHERE role='Signatory' ORDER BY id LIMIT 1")["id"]
                if kind=="text": name="WhatsApp message.txt"; content=msg["text"]["body"].encode()
                elif kind in {"image","document"}:
                    media=msg[kind]; media_id=media["id"]; require(str(media_id).isdigit(),"Invalid media identifier.")
                    async with httpx.AsyncClient(timeout=40,headers={"Authorization":"Bearer "+token}) as client:
                        meta=await client.get(f"https://graph.facebook.com/{version}/{media_id}");meta.raise_for_status()
                        info=meta.json(); url=urlparse(info["url"])
                        require(url.scheme=="https" and (url.hostname or "").endswith((".facebook.com",".fbcdn.net",".fbsbx.com")),"Unexpected media host.")
                        async with client.stream("GET",info["url"]) as response:
                            response.raise_for_status(); content=bytearray()
                            async for chunk in response.aiter_bytes():
                                content.extend(chunk);require(len(content)<=MAX_BYTES,"Incoming media exceeds limit.")
                        name=media.get("filename") or media_id+(mimetypes.guess_extension(info.get("mime_type","")) or ".jpg")
                else: continue
                with transaction() as db:
                    if db.execute("SELECT 1 FROM inbound WHERE message=?",(mid,)).fetchone(): continue
                    did,_=enqueue(db,name,bytes(content),owner,"WhatsApp Business")
                    insert(db,"inbound",message=mid,document=did)
                    audit(db,owner,"Received business message","document",did,"Sender "+clean(msg.get("from")))
    return {"ok":True}

@app.get("/")
def index(): return FileResponse(BASE/"static"/"index.html")

app.mount("/static",StaticFiles(directory=BASE/"static"),name="static")

