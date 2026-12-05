import React,{useState} from 'react';
import {Plus,Download,Send,CheckCircle2,Undo2,XCircle,Upload} from 'lucide-react';
import {api} from './lib';
import {DataTable,useLoad,Section,Note,ErrorText,Busy,Reload,L,inr,stamp,ddmmyyyy} from './workbench';
import {BankForm,bankLabel} from './bank';

/* Approval and payment of field supervisor expense sheets: the same steps as wages
   (send for approval → Signatory approves → choose bank account → bank payment sheet → mark paid with UTR).
   A supervisor can also be paid in cash or by UPI / QR (no bank account or UTR needed), and paid straight
   away before approval with "Pay now". */

const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
export const STATE_TONE:any={'Draft':'grey','Waiting for approval':'amber','Unpaid':'blue','Part paid':'amber','Paid':'good','Rejected':'red'};
export const STATE_LABEL:any={'Draft':'Draft','Waiting for approval':'Waiting for approval','Unpaid':'Approved · not paid','Part paid':'Part paid','Paid':'Paid','Rejected':'Rejected'};
export const StatePill=({state}:any)=><span className={'pill '+(STATE_TONE[state]||'grey')}>{STATE_LABEL[state]||state}</span>;
export const MODES:[string,string][]=[['Bank','Bank transfer'],['Cash','Cash'],['UPI','UPI / QR']];
export const modeLabel=(m:string)=>(MODES.find(x=>x[0]===m)||[m,m||'Bank transfer'])[1];
const refLabel=(m:string)=>m==='Bank'?'UTR / reference':m==='Cash'?'Voucher no. (optional)':'UPI reference (optional)';
const usePaidFrom=()=>{const [v,V]=useState(()=>localStorage.getItem('fl-paid-from')||'YES BANK');return [v,(x:string)=>{V(x);localStorage.setItem('fl-paid-from',x)}] as const};
/** Pay the supervisor straight away, before the sheet is approved. Kept as an advance taken off this sheet. */
function PayNow({s,id,changed}:any){
 const [open,O]=useState(false),[err,E]=useState('');
 const [f,F]=useState<any>({mode:'Cash',date:today(),amount:'',reference:'',paid_from:'',note:''});
 const net=s.settlement?.net;
 if(!open)return <div className="row gap mt" style={{alignItems:'center'}}><button className="soft small" onClick={()=>O(true)}><Plus size={13}/>Pay now, before approval</button><span className="muted small">For cash or UPI paid on the spot. It is taken off this sheet; only the rest waits for approval.</span></div>;
 const save=async()=>{E('');const amt=f.amount.trim();if(!amt){E('Enter the amount paid.');return}
  if(!window.confirm(`Record ${inr(amt)} paid now to ${s.name} by ${modeLabel(f.mode).toLowerCase()} on ${ddmmyyyy(f.date)}? It is taken off this sheet, so ${inr(Number(net)-Number(amt))} is left to approve and pay.`))return;
  try{await api(`supervisor-expenses/${id}/pay-now`,{...f,version:s.version});O(false);F({...f,amount:'',reference:'',note:''});changed()}catch(x:any){E(x.message)}};
 return <div className="paybar mt">
  <div className="paybar-sum"><b>Pay now, before approval</b><small>Payable now: {inr(net)}. The sheet still goes for approval; the Signatory sees this payment.</small></div>
  <L label="How paid"><select value={f.mode} onChange={e=>F({...f,mode:e.target.value})}>{MODES.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></L>
  <L label="Paid on"><input type="date" value={f.date} max={today()} onChange={e=>F({...f,date:e.target.value})}/></L>
  <L label="Amount paid"><input inputMode="decimal" value={f.amount} onChange={e=>F({...f,amount:e.target.value})} placeholder={String(net)}/></L>
  <L label={refLabel(f.mode)}><input value={f.reference} onChange={e=>F({...f,reference:e.target.value.toUpperCase()})}/></L>
  <L label="Paid from (optional)"><input value={f.paid_from} onChange={e=>F({...f,paid_from:e.target.value})} placeholder="Office cash / GPay / bank"/></L>
  <L label="Note (optional)"><input value={f.note} onChange={e=>F({...f,note:e.target.value})} placeholder="e.g. paid at site"/></L>
  <div style={{alignSelf:'end'}} className="row gap"><button className="primary" onClick={save}>Save payment</button><button className="textbtn" onClick={()=>{O(false);E('')}}>Cancel</button></div>
  {f.mode==='Bank'&&!s.beneficiary&&<Note kind="warn">A bank transfer needs the supervisor's bank account: choose it below first. Cash and UPI need no bank account.</Note>}
  <ErrorText e={err}/>
 </div>;
}

async function cancelPayment(id:number,who:string,amount:any){const reason=window.prompt(`Cancel the payment of ${inr(amount)} to ${who}? It will show as unpaid again. Enter the reason (for example: returned by bank, wrong account).`);if(reason===null)return false;await api('supervisor-payments/'+id+'/reverse',{reason});return true}

function Steps({state}:any){
 const at=state==='Draft'||state==='Rejected'?0:state==='Waiting for approval'?2:state==='Paid'?4:3;
 const names=['Entered and checked','Sent for approval','Approved by Signatory','Paid'];
 return <ol className="fs-flow">{names.map((n,i)=><li key={n} className={i<at?'done':i===at?'now':''}>{n}</li>)}</ol>;
}

/** On a supervisor expense sheet: approval, bank account, payments. */
export function PayPanel({s,id,user,canWrite,changed,compare}:any){
 const p=s.pay;
 const isSign=user?.role==='Signatory';
 const [saved,,reloadSaved]=useLoad<any>('bank-details',[]);
 const [adding,A]=useState(false),[msg,M]=useState(''),[err,E]=useState('');
 const [paidOn,PO]=useState(today()),[paidFrom,PF]=usePaidFrom(),[utr,U]=useState(''),[amount,Am]=useState(''),[mode,Md]=useState('Bank');
 const act=async(action:string,ask?:string,need=false)=>{let note='';if(ask){const t=window.prompt(ask);if(t===null)return;note=t.trim();if(need&&note.length<3){E('Please type the reason.');return}}
  E('');await api(`supervisor-expenses/${id}/action`,{action,note,version:s.version});M('');changed()};
 const setBank=async(bid:any)=>{E('');try{await api(`supervisor-expenses/${id}/bank`,{beneficiary:bid?Number(bid):null});changed()}catch(x:any){E(x.message)}};
 const name=(s.name||'').trim().toLowerCase();
 const pool=(saved?.items||[]).filter((b:any)=>!b.archived||b.id===p.bank?.id);
 const isMatch=(b:any)=>p.used_before.includes(b.id)||[b.employee_name,b.name].some((x:any)=>(x||'').trim().toLowerCase()===name);
 const ranked=[...pool.filter(isMatch),...pool.filter((b:any)=>!isMatch(b))];
 const approved=p.status==='Approved';
 const fullyPaid=p.state==='Paid';
 const bankLocked=p.status==='Rejected'||fullyPaid||!canWrite;
 const pay=async()=>{
  if(mode==='Bank'&&!utr.trim())throw Error('Enter the UTR / reference of the bank transfer.');
  const amt=amount.trim()||p.balance;
  const how=mode==='Bank'?`to ${p.bank?.name} on ${ddmmyyyy(paidOn)} from ${paidFrom||'—'}, UTR ${utr}`:`to ${s.name} in ${modeLabel(mode)} on ${ddmmyyyy(paidOn)}${utr?', ref '+utr:''}`;
  if(!window.confirm(`Record ${inr(amt)} paid ${how}?${Number(amt)<Number(p.balance)?` ${inr(Number(p.balance)-Number(amt))} will still be due.`:''}`))return;
  await api('supervisor-payments',{paid_on:paidOn,paid_from:paidFrom,mode,items:[{sheet:id,utr,amount:amt}]});U('');Am('');M('Payment recorded.');changed()};
 return <div className="panel pad fs-paypanel">
  <div className="row gap" style={{justifyContent:'space-between',alignItems:'center',flexWrap:'wrap'}}><h3 style={{margin:0}}>Approval and payment</h3><StatePill state={p.state}/></div>
  <Steps state={p.state}/>
  {p.status==='Draft'&&<>
   {p.status_note&&<Note kind="warn">Returned to draft: {p.status_note}</Note>}
   {p.compared&&!p.open_upload&&<div className="fs-next"><div><b>✓ Compared with the supervisor's sheet.</b> Final sheet saved {stamp(p.compared.settled_at)}{p.compared.total?': '+inr(p.compared.total):''}.<small>{p.blockers.length?'One more thing before it can go for approval (below).':'Next step: send it to the Signatory for approval.'}</small></div></div>}
   {p.blockers.length>0?<Note kind="warn"><b>Before sending for approval:</b> {p.blockers.join(' ')} {p.open_upload&&compare&&<button className="textbtn" onClick={()=>compare(p.open_upload)}>Open the comparison</button>}</Note>
    :<p className="muted small" style={{margin:'0 0 8px'}}>{inr(s.checks?.payable_total)} is payable to the supervisor. Once sent, the sheet is locked while it waits for approval.{!p.compared?' No supervisor sheet was uploaded to compare; that is optional.':''}</p>}
   {canWrite&&<div className="row gap"><Busy label="Send for approval" disabled={p.blockers.length>0} run={()=>act('Submit')}/>{s.checks?.provisional&&<span className="muted small">Some rate rules are still waiting for Signatory approval in Rate master.</span>}</div>}
   {canWrite&&Number(s.settlement?.net)>0&&<PayNow s={s} id={id} changed={changed}/>}
  </>}
  {p.status==='Submitted'&&<>
   <p style={{margin:'0 0 8px'}}>Sent by <b>{p.submitted_by||'—'}</b> on {stamp(p.submitted_at)}. Payable to the supervisor: <b>{inr(s.checks?.payable_total)}</b>.{isSign?' Check the lines and approve, or return it with the reason.':' Waiting for a Signatory to approve.'}</p>
   <div className="row gap">{isSign&&<Busy label={`Approve ${inr(s.checks?.payable_total)}`} run={()=>act('Approve','Approve this sheet for payment. Add a note if you like (optional).')}/>}
    {canWrite&&<Busy cls="soft" label="Return to draft" run={()=>act('Return','Why is it going back to draft? (for example: bill missing for 12/09)',true)}/>}
    {canWrite&&<Busy cls="textbtn danger" label="Reject" run={()=>act('Reject','Reject this sheet? Type the reason. Nothing will be paid.',true)}/>}</div>
   {canWrite&&Number(s.settlement?.net)>0&&<PayNow s={s} id={id} changed={changed}/>}
  </>}
  {p.status==='Rejected'&&<><Note kind="warn">Rejected: {p.status_note}</Note>{canWrite&&<Busy cls="soft" label="Return to draft" run={()=>act('Return','Why is this sheet being reopened?',true)}/>}</>}
  {approved&&<>
   <div className="fs-sum" style={{marginTop:6}}>
    <div><span>Approved</span><b>{inr(p.approved_amount)}</b><small>by {p.approved_by} on {ddmmyyyy(String(p.approved_at||'').slice(0,10))}{p.approve_note?' · '+p.approve_note:''}</small></div>
    <div><span>Paid</span><b>{Number(p.paid)>0?inr(p.paid):'—'}</b><small>{p.payments.filter((x:any)=>!x.reversed).length} payment(s)</small></div>
    <div className={fullyPaid?'':'fs-pay'}><span>Still to pay</span><b>{inr(p.balance)}</b></div>
    <div><span>Pay to</span><b style={{fontSize:'1rem'}}>{p.bank?.name||s.name}</b><small>{p.bank?`····${String(p.bank.account_no).slice(-4)} · ${p.bank.bank||p.bank.ifsc}`:'No bank account chosen: cash or UPI only'}</small></div>
   </div>
  </>}
  {p.status!=='Rejected'&&<div className="fs-bankrow">
   <L label="Pay to bank account">{bankLocked?<span className="fs-bankfixed">{p.bank?bankLabel(p.bank):'Not chosen'}</span>
    :<select value={p.bank?.id||''} onChange={e=>setBank(e.target.value)} aria-label="Bank account for this supervisor"><option value="">Choose a saved bank account…</option>{ranked.map((b:any)=><option key={b.id} value={b.id}>{isMatch(b)?'★ ':''}{bankLabel(b)}</option>)}</select>}</L>
   {!bankLocked&&<button className="soft small" onClick={()=>A(!adding)}><Plus size={13}/>New bank details</button>}
   {approved&&!fullyPaid&&p.bank&&<a className="soft small" href={`/api/supervisor-expenses/${id}/bank-sheet?paid_from=${encodeURIComponent(paidFrom)}`}><Download size={14}/>Bank payment sheet</a>}
  </div>}
  {adding&&<BankForm person="supervisor" initial={{employee_name:s.name,name:s.name,ulb:s.ulb,pc_name:s.pc_name,phone:s.phone,source:'Field supervisor'}} cancel={()=>A(false)}
   onSaved={async(bid:number)=>{A(false);await reloadSaved();await setBank(bid)}}/>}
  {!p.bank&&p.status!=='Rejected'&&<p className="muted small">★ marks accounts used before for {s.name}. The account can be chosen now or after approval; it never changes the amount.</p>}
  {approved&&!fullyPaid&&canWrite&&<div className="paybar">
   <div className="paybar-sum"><b>Record a payment</b><small>{mode==='Bank'?'After the bank transfer, enter the UTR.':mode==='Cash'?'Cash needs no bank account. A voucher number is optional.':'UPI needs no bank account. The UPI reference is optional.'} For a part payment, type the amount paid.</small></div>
   <L label="How paid"><select value={mode} onChange={e=>Md(e.target.value)}>{MODES.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></L>
   <L label="Paid on"><input type="date" value={paidOn} max={today()} onChange={e=>PO(e.target.value)}/></L>
   <L label="Paid from"><input value={paidFrom} onChange={e=>PF(e.target.value)} placeholder={mode==='Cash'?'Office cash':'YES BANK / GPay'}/></L>
   <L label={refLabel(mode)}><input className="utr" value={utr} onChange={e=>U(e.target.value.toUpperCase())} placeholder={mode==='Bank'?'UTR / reference':'optional'}/></L>
   <L label={`Amount paid (to pay ${inr(p.balance)})`}><input value={amount} onChange={e=>Am(e.target.value)} placeholder={String(p.balance)} inputMode="decimal"/></L>
   <div style={{alignSelf:'end'}}><Busy label={`Mark paid · ${inr(amount.trim()||p.balance)}`} disabled={mode==='Bank'&&!p.bank} run={pay}/></div>
   {mode==='Bank'&&!p.bank&&<Note kind="warn">Choose the bank account above for a bank transfer, or pick Cash or UPI / QR.</Note>}
  </div>}
  {p.payments.length>0&&<div className="dt-wrap"><table className="dt"><thead><tr><th>Paid on</th><th>How paid</th><th>UTR / reference</th><th>Paid to</th><th>Paid from</th><th className="num">Amount</th><th>Recorded by</th><th></th></tr></thead><tbody>
   {p.payments.map((x:any)=><tr key={x.id} className={x.reversed?'muted':''}><td>{ddmmyyyy(x.paid_on)}</td><td>{modeLabel(x.mode)}</td><td><b>{x.utr||'—'}</b></td><td>{x.holder}{x.account_no?<small>····{String(x.account_no).slice(-4)} · {x.bank||x.ifsc}</small>:null}</td><td>{x.paid_from||'—'}</td><td className="num">{x.reversed?<s>{inr(x.amount)}</s>:inr(x.amount)}</td>
    <td>{x.author_name}<small>{stamp(x.created)}{x.source==='Sheet upload'?' · from uploaded sheet':''}</small></td>
    <td>{x.reversed?<span className="pill grey" title={x.reverse_reason}>Cancelled: {x.reverse_reason}</span>:canWrite&&<button className="textbtn small" onClick={async()=>{try{if(await cancelPayment(x.id,s.name,x.amount)){M('Payment cancelled.');changed()}}catch(e:any){E(e.message)}}}><Undo2 size={12}/>Cancel payment</button>}</td></tr>)}
  </tbody></table></div>}
  <ErrorText e={err}/>{msg&&<Note>{msg}</Note>}
 </div>;
}

/** Expenses → Pay supervisors: what is waiting, the weekly bank payment sheet, the upload after paying, and the paid list. */
export function PaySupervisors({user,open}:any){
 const [counts,,loadCounts]=useLoad<any>('supervisor-payments/counts',[]);
 const [f,F]=useState<any>({start:'',end:'',pc:'',search:'',mode:'',reversed:''});
 const q=Object.entries(f).filter(([,v])=>v).map(([k,v])=>`${k}=${encodeURIComponent(String(v))}`).join('&');
 const [data,err,load]=useLoad<any>('supervisor-payments?'+q,[q]);
 const [msg,M]=useState('');
 const refresh=()=>{load();loadCounts()};
 const set=(k:string)=>(e:any)=>F({...f,[k]:e.target.type==='checkbox'?(e.target.checked?'1':''):e.target.value});
 const c=(k:string)=>counts?.[k]||{count:0,amount:'0'};
 return <div className="wb-grid">
  <Section title="Supervisor expenses to approve and pay" sub="Approved field supervisor sheets are paid the same way as wages: download one bank payment sheet for the week, pay from it, then upload it with the UTRs filled in.">
   <div className="summary4">
    <div><small>Waiting for Signatory approval</small><b>{c('Waiting for approval').count}</b></div>
    <div><small>Approved, not paid</small><b>{c('Unpaid').count}</b><small>{inr(c('Unpaid').amount)} to pay</small></div>
    <div><small>Part paid</small><b>{c('Part paid').count}</b><small>{inr(c('Part paid').amount)} still to pay</small></div>
    <div><small>Fully paid</small><b>{c('Paid').count}</b><small>{inr(c('Paid').amount)}</small></div>
   </div>
   <p className="muted small" style={{margin:0}}>Open a sheet under <b>Supervisor expenses</b> to send it for approval, approve it, choose the bank account, or record a single payment. Drafts not yet sent: {c('Draft').count}.</p>
  </Section>
  <WeeklySheet/>
  <UploadPaid done={(t:string)=>{M(t);refresh()}}/>
  <Section title="Paid supervisor expenses" sub="Every payment recorded against approved supervisor sheets: date, how it was paid (bank, cash or UPI), the reference and where the money went. Payments made before approval (“Pay now”) are in the advances list."
   actions={<><a className="soft small" href={'/api/supervisor-payments/xlsx?'+q}><Download size={14}/>Download Excel</a><Reload load={refresh}/></>}>
   <div className="fields six">
    <L label="Paid between"><input type="date" value={f.start} onChange={set('start')}/></L>
    <L label="and"><input type="date" value={f.end} onChange={set('end')}/></L>
    <L label="Project Coordinator (PC)"><input list="fs-pay-pcs" value={f.pc} onChange={set('pc')} placeholder="All PCs — type a name"/></L>
    <L label="Search"><input value={f.search} onChange={set('search')} placeholder="Supervisor, account holder, UTR or ULB"/></L>
    <L label="How paid"><select value={f.mode} onChange={set('mode')}><option value="">All</option>{MODES.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></L>
    <label className="row gap small" style={{alignSelf:'end',paddingBottom:8}}><input type="checkbox" checked={!!f.reversed} onChange={set('reversed')}/>Also show cancelled payments</label>
   </div>
   <datalist id="fs-pay-pcs">{[...new Set((data?.items||[]).map((x:any)=>x.pc_name).filter(Boolean))].map((x:any)=><option key={x} value={x}/>)}</datalist>
   {data&&<div className="summary4"><div><small>Payments</small><b>{data.count}</b></div><div><small>Total paid</small><b>{inr(data.total)}</b></div></div>}
   <ErrorText e={err}/>{msg&&<Note>{msg}</Note>}
   <DataTable rows={data?.items||[]} initialSort="paid_on" onRow={open?(r:any)=>open(r.sheet):undefined} empty="No supervisor expenses marked paid yet. Approve a sheet, pay it from the bank payment sheet, then upload the filled sheet above or mark it paid on the sheet." cols={[
    {key:'paid_on',label:'Paid on',date:true},{key:'mode',label:'How paid',render:(r:any)=>modeLabel(r.mode)},{key:'utr',label:'UTR / reference',render:(r:any)=><b>{r.utr||'—'}</b>},
    {key:'supervisor_name',label:'Field supervisor',render:(r:any)=><>{r.supervisor_name}<small>{r.supervisor_code} · {r.ulb||'no ULB'}</small></>},
    {key:'holder',label:'Paid to',render:(r:any)=><>{r.holder}{r.account_no?<small className="block muted">····{String(r.account_no).slice(-4)} · {r.bank||r.ifsc}</small>:null}</>},
    {key:'amount',label:'Amount',money:true},{key:'paid_from',label:'Paid from'},{key:'pc_name',label:'PC'},
    {key:'period_start',label:'Expense period',render:(r:any)=>`${ddmmyyyy(r.period_start)} – ${ddmmyyyy(r.period_end)}`},
    {key:'author_name',label:'Recorded by',render:(r:any)=><>{r.author_name}<small className="block muted">{stamp(r.created)}{r.source==='Sheet upload'?' · uploaded':''}</small></>},
    {key:'reversed',label:'',render:(r:any)=>r.reversed?<span className="pill grey" title={r.reverse_reason}>Cancelled: {r.reverse_reason}</span>:<button className="textbtn small" onClick={async(e)=>{e.stopPropagation();try{if(await cancelPayment(r.id,r.supervisor_name,r.amount)){M(`Payment to ${r.supervisor_name} cancelled.`);refresh()}}catch(x:any){M(x.message)}}}><Undo2 size={12}/>Cancel payment</button>}]}/>
  </Section></div>;
}

function WeeklySheet(){
 const [from,F]=useState(''),[to,T]=useState(''),[which,W]=useState('unpaid'),[paidFrom,PF]=usePaidFrom(),[remark,R]=useState('');
 const [err,E]=useState('');
 const ready=from&&to&&from<=to;
 const href=`/api/supervisor-payments/bank-sheet?start=${from}&end=${to}&rows=${which}&paid_from=${encodeURIComponent(paidFrom)}&remark=${encodeURIComponent(remark)}`;
 return <Section title="Weekly bank payment sheet" sub="One Excel to pay from: every approved supervisor sheet with its expense period inside these dates, with the supervisor's bank account on the same row.">
  <div className="fields six">
   <L label="Expense period from"><input type="date" value={from} onChange={e=>F(e.target.value)}/></L>
   <L label="to"><input type="date" value={to} onChange={e=>T(e.target.value)}/></L>
   <L label="Which sheets"><select value={which} onChange={e=>W(e.target.value)}><option value="unpaid">Only amounts still to pay</option><option value="all">Every approved sheet, showing what is paid</option></select></L>
   <L label="Paid from (Bank / GPay)"><input value={paidFrom} onChange={e=>PF(e.target.value)}/></L>
   <L label="Remark on the sheet (optional)"><input value={remark} onChange={e=>R(e.target.value)} placeholder="e.g. FS EXPENSES"/></L>
  </div>
  <div className="row gap"><a className={'primary'+(ready?'':' disabled')} href={ready?href:undefined} onClick={async e=>{e.preventDefault();if(!ready){E('Choose the from and to dates.');return}E('');const r=await fetch(href);if(!r.ok){const b=await r.json().catch(()=>({}));E(b.detail||'Could not prepare the sheet.');return}const blob=await r.blob();const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`Supervisor-bank-payments-${from}-to-${to}.xlsx`;a.click();URL.revokeObjectURL(a.href)}}><Download size={14}/>Download weekly sheet</a></div>
  <ErrorText e={err}/>
  <p className="muted small">Supervisors without a bank account show in red: choose their account on the sheet first. After paying, type the UTR and payment date in the yellow columns. For a part payment, change AMOUNT to what was paid. Then upload the file below.</p>
 </Section>;
}

function UploadPaid({done}:any){
 const [doc,D]=useState<any>(null),[preview,P]=useState<any>(null),[err,E]=useState(''),[busy,B]=useState(false);
 const [paidOn,PO]=useState(today()),[paidFrom,PF]=usePaidFrom();
 const read=async(id:number)=>{E('');P(null);try{P(await api('supervisor-payments/import',{document:id,paid_on:paidOn,paid_from:paidFrom}))}catch(x:any){E(x.message)}};
 return <Section title="Upload the paid bank sheet" sub="After paying, upload the weekly sheet with the UTRs filled in. Every row with a UTR is marked paid in one go; you see the list before anything is saved.">
  <div className="fields six">
   <L label="Filled bank payment sheet (.xlsx)"><input type="file" accept=".xlsx" disabled={busy} onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;B(true);try{const fd=new FormData();fd.append('file',file);const r=await api('upload',fd);const id=r.files?.[0]?.id;if(!id)throw Error(r.files?.[0]?.error||'Upload failed.');D({id,name:file.name});await read(id)}catch(x:any){E(x.message)}finally{B(false)}}}/></L>
   <L label="Payment date (if the sheet has none)"><input type="date" value={paidOn} max={today()} onChange={e=>PO(e.target.value)}/></L>
   <L label="Paid from bank (if the sheet has none)"><input value={paidFrom} onChange={e=>PF(e.target.value)}/></L>
   {doc&&<div className="field"><span>&nbsp;</span><button className="soft" onClick={()=>read(doc.id)}>Read the file again</button></div>}
  </div>
  {busy&&<p className="muted">Reading the sheet…</p>}<ErrorText e={err}/>
  {preview&&<>
   <Note kind={preview.ready.length?'info':'warn'}>{preview.file}: {preview.ready.length} supervisor sheet(s) ready to mark paid, total {inr(preview.total)}.{preview.skipped.length?` ${preview.skipped.length} row(s) will be skipped (see why below).`:''}{preview.utr_shared?.length?` One UTR covers several supervisors (bulk transfer): ${preview.utr_shared.join(', ')}.`:''}</Note>
   {preview.ready.length>0&&<DataTable search={false} rows={preview.ready} cols={[{key:'name',label:'Field supervisor'},{key:'period',label:'Expense period'},{key:'amount',label:'Amount paid',render:(r:any)=><>{inr(r.amount)}{r.part&&<small className="warn">Part payment · {inr(Number(r.balance)-Number(r.amount))} still due</small>}</>},{key:'utr',label:'UTR'},{key:'paid_on',label:'Paid on',date:true},{key:'paid_from',label:'Paid from'}]}/>}
   {preview.skipped.length>0&&<details><summary>Skipped rows ({preview.skipped.length})</summary><DataTable search={false} rows={preview.skipped} cols={[{key:'name',label:'Field supervisor'},{key:'utr',label:'UTR'},{key:'reason',label:'Why skipped'}]}/></details>}
   <div className="row gap"><button className="soft" onClick={()=>{P(null);D(null)}}>Cancel</button>
    {preview.ready.length>0&&<Busy label={`Mark ${preview.ready.length} paid · ${inr(preview.total)}`} confirm={`Mark ${preview.ready.length} supervisor sheet(s) as paid from ${preview.file}?`} run={async()=>{const r=await api('supervisor-payments/import',{document:doc.id,paid_on:paidOn,paid_from:paidFrom,commit:true});P(null);D(null);done(`Marked ${r.count} supervisor sheet(s) paid from the uploaded sheet · ${inr(r.total)}.`)}}/>}</div>
  </>}
 </Section>;
}
