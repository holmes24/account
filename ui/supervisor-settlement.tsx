import React,{useState} from 'react';
import {Plus,X} from 'lucide-react';
import {api,Modal} from './lib';
import {DataTable,useLoad,Section,Note,ErrorText,Busy,L,inr,ddmmyyyy} from './workbench';
import {modeLabel,MODES} from './supervisor-pay';

/* The settlement at the foot of a supervisor's sheet, worked out the way the accountant writes it on paper:
   Total expense, less deductions, less advance, less company QR payment = payable, "say Rs." in whole rupees. */

const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const neg=(v:any)=>Number(v)>0?'− '+inr(v):'₹0';

/** Record an advance given to a field supervisor (cash, GPay, bank). */
export function AdvanceForm({supervisor,name,close,saved}:any){
 const [p,P]=useState({date:today(),amount:'',mode:'Cash',paid_from:'',reference:'',note:''});
 const [err,E]=useState('');
 return <Modal title={`Advance given to ${name}`} sub="Enter it once here. Adjust it later on the expense sheet it is spent against; what is not adjusted stays outstanding." onClose={close}>
  <div className="pad"><div className="fields">
   <L label="Date given"><input type="date" value={p.date} onChange={e=>P({...p,date:e.target.value})}/></L>
   <L label="Amount (₹)"><input inputMode="decimal" value={p.amount} onChange={e=>P({...p,amount:e.target.value})} placeholder="e.g. 2000"/></L>
   <L label="How paid"><select value={p.mode} onChange={e=>P({...p,mode:e.target.value})}>{MODES.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></L>
   <L label="Paid from (optional)"><input value={p.paid_from} onChange={e=>P({...p,paid_from:e.target.value})} placeholder="e.g. YES BANK, GPay, cash"/></L>
   <L label="Reference / UTR (optional)"><input value={p.reference} onChange={e=>P({...p,reference:e.target.value})}/></L>
   <L label="Note (optional)" wide><input value={p.note} onChange={e=>P({...p,note:e.target.value})} placeholder="e.g. for Nagpur trip"/></L>
  </div><ErrorText e={err}/></div>
  <footer><button className="soft" onClick={close}>Cancel</button><button className="primary" onClick={async()=>{E('');try{await api('supervisor-expenses/advances',{...p,supervisor});saved()}catch(x:any){E(x.message)}}}>Save advance</button></footer>
 </Modal>;
}

/** Settlement block on one sheet. Changes are allowed while the sheet is a draft. */
export function Settlement({s,id,canWrite,changed}:any){
 const st=s.settlement;const draft=(s.pay?.status||'Draft')==='Draft'&&canWrite;
 const beforeApproval=['Draft','Submitted'].includes(s.pay?.status||'Draft')&&canWrite;
 const undoNow=async(a:any)=>{const reason=window.prompt(`Cancel the payment of ${inr(a.amount)} made on ${ddmmyyyy(a.date)}? Only for a wrong entry: the amount goes back on the sheet. Type the reason (for example: entered twice).`);if(!reason)return;await run(`supervisor-expenses/advances/${a.advance}/undo-pay-now`,{reason})};
 const [form,F]=useState<any>(null),[err,E]=useState('');
 const [lp,LP]=useState<any>(null);
 const run=async(path:string,body:any)=>{E('');try{await api(path,{...body,version:s.version});F(null);LP(null);await changed()}catch(x:any){E(x.message)}};
 const last=st.last_paid;
 return <div className="panel pad fs-settle">
  <div className="fs-settle-grid">
   <div>
    <h3 style={{marginTop:0}}>Settlement</h3>
    <table className="fs-calc"><tbody>
     <tr><td>Total expenses claimed</td><td className="num">{inr(st.claimed)}</td></tr>
     <tr><td>Less deductions <small>(cuts marked on the lines)</small></td><td className={"num"+(Number(st.deductions)>0?" neg":"")}>{neg(st.deductions)}</td></tr>
     <tr className="sub"><td>Passed amount</td><td className="num">{inr(st.passed)}</td></tr>
     {st.adjustments.map((a:any)=><tr key={a.id}><td>{a.paid_now?`Less paid now, before approval (${modeLabel(a.advance_mode).toLowerCase()})`:a.kind==='release'?'Add held amount released':'Less '+({advance:'advance given',qr:'paid by company QR',hold:'amount held back'} as any)[a.kind]} on {ddmmyyyy(a.date)}{a.reference?<small> ({a.reference})</small>:null}{(a.kind==='hold'||a.paid_now)&&a.note?<small> · {a.note}</small>:null}
      {a.paid_now&&beforeApproval&&<button className="textbtn danger small" title="Cancel this payment (wrong entry)" onClick={()=>undoNow(a)}><X size={12}/></button>}
      {draft&&!a.paid_now&&<button className="textbtn danger small" title="Remove" onClick={()=>window.confirm('Remove this from the sheet?'+(a.kind==='advance'?' The advance goes back to outstanding.':a.kind==='release'?' The amount goes back to held.':''))&&run(`supervisor-expenses/adjustments/${a.id}/remove`,{})}><X size={12}/></button>}</td><td className={'num'+(a.kind==='release'?'':' neg')}>{a.kind==='release'?'+ '+inr(a.amount):neg(a.amount)}</td></tr>)}
     {Number(st.qr_lines)>0&&<tr><td>Less lines marked “paid by company QR”</td><td className="num neg">{neg(st.qr_lines)}</td></tr>}
     <tr className="sub"><td>Net payable</td><td className="num">{inr(st.net)}</td></tr>
     {Number(st.round_off)!==0&&<tr><td>Rounded off</td><td className="num">{Number(st.round_off)>0?'+ '+inr(st.round_off):'− '+inr(String(-Number(st.round_off)))}</td></tr>}
     <tr className="fs-say"><td>Payable to supervisor</td><td className="num">{inr(st.payable)}</td></tr>
    </tbody></table>
    {Number(st.excess)>0&&<Note kind="warn">The advance and QR amounts taken off are {inr(st.excess)} more than the passed amount. Remove or reduce the advance adjusted.</Note>}
    {draft&&<div className="row gap mt" style={{flexWrap:'wrap'}}>
     <button className="soft small" onClick={()=>F({kind:'advance',advance:st.open_advances[0]?.id||'',amount:''})}><Plus size={13}/>Less advance</button>
     <button className="soft small" onClick={()=>F({kind:'qr',date:s.period_end,amount:'',reference:''})}><Plus size={13}/>Less company QR payment</button>
     <button className="soft small" onClick={()=>F({kind:'hold',date:s.period_end,amount:'',note:''})}><Plus size={13}/>Hold an amount</button>
     {st.open_holds.length>0&&<button className="soft small" onClick={()=>F({kind:'release',hold:st.open_holds[0].id,amount:''})}><Plus size={13}/>Release held amount</button>}
    </div>}
    {form?.kind==='advance'&&<div className="fs-inline mt">
     {st.open_advances.length?<>
      <L label="Advance to adjust"><select value={form.advance} onChange={e=>F({...form,advance:e.target.value})}>{st.open_advances.map((a:any)=><option key={a.id} value={a.id}>{ddmmyyyy(a.date)} · {inr(a.amount)}{Number(a.adjusted)>0?` (${inr(a.outstanding)} left)`:''}{a.reference?' · '+a.reference:''}</option>)}</select></L>
      <L label="Amount to take off"><input inputMode="decimal" value={form.amount} onChange={e=>F({...form,amount:e.target.value})} placeholder="All that is left"/></L>
      <button className="primary small" onClick={()=>run(`supervisor-expenses/${id}/adjust`,form)}>Take off</button></>
      :<span className="muted small">No advance is outstanding for {s.name}. Record the advance first (below).</span>}
     <button className="textbtn small" onClick={()=>F(null)}>Cancel</button></div>}
    {form?.kind==='qr'&&<div className="fs-inline mt">
     <L label="Date paid"><input type="date" value={form.date} onChange={e=>F({...form,date:e.target.value})}/></L>
     <L label="Amount"><input inputMode="decimal" value={form.amount} onChange={e=>F({...form,amount:e.target.value})} placeholder="e.g. 3000"/></L>
     <L label="For / reference"><input value={form.reference} onChange={e=>F({...form,reference:e.target.value})} placeholder="e.g. Hotel bill QR"/></L>
     <button className="primary small" onClick={()=>run(`supervisor-expenses/${id}/adjust`,form)}>Take off</button><button className="textbtn small" onClick={()=>F(null)}>Cancel</button></div>}
    {form?.kind==='hold'&&<div className="fs-inline mt">
     <L label="Amount to hold back"><input inputMode="decimal" value={form.amount} onChange={e=>F({...form,amount:e.target.value})} placeholder="e.g. 500"/></L>
     <L label="Reason"><input value={form.note} onChange={e=>F({...form,note:e.target.value})} placeholder="e.g. hotel bill to be verified with PC" style={{minWidth:240}}/></L>
     <button className="primary small" onClick={()=>run(`supervisor-expenses/${id}/adjust`,form)}>Hold</button><button className="textbtn small" onClick={()=>F(null)}>Cancel</button></div>}
    {form?.kind==='release'&&<div className="fs-inline mt">
     <L label="Held amount to release"><select value={form.hold} onChange={e=>F({...form,hold:e.target.value})}>{st.open_holds.map((h:any)=><option key={h.id} value={h.id}>{inr(h.left)} held on sheet {ddmmyyyy(h.period_start)}–{ddmmyyyy(h.period_end)}{h.note?' · '+h.note:''}</option>)}</select></L>
     <L label="Amount to release"><input inputMode="decimal" value={form.amount} onChange={e=>F({...form,amount:e.target.value})} placeholder="All of it"/></L>
     <button className="primary small" onClick={()=>run(`supervisor-expenses/${id}/adjust`,form)}>Add to this sheet</button><button className="textbtn small" onClick={()=>F(null)}>Cancel</button></div>}
    <ErrorText e={err}/>
   </div>
   <div className="fs-side">
    <h4>Last paid expense</h4>
    {last?<p><b>{ddmmyyyy(last.date)}</b> · {inr(last.amount)}{last.period_start&&<><br/><span className="muted small">for {ddmmyyyy(last.period_start)} to {ddmmyyyy(last.period_end)}</span></>}<br/><span className="muted small">{last.source==='app'?'From payments recorded here.':'Typed in from the paper file.'}</span></p>
     :<p className="muted small">Not known. Type it from the paper file if older payments are not in FieldLedger.</p>}
    {st.last_notes.map((t:string,i:number)=><Note key={i} kind="warn">{t}</Note>)}
    {draft&&last?.source!=='app'&&!lp&&<button className="textbtn small" onClick={()=>LP({date:last?.date||'',amount:last?.amount||'',period_start:last?.period_start||'',period_end:last?.period_end||''})}>{last?'Change':'Type last paid expense'}</button>}
    {lp&&<div className="fs-inline col">
     <L label="Paid on"><input type="date" value={lp.date} onChange={e=>LP({...lp,date:e.target.value})}/></L>
     <L label="Amount"><input inputMode="decimal" value={lp.amount} onChange={e=>LP({...lp,amount:e.target.value})}/></L>
     <L label="For period from"><input type="date" value={lp.period_start} onChange={e=>LP({...lp,period_start:e.target.value})}/></L>
     <L label="to"><input type="date" value={lp.period_end} onChange={e=>LP({...lp,period_end:e.target.value})}/></L>
     <div className="row gap"><button className="primary small" onClick={()=>run(`supervisor-expenses/${id}/last-paid`,lp)}>Save</button><button className="textbtn small" onClick={()=>LP(null)}>Cancel</button></div></div>}
    <h4 className="mt">Advances not yet adjusted</h4>
    {st.open_advances.length?<ul className="fs-adv">{st.open_advances.map((a:any)=><li key={a.id}>{ddmmyyyy(a.date)} · <b>{inr(a.outstanding)}</b>{Number(a.adjusted)>0&&<span className="muted small"> of {inr(a.amount)}</span>}{a.reference&&<span className="muted small"> · {a.reference}</span>}</li>)}</ul>
     :<p className="muted small">None.</p>}
    {canWrite&&<button className="textbtn small" onClick={()=>F({kind:'new-advance'})}><Plus size={12}/>Record advance given</button>}
    {st.open_holds.length>0&&<><h4 className="mt">Held back on earlier sheets</h4><ul className="fs-adv">{st.open_holds.map((h:any)=><li key={h.id}><b>{inr(h.left)}</b> on {ddmmyyyy(h.period_start)}–{ddmmyyyy(h.period_end)}{h.note&&<span className="muted small"> · {h.note}</span>}</li>)}</ul></>}
   </div>
  </div>
  {form?.kind==='new-advance'&&<AdvanceForm supervisor={s.supervisor} name={s.name} close={()=>F(null)} saved={async()=>{F(null);await changed()}}/>}
 </div>;
}

/** All advances given to field supervisors, with what is still to adjust. */
export function AdvancesSection({canWrite,supervisors}:any){
 const [all,setAll]=useState(false);
 const [list,err,load]=useLoad<any>('supervisor-expenses/advances'+(all?'':'?open=1'),[all]);
 const [add,A]=useState<any>(null);const [pick,Pk]=useState('');const [ret,Ret]=useState<any>(null),[rerr,RE]=useState('');
 const items=list?.items||[];
 const total=items.reduce((t:number,a:any)=>t+Number(a.outstanding||0),0);
 return <Section title="Advances given to field supervisors" sub="Each advance stays outstanding until it is taken off an expense sheet (Settlement, on the sheet)."
  actions={canWrite&&<span className="row gap"><input list="fs-adv-names" placeholder="Supervisor name" value={pick} onChange={e=>Pk(e.target.value)}/><datalist id="fs-adv-names">{supervisors.map((x:any)=><option key={x.id} value={x.name}>{x.code} · PC {x.pc_name}</option>)}</datalist>
   <button className="soft" onClick={()=>{const x=supervisors.find((y:any)=>y.name.toLowerCase()===pick.trim().toLowerCase());x?A(x):window.alert('Pick a saved field supervisor from the list first.')}}><Plus size={14}/>Record advance</button></span>}>
  <div className="row gap" style={{marginBottom:8}}><label className="small"><input type="checkbox" checked={all} onChange={e=>setAll(e.target.checked)}/> Show fully adjusted and cancelled advances too</label><span className="muted small">Outstanding: <b>{inr(String(total))}</b></span></div>
  <ErrorText e={err}/>
  <DataTable rows={items} cols={[{key:'supervisor_name',label:'Supervisor',render:(r:any)=><>{r.supervisor_name}<small>{r.supervisor_code} · PC {r.pc_name||'—'}</small></>},
   {key:'date',label:'Given on',date:true},{key:'amount',label:'Amount',money:true},{key:'adjusted',label:'Taken off sheets',money:true},{key:'recovered',label:'Returned',render:(r:any)=>Number(r.recovered)>0?<>{inr(r.recovered)}{(r.returns||[]).map((x:any,i:number)=><small key={i}>{ddmmyyyy(x.date)}{x.mode?' · '+x.mode:''}</small>)}</>:'—',num:true},{key:'outstanding',label:'Still to adjust',money:true},
   {key:'reference',label:'Reference',render:(r:any)=><>{r.instant_sheet?<span className="pill blue">Paid now</span>:null} {r.reference||'—'}<small>{[r.mode&&modeLabel(r.mode),r.paid_from,r.note].filter(Boolean).join(' · ')}</small></>},
   {key:'against',label:'Taken off on',render:(r:any)=>r.cancelled?<span className="pill grey">Cancelled: {r.cancel_reason}</span>:(r.against||[]).map((j:any)=><small key={j.sheet}>{inr(j.amount)} on sheet {ddmmyyyy(j.period_start)}–{ddmmyyyy(j.period_end)}</small>)},
   {key:'id',label:'',render:(r:any)=>canWrite&&!r.cancelled?<span className="row gap">{Number(r.outstanding)>0&&<button className="textbtn small" onClick={()=>Ret({adv:r,amount:'',rdate:today(),mode:'',reference:''})}>Money returned</button>}{!(r.against||[]).length&&!Number(r.recovered)&&<Busy cls="textbtn danger small" label="Cancel" run={async()=>{const reason=window.prompt('Cancel this advance entry? Type the reason (for example: entered twice).');if(!reason)return;await api(`supervisor-expenses/advances/${r.id}/cancel`,{reason});await load()}}/>}</span>:null}]}
   empty="No advances outstanding."/>
  {ret&&<Modal title={`Advance money returned by ${ret.adv.supervisor_name}`} sub={`Advance of ${inr(ret.adv.amount)} given ${ddmmyyyy(ret.adv.date)}; ${inr(ret.adv.outstanding)} not yet spent or returned.`} onClose={()=>Ret(null)}>
   <div className="pad"><div className="fields">
    <L label="Returned on"><input type="date" value={ret.rdate||today()} onChange={e=>Ret({...ret,rdate:e.target.value})}/></L>
    <L label="Amount returned (₹)"><input inputMode="decimal" value={ret.amount} onChange={e=>Ret({...ret,amount:e.target.value})} placeholder={`${ret.adv.outstanding} (all)`}/></L>
    <L label="How (optional)"><input value={ret.mode} onChange={e=>Ret({...ret,mode:e.target.value})} placeholder="cash, GPay, bank"/></L>
    <L label="Reference (optional)"><input value={ret.reference} onChange={e=>Ret({...ret,reference:e.target.value})}/></L>
   </div><ErrorText e={rerr}/></div>
   <footer><button className="soft" onClick={()=>Ret(null)}>Cancel</button><button className="primary" onClick={async()=>{RE('');try{await api(`supervisor-expenses/advances/${ret.adv.id}/return`,{date:ret.rdate||today(),amount:ret.amount,mode:ret.mode,reference:ret.reference});Ret(null);await load()}catch(x:any){RE(x.message)}}}>Save</button></footer>
  </Modal>}
  {add&&<AdvanceForm supervisor={add.id} name={add.name} close={()=>A(null)} saved={async()=>{A(null);Pk('');await load()}}/>}
 </Section>;
}
