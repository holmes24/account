import React,{useState} from 'react';
import {Download,FileText} from 'lucide-react';
import {api,Modal} from './lib';
import {DataTable,Pill,useLoad,Section,Note,ErrorText,Busy,Reload,L,ddmmyyyy,inr,stamp} from './workbench';

// ---------------- Rate master ----------------
export function RateMaster({user}:any){
 const [data,err,load]=useLoad<any>('policies');const [open,O]=useState<any>(null),[form,F]=useState<any>({code:'petrol_per_km',params:'{"rate": ""}',source_note:'',effective_from:''});
 const sign=user?.role==='Signatory';
 if(err)return <ErrorText e={err}/>;if(!data)return <p className="muted">Loading…</p>;
 const describe=(p:any)=>{const x=p.params;switch(p.code){case 'petrol_per_km':case 'car_per_km':return `₹${x.rate} per verified km`;case 'auto_band_chart':return `${x.bands.length} bands, ₹${x.bands[0].amount}–₹${x.bands[x.bands.length-1].amount}, up to ${x.bands[x.bands.length-1].max} km`;case 'water_bottle':return `₹${x.rate} × ${x.per_day} per day`;case 'water_can':return `₹${x.min_rate}–₹${x.max_rate} per can`;case 'room_accessory':return `${x.items.length} items`;case 'fooding_daily_rate':return 'Daily: ₹'+x.rates.join(', ₹');case 'weekly_meal_rates':return `B ₹${x.breakfast} · L ₹${x.lunch} · D ₹${x.dinner}`;default:return JSON.stringify(x)}};
 return <div className="wb-grid"><Section title="Rate and policy master" sub="Policies from the supplied SOP and charts are loaded as Pending confirmation. A Signatory confirms each with an effective date before it is used. Older policies stay on record for earlier dates."
  actions={<><Busy cls="soft" label="Load reference policies from supplied documents" run={async()=>{await api('policies',{load_reference:true});load()}}/><Reload load={load}/></>}>
  <DataTable rows={data.policies} onRow={r=>O(r)} cols={[{key:'label',label:'Policy'},{key:'params',label:'Rule',render:describe},{key:'effective_from',label:'Effective from',date:true},{key:'effective_to',label:'Until',date:true},{key:'status',label:'Status',render:r=><><Pill v={r.status}/>{r.requires_authorization?<small className="block warn">needs special authorization per case</small>:null}</>},{key:'source_note',label:'Source'},{key:'confirmed_name',label:'Decided by'}]}/>
  <Note>Rate cards under Workspace setup → Rate cards remain available for other categories. Expense verification uses these confirmed policies.</Note>
 </Section>
 <Section title="Propose a new or revised policy"><div className="fields four"><L label="Type"><select value={form.code} onChange={e=>F({...form,code:e.target.value,params:{petrol_per_km:'{"rate": ""}',car_per_km:'{"rate": ""}',water_bottle:'{"rate": "", "per_day": 1}',water_can:'{"min_rate": "", "max_rate": ""}',fooding_daily_rate:'{"rates": [""]}',weekly_meal_rates:'{"breakfast": "", "lunch": "", "dinner": ""}',room_accessory:'{"items": [{"item": "", "max_rate": "", "max_units": 1}]}',auto_band_chart:'{"bands": [{"min": "0.00", "max": "1.50", "amount": ""}], "max_decimals": 2}'}[e.target.value]})}>{Object.entries(data.codes).map(([k,v]:any)=><option key={k} value={k}>{v}</option>)}</select></L>
  <L label="Proposed effective from"><input type="date" value={form.effective_from} onChange={e=>F({...form,effective_from:e.target.value})}/></L>
  <L label="Approved source (memo, chart, SOP section)" wide><input value={form.source_note} onChange={e=>F({...form,source_note:e.target.value})}/></L>
  <L label="Parameters (amounts as text)" wide><textarea rows={3} value={form.params} onChange={e=>F({...form,params:e.target.value})}/></L></div>
  <Busy label="Propose policy" run={async()=>{await api('policies',{...form,params:JSON.parse(form.params)});load()}}/></Section>
 {open&&<Modal title={open.label} sub={open.status} onClose={()=>O(null)} wide><div className="pad"><pre className="json">{JSON.stringify(open.params,null,2)}</pre><p className="muted">{open.source_note}</p>
  {sign&&open.status==='Pending confirmation'&&<Decide p={open} done={()=>{O(null);load()}}/>}
  {sign&&open.status==='Confirmed'&&<Decide p={open} retire done={()=>{O(null);load()}}/>}
  {!sign&&<Note>Only a Signatory can confirm, reject or retire a policy.</Note>}</div></Modal>}
 </div>
}
function Decide({p,retire=false,done}:any){const [d,D]=useState(retire?'':(p.effective_from||'')),[n,N]=useState('');return <div className="fields four"><L label={retire?'Last effective date':'Effective from'}><input type="date" value={d} onChange={e=>D(e.target.value)}/></L><L label="Approval reference / reason" wide><input value={n} onChange={e=>N(e.target.value)}/></L>
 <div className="row gap">{retire?<Busy label="Retire" run={async()=>{await api('policies/'+p.id,{decision:'Retire',effective_to:d,note:n});done()}}/>:<><Busy label="Confirm policy" run={async()=>{await api('policies/'+p.id,{decision:'Confirm',effective_from:d,note:n});done()}}/><Busy cls="soft" label="Reject" run={async()=>{await api('policies/'+p.id,{decision:'Reject',note:n});done()}}/></>}</div></div>}

// ---------------- Audit log ----------------
export function AuditLog(){
 const [q,Q]=useState({entity:'',start:'',end:'',search:''});const [data,err,load]=useLoad<any[]>('audit?'+new URLSearchParams(q),[JSON.stringify(q)]);
 return <Section title="Audit log" sub="Every financial action is recorded with the person and time. Entries cannot be edited." actions={<a className="soft small" href={'/api/reports/audit-exceptions?format=xlsx&start='+q.start+'&end='+q.end}><Download size={14}/>Exceptions to Excel</a>}>
  <div className="fields four"><L label="Record type"><select value={q.entity} onChange={e=>Q({...q,entity:e.target.value})}><option value="">All</option>{['claim','payment','document','person','rate','policy','batch','wage_comparison','wage_approval_sheet','fooding_roster','scanify_job','scanify_snapshot','scanify_identity','scanify_mapping','scanify_ulb','integration'].map(x=><option key={x}>{x}</option>)}</select></L>
  <L label="From"><input type="date" value={q.start} onChange={e=>Q({...q,start:e.target.value})}/></L><L label="To"><input type="date" value={q.end} onChange={e=>Q({...q,end:e.target.value})}/></L><L label="Contains"><input value={q.search} onChange={e=>Q({...q,search:e.target.value})}/></L></div>
  <ErrorText e={err}/><DataTable search={false} rows={data||[]} cols={[{key:'time',label:'Time',render:r=>stamp(r.time)},{key:'actor',label:'By'},{key:'event',label:'Action'},{key:'entity',label:'Record',render:r=>`${r.entity} ${r.entity_id??''}`},{key:'detail',label:'Detail'}]}/></Section>
}

// ---------------- Report centre ----------------
const reportNames:any={'ulb-wage-summary':'ULB-wise wage summary','employee-wage-report':'Employee-wise wage report','field-vs-scanify':'Field versus Scanify comparison','fe-work-summary':'FE work summary','fe-wage-register':'FE wage register','expense-register':'Expense register','category-expense-summary':'Category-wise expense summary','deduction-report':'Deduction report','fooding-roster-report':'Weekly fooding roster','advance-register':'Advance request and issue register','outstanding-advances':'Outstanding advances','payment-register':'Actual payment register','allocation-report':'Payment allocation report','outstanding-payables':'Outstanding payable report','audit-exceptions':'Audit and exception report'};
const groups:any={Wages:['ulb-wage-summary','employee-wage-report','field-vs-scanify','fe-work-summary','fe-wage-register'],Expenses:['expense-register','category-expense-summary','deduction-report'],Fooding:['fooding-roster-report'],Advances:['advance-register','outstanding-advances'],Payments:['payment-register','allocation-report','outstanding-payables'],Audit:['audit-exceptions']};
export function ReportCenter({s}:any){
 const [name,N]=useState('ulb-wage-summary'),[f,F]=useState({ulb:'',person:'',pcs:'',start:'',end:'',status:''});
 const qs=new URLSearchParams(f).toString();const [data,err]=useLoad<any>(`reports/${name}?format=json&${qs}`,[name,qs]);
 const ulbs=[...new Set([...(s.people||[]).map(p=>p.ulb),...(s.claims||[]).map(c=>c.ulb)].filter(Boolean))];
 return <div className="wb-grid"><Section title="Report centre" sub="Reports reflect saved data and recorded approval and payment status. An exported document is never marked paid unless a payment is recorded.">
  <div className="reportnav">{Object.entries(groups).map(([g,xs]:any)=><div key={g}><small>{g}</small>{xs.map(x=><button key={x} className={name===x?'active':''} onClick={()=>N(x)}>{reportNames[x]}</button>)}</div>)}</div>
  <div className="fields six"><L label="ULB"><select value={f.ulb} onChange={e=>F({...f,ulb:e.target.value})}><option value="">All</option>{ulbs.map(x=><option key={x}>{x}</option>)}</select></L>
  <L label="Employee"><select value={f.person} onChange={e=>F({...f,person:e.target.value})}><option value="">All</option>{(s.people||[]).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></L>
  <L label="Coordinator"><select value={f.pcs} onChange={e=>F({...f,pcs:e.target.value})}><option value="">All</option>{(s.people||[]).filter(p=>p.role==='PCS').map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></L>
  <L label="From"><input type="date" value={f.start} onChange={e=>F({...f,start:e.target.value})}/></L><L label="To"><input type="date" value={f.end} onChange={e=>F({...f,end:e.target.value})}/></L>
  <L label="Status"><input value={f.status} onChange={e=>F({...f,status:e.target.value})} placeholder="e.g. Approved"/></L></div>
 </Section>
 <Section title={data?.title||reportNames[name]} actions={<><a className="soft small" href={`/api/reports/${name}?format=xlsx&${qs}`}><Download size={14}/>Excel</a><a className="soft small" href={`/api/reports/${name}?format=pdf&${qs}`}><FileText size={14}/>PDF</a></>}>
  <ErrorText e={err}/>{data&&<DataTable rows={data.rows.map((r,i)=>Object.fromEntries([['id',i],...r.map((v,j)=>[String(j),v])]))} cols={data.headers.map((h,j)=>({key:String(j),label:h,render:(r:any)=>{const v=r[String(j)];if(/date|from|to|issued|due|time/i.test(h)&&/^\d{4}-\d{2}-\d{2}/.test(String(v??'')))return stamp(v);if(/wage|amount|claimed|approved|deduct|payable|outstanding|allocated|paid|balance|hold|rate|total|₹/i.test(h)&&!/plate|count|workers|status|by$/i.test(h)&&v!==null&&v!==''&&!isNaN(Number(v)))return inr(v);return v??'—'}}))}/>}</Section></div>
}

// ---------------- Registers ----------------
export function AdvanceRegister(){
 const [data,err,load]=useLoad<any>('registers/advances');
 if(err)return <ErrorText e={err}/>;if(!data)return <p className="muted">Loading…</p>;
 return <div className="wb-grid"><div className="summary4"><div><small>Advances issued</small><b>{inr(data.totals.issued)}</b></div><div><small>Outstanding (not yet settled)</small><b>{inr(data.totals.outstanding)}</b></div><div><small>Overdue expense submissions</small><b className={data.totals.overdue?'warn':''}>{data.totals.overdue}</b></div><div><small>Salary deductions</small><b>Never automatic</b></div></div>
 <Section title="Issued advances" sub="An advance exists only once an actual payment is recorded. Expenses are due seven days after issue." actions={<Reload load={load}/>}>
  <DataTable rows={data.advances} cols={[{key:'ref',label:'Reference'},{key:'employee',label:'Employee'},{key:'ulb',label:'ULB'},{key:'issued',label:'Issued',date:true},{key:'amount',label:'Amount',money:true},{key:'settled',label:'Settled',money:true},{key:'outstanding',label:'Outstanding',money:true},{key:'due',label:'Expenses due',date:true},{key:'expense_submitted',label:'Expenses submitted',date:true},{key:'status',label:'Status',render:r=><Pill v={r.status}/>}]}/></Section>
 <Section title="Advance requests" sub="Recording or approving a request does not issue money.">
  <DataTable rows={data.requests} cols={[{key:'claim',label:'Request',render:r=>'FL-'+String(r.claim).padStart(5,'0')},{key:'employee',label:'Employee'},{key:'ulb',label:'ULB'},{key:'title',label:'Purpose'},{key:'requested',label:'Requested',money:true},{key:'approved',label:'Approved',money:true},{key:'stage',label:'Status',render:r=><Pill v={r.stage}/>},{key:'issued_ref',label:'Issued by payment',render:r=>r.issued_ref?`${r.issued_ref} · ${ddmmyyyy(r.issued_on)}`:'Not issued'}]}/></Section></div>
}

export function Reconciliation(){
 const [pays,e1,l1]=useLoad<any[]>('registers/payments');const [due,e2]=useLoad<any[]>('registers/payables');
 return <div className="wb-grid"><Section title="Actual payments and allocation" sub="Each company payment is matched to approved claims. Employee-paid QR screenshots are evidence only and never settle a claim." actions={<Reload load={l1}/>}>
  <ErrorText e={e1}/><DataTable rows={pays||[]} cols={[{key:'date',label:'Date',date:true},{key:'ref',label:'Reference'},{key:'type',label:'Mode'},{key:'employee',label:'Payee'},{key:'ulb',label:'ULB'},{key:'amount',label:'Amount',money:true},{key:'allocated',label:'Allocated',money:true},{key:'unallocated',label:'Unallocated',money:true},{key:'status',label:'Allocation status',render:r=><Pill v={r.status}/>},{key:'recorded_by',label:'Recorded by'}]}/></Section>
 <Section title="Outstanding payables" sub="Claimed, approved deductions, hold, advance adjustment, company payments and the remaining balance are kept separate.">
  <ErrorText e={e2}/><DataTable rows={due||[]} cols={[{key:'claim',label:'Claim',render:r=>'FL-'+String(r.claim).padStart(5,'0')},{key:'kind',label:'Register'},{key:'employee',label:'Employee'},{key:'ulb',label:'ULB'},{key:'claimed',label:'Claimed',money:true},{key:'approved_deductions',label:'Approved deductions',money:true},{key:'hold',label:'Hold',money:true},{key:'advance_adjusted',label:'Advance adjusted',money:true},{key:'company_paid',label:'Company paid',money:true},{key:'remaining',label:'Remaining payable',money:true},{key:'recoverable',label:'Recoverable',money:true}]}/></Section></div>
}

// ---------------- Dashboard metrics ----------------
export function DashboardMetrics({go,range}:any){
 const [ulb,U]=useState('');const [d,err]=useLoad<any>(`dashboard?start=${range.from||''}&end=${range.to||''}&ulb=${encodeURIComponent(ulb)}`,[range.from,range.to,ulb]);
 if(err)return null;if(!d)return <p className="muted">Loading metrics…</p>;
 const target:any={documents:'Document inbox',unverified_expenses:'Expenses',pending_wage:'Wage comparison',pending_pcs:'Approvals',pending_sign:'Approvals',approved_payable:'Reconciliation',paid:'Reconciliation',advances:'Advances',overdue:'Advances',unallocated:'Reconciliation',sync_failures:'Integrations'};
 return <section className="panel wb-section"><header className="wb-head"><div><h2>Accounts workload</h2><p className="muted">{d.note}</p></div><input placeholder="Filter by ULB" value={ulb} onChange={e=>U(e.target.value)} aria-label="ULB filter"/></header>
 <div className="kpis">{d.metrics.map(m=><button key={m.key} className={'kpi '+(m.kind==='money'?'money':'')+(Number(m.value)>0&&['overdue','sync_failures'].includes(m.key)?' alert':'')} onClick={()=>go(target[m.key])}><small>{m.label}</small><b>{m.kind==='money'?inr(m.value):m.value}</b>{m.amount&&<span>{inr(m.amount)}</span>}</button>)}</div>
 <div className="split2"><div><h3>Exceptions requiring attention</h3>{d.exceptions.length?<ul className="exlist">{d.exceptions.map((x,i)=><li key={i}><Pill v={x.kind}/> {x.text}</li>)}</ul>:<p className="muted">No exceptions.</p>}
  <h3 className="mt">Weekly payments recorded</h3>{d.weekly_payments.length?<div className="bars">{d.weekly_payments.map(w=><div key={w.week} title={inr(w.amount)}><i style={{height:Math.max(4,Math.round(Number(w.amount)/Math.max(...d.weekly_payments.map(x=>Number(x.amount)))*70))+'px'}}/><small>{ddmmyyyy(w.week).slice(0,5)}</small></div>)}</div>:<p className="muted">No payments recorded.</p>}</div>
  <div><h3>Recent activity</h3><ul className="activity">{d.recent.map((a,i)=><li key={i}><b>{a.event}</b><small>{a.name||'System'} · {a.entity} {a.entity_id??''} · {stamp(a.time)}</small></li>)}</ul></div></div></section>
}

// ---------------- Expense policy check ----------------
export function PolicyCheck({c,close,updated}:any){
 const [data,err,load]=useLoad<any>(`claims/${c.id}/policy-check`,[c.id]);const [doc,D]=useState('');
 return <Modal title="Expense verification" sub={`FL-${String(c.id).padStart(5,'0')} · ${c.title}`} onClose={close} wide><div className="pad">
  <ErrorText e={err}/>{data&&<><div className="summary4"><div><small>Claimed</small><b>{inr(data.summary.claimed)}</b></div><div><small>Policy shortfall (would be proposed)</small><b>{inr(data.summary.policy_deductions)}</b></div><div><small>Proposed (awaiting Signatory)</small><b>{inr(data.summary.proposed_pending)}</b></div><div><small>Approved deductions</small><b>{inr(data.summary.approved_deductions)}</b></div><div><small>Advance adjusted</small><b>{inr(data.summary.advances)}</b></div><div><small>Company payments</small><b>{inr(data.summary.company_payments)}</b></div><div><small>Hold</small><b>{inr(data.summary.hold)}</b></div><div><small>Remaining balance</small><b>{inr(data.summary.balance)}</b></div></div>
  <div className="dt-wrap"><table className="dt"><thead><tr><th>Date</th><th>Category</th><th>Rule</th><th className="num">Claimed</th><th className="num">Eligible</th><th className="num">Proposed deduction</th><th>Explanation and issues</th></tr></thead><tbody>{data.lines.map(l=><tr key={l.line}><td>{ddmmyyyy(l.date)}</td><td>{l.category}<small className="block">{l.description}</small></td><td>{l.rule_label}{l.manual_review&&<small className="block warn">Manual review</small>}</td><td className="num">{inr(l.claimed)}</td><td className="num">{inr(l.eligible)}</td><td className={'num '+(Number(l.proposed_deduction)>0?'diff':'')}>{inr(l.proposed_deduction)}{l.existing_deductions.map(d=><small key={d.id} className="block">{d.status} {inr(d.amount)}</small>)}</td><td>{l.explanation.map((e,i)=><small key={i} className="block">{e}</small>)}{l.issues.map((e,i)=><small key={'i'+i} className="block warn">{e}</small>)}</td></tr>)}</tbody></table></div>
  <Note>Eligible amounts use only Signatory-confirmed, dated policies. Proposing deductions does not reduce the balance; a Signatory approves or declines each one in the claim.</Note>
  {['Submitted','Verified','On hold'].includes(data.stage)&&<div className="row gap"><select value={doc} onChange={e=>D(e.target.value)} aria-label="Verification evidence"><option value="">Verification evidence (e.g. Tracko-field report)…</option>{c.evidence.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select>
   <Busy label="Propose policy deductions" disabled={!doc} run={async()=>{await api(`claims/${c.id}/policy-deductions`,{version:data.version,source:Number(doc)});await load();updated&&updated()}}/></div>}</>}
 </div></Modal>
}

// ---------------- Document intake review ----------------
export function DocumentReview({id,people}:any){
 const [r,err,load]=useLoad<any>(`documents/${id}/review`,[id]);const [f,F]=useState<any>(null),[vals,V]=useState('');
 if(err)return <ErrorText e={err}/>;if(!r)return null;
 const m=f||{...r.meta,person:r.meta.person||''};
 const save=(action:string)=>async()=>{let values=r.meta.values;if(vals.trim()){values=Object.fromEntries(vals.split('\n').filter(x=>x.includes('=')).map(x=>[x.split('=')[0].trim(),x.split('=').slice(1).join('=').trim()]))}await api(`documents/${id}/review`,{...m,person:m.person?Number(m.person):null,values,action});F(null);V('');load()};
 return <div className="docreview"><div className="row spread"><h3>Intake details</h3><span className="row gap"><Pill v={r.meta.status}/><span className={'conf '+r.confidence.toLowerCase()}>Extraction confidence: {r.confidence}</span></span></div>
  <p className="muted small">{r.confidence_note} OCR and extracted values are suggestions, never approved financial records.</p>
  {r.duplicates.length>0&&<Note kind="warn">The same file was also received as document {r.duplicates.map(d=>'#'+d.id+(d.owner?' from '+d.owner:'')).join(', ')}.</Note>}
  {r.warnings.map((w,i)=><Note key={i} kind="warn">{w}</Note>)}
  <div className="fields four"><L label="Sender"><input value={m.sender||''} onChange={e=>F({...m,sender:e.target.value})} disabled={r.meta.status==='Verified'}/></L>
  <L label="Received (date and time)"><input type="datetime-local" value={m.received_at||''} onChange={e=>F({...m,received_at:e.target.value})} disabled={r.meta.status==='Verified'}/></L>
  <L label="Source channel"><select value={m.source_channel||''} onChange={e=>F({...m,source_channel:e.target.value})} disabled={r.meta.status==='Verified'}><option value="">Select…</option>{r.channels.map(x=><option key={x}>{x}</option>)}</select></L>
  <L label="Document type"><select value={m.doc_type||''} onChange={e=>F({...m,doc_type:e.target.value})} disabled={r.meta.status==='Verified'}><option value="">Select…</option>{r.doc_types.map(x=><option key={x}>{x}</option>)}</select></L>
  <L label="ULB"><input value={m.ulb||''} onChange={e=>F({...m,ulb:e.target.value})} disabled={r.meta.status==='Verified'}/></L>
  <L label="Employee"><select value={m.person||''} onChange={e=>F({...m,person:e.target.value})} disabled={r.meta.status==='Verified'}><option value="">Not identified</option>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></L>
  <L label="Period from"><input type="date" value={m.period_from||''} onChange={e=>F({...m,period_from:e.target.value})} disabled={r.meta.status==='Verified'}/></L>
  <L label="Period to"><input type="date" value={m.period_to||''} onChange={e=>F({...m,period_to:e.target.value})} disabled={r.meta.status==='Verified'}/></L>
  <L label="Checked values (one per line: name = value)" wide><textarea rows={3} placeholder={Object.entries(r.meta.values||{}).map(([k,v])=>`${k} = ${v}`).join('\n')||'total = 3328'} value={vals} onChange={e=>V(e.target.value)} disabled={r.meta.status==='Verified'}/></L></div>
  {r.meta.status!=='Verified'?<div className="row gap"><Busy cls="soft" label="Save details" run={save('Save')}/><Busy label="Mark verified by me" run={save('Verify')}/></div>:<Busy cls="soft" label="Reopen for correction" run={async()=>{const note=prompt('Reason for reopening');if(note){await api(`documents/${id}/review`,{action:'Reopen',note});load()}}}/>}
  {r.history.length>0&&<details><summary>Correction history ({r.history.length})</summary><ul className="activity">{r.history.map((h,i)=><li key={i}><b>{h.field}</b><small>{String(h.old??'—')} → {String(h.new??'—')} · {h.name} · {stamp(h.time)}</small></li>)}</ul></details>}
 </div>
}
