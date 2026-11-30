import React,{useEffect,useState} from 'react';
import {Plus,Trash2,Download,FileText,ArrowLeft} from 'lucide-react';
import {api} from './lib';
import {DataTable,Pill,useLoad,Section,Note,ErrorText,Busy,Reload,L,ddmmyyyy,inr,stamp} from './workbench';

const CATS=['h','s','l','d','m'];
const blankLine=()=>({label:'',role:'Worker',basis:'Per plate',qr_emp_id:'',actual_staff:'',field:{h:'',s:'',l:'',d:'',m:''},accounts:{h:'',s:'',l:'',d:'',m:''},days:'',rate_source:'',field_rate:'',field_amount:'',remarks:'',payees:[{name:'',rate:'',person:''}]});

export function WageComparisons({s,user,seed,clearSeed}:any){
 const [open,O]=useState<any>(seed?{new:true,seed}:null);
 useEffect(()=>{if(seed){O({new:true,seed});clearSeed&&clearSeed()}},[seed]);
 const [status,St]=useState('');const [list,,load]=useLoad<any[]>('wage-comparisons?status='+status,[status,open]);
 if(open?.new||open?.edit)return <Editor s={s} seed={open.seed} existing={open.edit} done={(id?:number)=>O(id?{id}:null)}/>;
 if(open?.id)return <Detail id={open.id} user={user} back={()=>O(null)} edit={(c:any)=>O({edit:c})} openId={(id:number)=>O({id})}/>;
 return <Section title="Wage comparisons" sub="Field supervisor counts against a Scanify snapshot or the Accounts workbook, category by category. Saving or approving does not create a claim or a payment."
  actions={<><select value={status} onChange={e=>St(e.target.value)} aria-label="Status"><option value="">All statuses</option>{['Draft','Submitted','Coordinator confirmed','Approved','Rejected','Revised'].map(x=><option key={x}>{x}</option>)}</select><Reload load={load}/><button className="primary" onClick={()=>O({new:true})}><Plus size={15}/>New comparison</button></>}>
  <DataTable rows={list||[]} onRow={r=>O({id:r.id})} cols={[{key:'id',label:'Ref',render:r=>'WC-'+String(r.id).padStart(5,'0')},{key:'ulb',label:'ULB'},{key:'period_from',label:'From',date:true},{key:'period_to',label:'To',date:true},{key:'wage_type',label:'Type'},{key:'accounts_source',label:'Accounts source',render:r=>r.accounts_source+(r.snapshot?' #'+r.snapshot:'')},{key:'unique_plates',label:'Unique plates',num:true},{key:'workers',label:'Workers',num:true},{key:'total',label:'Proposed wages',money:true},{key:'blocking',label:'Issues',num:true,cls:r=>r.blocking?'warn':''},{key:'status',label:'Status',render:r=><Pill v={r.status}/>}]}/>
 </Section>
}

function Editor({s,seed,existing,done}:any){
 const init=existing?{ulb:existing.ulb,app_id:existing.app_id||'',period_from:existing.period_from,period_to:existing.period_to,wage_type:existing.wage_type,snapshot:existing.snapshot||'',accounts_doc:existing.accounts_doc||'',field_doc:existing.field_doc||'',pcs:existing.pcs||'',note:existing.note||'',
  lines:existing.lines.map(l=>({label:l.label,role:l.role,basis:l.basis,qr_emp_id:l.qr_emp_id??'',actual_staff:l.actual_staff,book_ref:l.book_ref,field:Object.fromEntries(CATS.map(c=>[c,l['field_'+c]??''])),accounts:Object.fromEntries(CATS.map(c=>[c,existing.snapshot?'':(l['acct_'+c]??'')])),days:l.days||'',rate_source:l.rate_source,field_rate:l.field_rate||'',field_amount:l.field_amount||'',remarks:l.remarks,payees:l.payees.map(p=>({name:p.name,rate:p.rate,person:p.person||'',beneficiary:p.beneficiary||''}))}))}
  :{ulb:seed?.ulb_name||'',app_id:seed?.app_id||'',period_from:seed?.from_date||'',period_to:seed?.to_date||'',wage_type:'Regular wages',snapshot:seed?.id||'',accounts_doc:'',field_doc:'',pcs:'',note:'',lines:[blankLine()]};
 const [f,F]=useState<any>(init),[preview,P]=useState<any>(null),[err,E]=useState('');
 const [snaps]=useLoad<any[]>(f.app_id?'scanify/snapshots?kind=property_counts&app_id='+f.app_id:null,[f.app_id]);
 const [snap]=useLoad<any>(f.snapshot?'scanify/snapshots/'+f.snapshot:null,[f.snapshot]);
 const [ulbs]=useLoad<any[]>('scanify/ulbs?relevant=',[]);
 const people=(s.people||[]).filter(p=>!['Accounts','Signatory','Auditor'].includes(p.role));
 const docs=s.documents||[];
 const set=(i,patch)=>F({...f,lines:f.lines.map((l,j)=>j===i?{...l,...patch}:l)});
 const body=()=>({...f,snapshot:f.snapshot?Number(f.snapshot):null,accounts_doc:f.accounts_doc?Number(f.accounts_doc):null,field_doc:f.field_doc?Number(f.field_doc):null,pcs:f.pcs?Number(f.pcs):null,
  lines:f.lines.map(l=>({...l,qr_emp_id:l.qr_emp_id===''?null:Number(l.qr_emp_id),field:Object.fromEntries(CATS.map(c=>[c,l.field[c]===''?null:l.field[c]])),accounts:Object.fromEntries(CATS.map(c=>[c,l.accounts[c]===''?null:l.accounts[c]])),
   payees:l.payees.map(p=>({...p,person:p.person?Number(p.person):null,beneficiary:p.beneficiary?Number(p.beneficiary):null}))}))});
 const runPreview=async()=>{E('');try{P(await api('wage-comparisons/preview',body()))}catch(x:any){E(x.message);P(null)}};
 const usingSnap=!!f.snapshot;
 return <div className="wb-grid"><Section title={existing?`Edit draft WC-${String(existing.id).padStart(5,'0')}`:'New wage comparison'} sub="Steps: select ULB and period · attach the field sheet · choose the Scanify snapshot or Accounts workbook · enter field counts · confirm identities · apply Accounts rates · review differences · save."
  actions={<button className="soft" onClick={()=>done(existing?.id)}><ArrowLeft size={15}/>Back</button>}>
  <div className="fields four">
   <L label="Scanify ULB (for snapshots)"><select value={f.app_id} onChange={e=>{const u=(ulbs||[]).find(x=>x.app_id===e.target.value);F({...f,app_id:e.target.value,ulb:f.ulb||u?.local_ulb||u?.name||'',snapshot:''})}}><option value="">None (manual Accounts counts)</option>{(ulbs||[]).map(u=><option key={u.app_id} value={u.app_id}>{u.relevant?'★ ':''}{u.name} · {u.app_id}</option>)}</select></L>
   <L label="ULB name on the sheet"><input value={f.ulb} onChange={e=>F({...f,ulb:e.target.value})}/></L>
   <L label="Work period from"><input type="date" value={f.period_from} onChange={e=>F({...f,period_from:e.target.value})}/></L>
   <L label="Work period to"><input type="date" value={f.period_to} onChange={e=>F({...f,period_to:e.target.value})}/></L>
   <L label="Wage type"><select value={f.wage_type} onChange={e=>F({...f,wage_type:e.target.value})}>{['Regular wages','FE wages','Scanning'].map(x=><option key={x}>{x}</option>)}</select></L>
   <L label="Accounts source: Scanify snapshot"><select value={f.snapshot} onChange={e=>F({...f,snapshot:e.target.value})} disabled={!f.app_id}><option value="">{f.app_id?'Select snapshot…':'Choose a Scanify ULB first'}</option>{(snaps||[]).map(x=><option key={x.id} value={x.id}>#{x.id} · {ddmmyyyy(x.from_date)}–{ddmmyyyy(x.to_date)} · {x.source} · {x.status}</option>)}</select></L>
   <L label="Accounts workbook (if no snapshot)"><select value={f.accounts_doc} onChange={e=>F({...f,accounts_doc:e.target.value})}><option value="">None</option>{docs.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></L>
   <L label="Field supervisor sheet"><select value={f.field_doc} onChange={e=>F({...f,field_doc:e.target.value})}><option value="">Not attached</option>{docs.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></L>
   <L label="Coordinator confirmation"><select value={f.pcs} onChange={e=>F({...f,pcs:e.target.value})}><option value="">Not required</option>{(s.people||[]).filter(p=>p.role==='PCS').map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></L>
  </div>
  {usingSnap&&snap&&<Note>Snapshot #{snap.id}: {snap.records?.length} employees · mapping {Object.entries(snap.mapping||{}).map(([k,v]:any)=>`${k}=${v?v.join('+'):'unmapped'}`).join(' · ')}</Note>}
 </Section>
 <Section title="Workers and teams" sub="Enter each worker or team once. A team's plates count once in the unique total; each payee gets their own Accounts rate and is rounded half-up separately." actions={<button className="soft" onClick={()=>F({...f,lines:[...f.lines,blankLine()]})}><Plus size={14}/>Add row</button>}>
  {f.lines.map((l,i)=><div className="wcline" key={i}>
   <div className="fields six">
    <L label="Worker / team (as on field sheet)"><input value={l.label} onChange={e=>set(i,{label:e.target.value})}/></L>
    <L label="Type"><select value={l.role} onChange={e=>set(i,{role:e.target.value})}>{['Worker','Team','Contractor','Photographer','Local supervisor','FE','Scanning','Other'].map(x=><option key={x}>{x}</option>)}</select></L>
    <L label="Pay basis"><select value={l.basis} onChange={e=>set(i,{basis:e.target.value})}>{['Per plate','Per day','Fixed amount'].map(x=><option key={x}>{x}</option>)}</select></L>
    <L label="Scanify ID">{usingSnap&&snap?<select value={l.qr_emp_id} onChange={e=>{const r=snap.records.find(x=>String(x.qr_emp_id)===e.target.value);set(i,{qr_emp_id:e.target.value,label:l.label||r?.emp_name||''})}}><option value="">Select…</option>{snap.records.map(r=><option key={r.id} value={r.qr_emp_id}>{r.emp_name} · {r.qr_emp_id}</option>)}</select>:<input value={l.qr_emp_id} onChange={e=>set(i,{qr_emp_id:e.target.value.replace(/\D/g,'')})}/>}</L>
    <L label="Actual working staff"><input value={l.actual_staff} onChange={e=>set(i,{actual_staff:e.target.value})} placeholder="If different from Scanify name"/></L>
    {l.basis==='Per day'&&<L label="Approved days"><input value={l.days} onChange={e=>set(i,{days:e.target.value})} inputMode="decimal"/></L>}
   </div>
   <table className="dt counts"><thead><tr><th></th>{CATS.map(c=><th key={c}>{c.toUpperCase()}</th>)}</tr></thead><tbody>
    <tr><th>Field sheet</th>{CATS.map(c=><td key={c}><input inputMode="numeric" value={l.field[c]} onChange={e=>set(i,{field:{...l.field,[c]:e.target.value.replace(/\D/g,'')}})} aria-label={'Field '+c}/></td>)}</tr>
    {!usingSnap&&<tr><th>Accounts workbook</th>{CATS.map(c=><td key={c}><input inputMode="numeric" value={l.accounts[c]} onChange={e=>set(i,{accounts:{...l.accounts,[c]:e.target.value.replace(/\D/g,'')}})} aria-label={'Accounts '+c}/></td>)}</tr>}
   </tbody></table>
   <div className="fields six"><L label="Approved Accounts rate source"><input value={l.rate_source} onChange={e=>set(i,{rate_source:e.target.value})} placeholder="Rate card / approval ref"/></L>
    <L label="Supervisor's rate (for comparison)"><input value={l.field_rate} onChange={e=>set(i,{field_rate:e.target.value})} inputMode="decimal"/></L>
    <L label="Supervisor's amount"><input value={l.field_amount} onChange={e=>set(i,{field_amount:e.target.value})} inputMode="decimal"/></L>
    <L label="Remarks"><input value={l.remarks} onChange={e=>set(i,{remarks:e.target.value})}/></L></div>
   <div className="payees">{l.payees.map((p,k)=><div className="row gap" key={k}><input placeholder="Payee name" value={p.name} onChange={e=>set(i,{payees:l.payees.map((x,j)=>j===k?{...x,name:e.target.value}:x)})} aria-label="Payee name"/>
    <input placeholder="Accounts rate ₹" inputMode="decimal" value={p.rate} onChange={e=>set(i,{payees:l.payees.map((x,j)=>j===k?{...x,rate:e.target.value}:x)})} aria-label="Accounts rate"/>
    <select value={p.person} onChange={e=>set(i,{payees:l.payees.map((x,j)=>j===k?{...x,person:e.target.value,name:x.name||people.find(q=>String(q.id)===e.target.value)?.name||''}:x)})} aria-label="Team member"><option value="">Not linked to a team member</option>{people.map(q=><option key={q.id} value={q.id}>{q.name}</option>)}</select>
    <select value={p.beneficiary||''} onChange={e=>set(i,{payees:l.payees.map((x,j)=>j===k?{...x,beneficiary:e.target.value}:x)})} aria-label="Beneficiary"><option value="">Beneficiary later</option>{(s.beneficiaries||[]).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select>
    {l.payees.length>1&&<button className="iconbtn" aria-label="Remove payee" onClick={()=>set(i,{payees:l.payees.filter((_,j)=>j!==k)})}><Trash2 size={14}/></button>}</div>)}
    <button className="textbtn" onClick={()=>set(i,{payees:[...l.payees,{name:'',rate:l.payees[0]?.rate||'',person:''}],role:'Team'})}><Plus size={13}/>Add payee (shared team)</button>
    {f.lines.length>1&&<button className="textbtn danger" onClick={()=>F({...f,lines:f.lines.filter((_,j)=>j!==i)})}><Trash2 size={13}/>Remove row</button>}</div>
  </div>)}
  <div className="row gap"><button className="soft" onClick={runPreview}>Calculate and review differences</button>
   <Busy label={existing?'Save draft':'Save comparison'} run={async()=>{if(existing){await api('wage-comparisons/'+existing.id,{...body(),version:existing.version});done(existing.id)}else{const r=await api('wage-comparisons',body());done(r.id)}}}/></div>
  <ErrorText e={err}/>
 </Section>
 {preview&&<ComparisonTable c={preview} live/>}
 </div>
}

export function ComparisonTable({c,live=false}:any){
 const lines=c.lines.map(l=>live?{...l,...Object.fromEntries(CATS.flatMap(x=>[['field_'+x,l.field[x]],['acct_'+x,l.accounts[x]],['accepted_'+x,l.accepted[x]]])),mismatch:CATS.filter(x=>l.field[x]!=null&&l.accounts[x]!=null&&l.field[x]!==l.accounts[x])}:l);
 return <Section title="Side-by-side comparison" sub={`${c.ulb} · ${ddmmyyyy(c.period_from)} to ${ddmmyyyy(c.period_to)} · ${c.accounts_source}${c.snapshot?' #'+c.snapshot:''}`}>
  <div className="summary4"><div><small>Unique accepted plates</small><b>{c.unique_plates}</b></div><div><small>Workers paid</small><b>{c.workers}</b></div><div><small>Proposed wages</small><b>{inr(c.total)}</b></div><div><small>Blocking issues</small><b className={c.blocking?'warn':''}>{c.blocking}</b></div></div>
  {c.blocking>0&&<Note kind="warn">{(c.issues||lines.flatMap(l=>l.issues.map(x=>l.label+': '+x))).slice(0,12).map((x,i)=><span key={i} className="block">{x}</span>)}</Note>}
  <div className="dt-wrap"><table className="dt compare"><thead><tr><th>Worker / Team</th><th>Scanify ID</th><th>Actual Working Staff</th>{CATS.map(x=><React.Fragment key={x}><th className="num">{x.toUpperCase()} Field</th><th className="num">{x.toUpperCase()} Accounts</th><th className="num acc">{x.toUpperCase()} Accepted</th></React.Fragment>)}<th className="num">Total Accepted Plates</th><th className="num">Approved Rate</th><th className="num">Proposed Wage</th><th className="num">Difference</th><th>Remarks</th></tr></thead>
  <tbody>{lines.map((l,i)=><React.Fragment key={i}><tr>
   <td><b>{l.label}</b><small className="block">{l.role} · {l.basis}</small></td><td>{l.qr_emp_id??'—'}</td><td>{l.actual_staff||l.scanify_name||'—'}{(l.identity||[]).length>0&&<small className="block good">confirmed: {l.identity.map(i=>i.actual_name).join(', ')}</small>}</td>
   {CATS.map(x=>{const bad=l.mismatch?.includes(x);const st=(l.acct_status||{})[x];return <React.Fragment key={x}><td className={'num '+(bad?'diff':'')}>{l['field_'+x]??<span className="missing">missing</span>}</td><td className={'num '+(bad?'diff':'')}>{l['acct_'+x]??<span className="missing">{st==='Unmapped'?'unmapped':'missing'}</span>}</td><td className="num acc">{l['accepted_'+x]??'—'}</td></React.Fragment>})}
   <td className="num"><b>{l.accepted_total??'—'}</b></td><td className="num">{[...new Set(l.payees.map(p=>p.rate))].map(r=>'₹'+r).join(' / ')}{l.payees.length>1?' × '+l.payees.length:''}</td><td className="num"><b>{inr(l.proposed)}</b></td><td className={'num '+(l.difference&&Number(l.difference)!==0?'diff':'')}>{l.difference!=null?inr(l.difference):'—'}</td><td>{l.remarks||''}</td></tr>
   <tr className="explain"><td colSpan={25}>{l.payees.map(p=><span key={p.name} className="chip">{p.name}: {inr(p.amount)}{p.unrounded!==p.amount?` (from ₹${p.unrounded})`:''}</span>)}<details><summary>Calculation and differences</summary><ul>{l.explanation.map((e,k)=><li key={k}>{e}</li>)}{l.issues.map((e,k)=><li key={'i'+k} className="warn">{e}</li>)}</ul></details></td></tr></React.Fragment>)}</tbody></table></div>
 </Section>
}

function Detail({id,user,back,edit,openId}:any){
 const [c,err,load]=useLoad<any>('wage-comparisons/'+id,[id]);const [note,N]=useState(''),[msg,M]=useState('');
 if(err)return <ErrorText e={err}/>;if(!c)return <p className="muted">Loading…</p>;
 const sign=user?.role==='Signatory',fin=['Accounts','Signatory'].includes(user?.role),pcs=user?.role==='PCS'&&user.id===c.pcs;
 const act=(action:string)=>async()=>{const r=await api('wage-comparisons/'+id+'/action',{action,version:c.version,note});N('');if(action==='Revise'&&r.id!==id)openId(r.id);else load()};
 return <div className="wb-grid"><Section title={`WC-${String(c.id).padStart(5,'0')} · ${c.ulb}`} sub={`${ddmmyyyy(c.period_from)} to ${ddmmyyyy(c.period_to)} · ${c.wage_type} · prepared by ${c.author_name} ${stamp(c.created)}`}
  actions={<><Pill v={c.status}/><a className="soft small" href={`/api/wage-comparisons/${id}/xlsx`}><Download size={14}/>Excel</a><a className="soft small" href={`/api/wage-comparisons/${id}/pdf`}><FileText size={14}/>PDF</a><button className="soft small" onClick={back}><ArrowLeft size={14}/>All comparisons</button></>}>
  <div className="kv"><span>Submitted</span><b>{c.submitted?`${c.submitted_name} · ${stamp(c.submitted)}`:'—'}</b><span>Coordinator</span><b>{c.pcs?`${c.pcs_name}: ${c.confirmed?`confirmed ${stamp(c.confirmed)} – ${c.confirm_note}`:'awaiting confirmation'}`:'Not required'}</b>
  <span>Signatory approval</span><b>{c.approved?`${c.approved_name} · ${stamp(c.approved)} ${c.approve_note}`:'—'}</b><span>Wage claims</span><b>{c.claims.length?c.claims.map(x=>'FL-'+String(x.id).padStart(5,'0')).join(', '):'None created'}</b>
  {c.revises&&<><span>Revises</span><b>WC-{String(c.revises).padStart(5,'0')}</b></>}{c.closed_reason&&<><span>Closed</span><b>{c.closed_reason}</b></>}</div>
  <Note>Approval of this sheet is not a payment. Record the actual transfer under Payments after it is made.</Note>
  <div className="row gap wrap">
   {(fin||pcs)&&['Draft','Submitted','Coordinator confirmed','Approved'].includes(c.status)&&<input className="grow" placeholder="Note or reason (required for confirm, return, reject and revise)" value={note} onChange={e=>N(e.target.value)} aria-label="Note"/>}
   {fin&&c.status==='Draft'&&<><button className="soft" onClick={()=>edit(c)}>Edit draft</button><Busy label="Submit for approval" run={act('Submit')}/></>}
   {pcs&&c.status==='Submitted'&&<Busy label="Confirm as coordinator" run={act('Confirm')}/>}
   {sign&&c.status===(c.pcs?'Coordinator confirmed':'Submitted')&&<Busy label="Approve (Signatory)" run={act('Approve')}/>}
   {fin&&['Submitted','Coordinator confirmed'].includes(c.status)&&<Busy cls="soft" label="Return to draft" run={act('Return')}/>}
   {fin&&['Draft','Submitted','Coordinator confirmed'].includes(c.status)&&<Busy cls="soft" label="Reject" run={act('Reject')}/>}
   {fin&&['Submitted','Coordinator confirmed','Approved'].includes(c.status)&&<Busy cls="soft" label="Revise" run={act('Revise')}/>}
   {fin&&c.status==='Approved'&&<Busy cls="soft" label="Create wage claims (separate step)" run={async()=>{const r=await api('wage-comparisons/'+id+'/claims',{version:c.version});M(`Created ${r.created.length} claim(s).`+(r.skipped.length?' Skipped: '+r.skipped.join('; '):''));load()}}/>}
  </div>{msg&&<Note>{msg}</Note>}
 </Section>
 <ComparisonTable c={c}/>
 <Section title="History"><DataTable search={false} rows={c.history} cols={[{key:'time',label:'Time',render:r=>stamp(r.time)},{key:'name',label:'By'},{key:'event',label:'Action'},{key:'detail',label:'Detail'}]}/></Section></div>
}
