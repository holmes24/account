import React,{useEffect,useMemo,useState} from 'react';
import {Plus,Download,Pencil,UsersRound,X,History,Upload,GitCompare} from 'lucide-react';
import {api,sum,Modal} from './lib';
import {DataTable,useLoad,Section,Note,ErrorText,Busy,L,inr,stamp,ddmmyyyy,Pill} from './workbench';
import {FieldTeam} from './field-team';
import {PayPanel,StatePill,STATE_LABEL} from './supervisor-pay';
import {Settlement,AdvancesSection} from './supervisor-settlement';

/* Field supervisor expense sheets, entered by hand from the paper form. */
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const monthRange=()=>{const d=new Date();const y=d.getFullYear(),m=d.getMonth();const last=new Date(y,m+1,0).getDate();const mm=String(m+1).padStart(2,'0');return [`${y}-${mm}-01`,`${y}-${mm}-${last}`]};
const blankLine=(date='')=>({key:Math.random(),date,description:'',amounts:{},payment_mode:'',note:''});
const lineTotal=(l:any)=>sum(Object.values(l.amounts||{}).filter((v:any)=>v!==''&&!isNaN(Number(v))) as any[]);
const DEC=/^\d+(\.\d+)?$/;
const KM_CATS=['Petrol','Auto'],QTY_CATS=['Room accessories','Water bottle'];
const cutTotal=(l:any)=>sum(Object.values(l.details?.cuts||{}).filter((v:any)=>DEC.test(v)) as any[]);
const BIG=10000;
const bigAmounts=(lines:any[])=>lines.flatMap((l:any)=>Object.entries(l.amounts||{}).filter(([_c,v]:any)=>DEC.test(v)&&Number(v)>BIG).map(([c,v]:any)=>`₹${Number(v).toLocaleString('en-IN')} under ${c}${l.date?' on '+ddmmyyyy(l.date):''}`));
const shortMode=(m:string)=>!m?'':/company/i.test(m)?'Paid by company QR':/^own/i.test(m)?'Paid by supervisor (QR/UPI)':m;

/** The grid laid out like the paper form: one column per category, a row per dated item. */
function LinesGrid({lines,set,categories,modes,period,suggest}:any){
 const [all,A]=useState(false);
 const used=categories.filter((c:string)=>lines.some((l:any)=>l.amounts?.[c]));
 const shown=all?categories:Array.from(new Set(['Xerox','Travelling','Water bottle','Auto','Hotel / Lodge','Fooding','Other',...used])).filter((c:any)=>categories.includes(c));
 const sug=(l:any,c:string)=>l.id&&suggest?.[l.id]?.[c];
 const setCut=(i:number,l:any,c:string,v:string)=>{const cuts={...(l.details?.cuts||{}),[c]:v};if(!v)delete cuts[c];upd(i,{details:{...l.details,cuts}})};
 const order=categories.filter((c:string)=>shown.includes(c));
 const upd=(i:number,patch:any)=>set(lines.map((l:any,j:number)=>j===i?{...l,...patch}:l));
 const totals=Object.fromEntries(order.map((c:string)=>[c,sum(lines.map((l:any)=>DEC.test(l.amounts?.[c]||'')?l.amounts[c]:'0'))]));
 return <div>
  <div className="row gap" style={{justifyContent:'space-between',margin:'6px 0'}}><b>Line items</b><label className="small"><input type="checkbox" checked={all} onChange={e=>A(e.target.checked)}/> Show all {categories.length} categories</label></div>
  <div className="dt-wrap"><table className="dt fs-grid"><thead><tr><th>Date</th><th>Description</th>{order.map((c:string)=><th key={c} className="num">{c}</th>)}<th className="num">Total</th><th className="num">Deduction</th><th>Who paid</th><th>Notes</th><th></th></tr></thead>
  <tbody>{lines.map((l:any,i:number)=><tr key={l.id||l.key}>
   <td><input type="date" value={l.date} min={period?.[0]} max={period?.[1]} onChange={e=>upd(i,{date:e.target.value})}/></td>
   <td><input value={l.description} onChange={e=>upd(i,{description:e.target.value})} placeholder="What was it for"/></td>
   {order.map((c:string)=><td key={c}><input className={'num'+(l.amounts?.[c]&&(!DEC.test(l.amounts[c])||Number(l.amounts[c])>BIG)?' bad':'')} title={DEC.test(l.amounts?.[c]||'')&&Number(l.amounts[c])>BIG?'Large amount: check it against the bill':undefined} inputMode="decimal" value={l.amounts?.[c]||''} onChange={e=>upd(i,{amounts:{...l.amounts,[c]:e.target.value.trim()}})}/>
    {KM_CATS.includes(c)&&(l.amounts?.[c]||(c==='Auto'&&l.details?.km&&!KM_CATS.some(k=>l.amounts?.[k])))&&<label className="fs-sub"><span>Km</span><input className={'num'+(!l.details?.km?' need':'')} inputMode="decimal" placeholder="km" value={l.details?.km||''} onChange={e=>upd(i,{details:{...l.details,km:e.target.value.trim()}})}/></label>}
    {QTY_CATS.includes(c)&&(l.amounts?.[c]||l.details?.qty)&&<label className="fs-sub"><span>Qty</span><input className="num" inputMode="decimal" placeholder="units" value={l.details?.qty||''} onChange={e=>upd(i,{details:{...l.details,qty:e.target.value.trim()}})}/></label>}
    {c==='Auto'&&l.amounts?.Auto&&<label className="fs-sub fs-tick"><input type="checkbox" checked={!!l.details?.separate_auto} onChange={e=>upd(i,{details:{...l.details,separate_auto:e.target.checked}})}/><span>Separate auto</span></label>}
    {l.amounts?.[c]&&<label className="fs-sub fs-cut" title="Amount you cut from this claim (marked in red on paper)"><span>Less</span><input className="num" inputMode="decimal" placeholder="0" value={l.details?.cuts?.[c]||''} onChange={e=>setCut(i,l,c,e.target.value.trim())}/>{Number(sug(l,c))>0&&!l.details?.cuts?.[c]&&<button type="button" className="textbtn small" title="Rate master suggests this cut" onClick={()=>setCut(i,l,c,String(sug(l,c)))}>{sug(l,c)}?</button>}</label>}</td>)}
   <td className="num"><b>{inr(lineTotal(l))}</b></td>
   <td className="num fs-cutcell">{cutTotal(l)>0?<><b>− {inr(cutTotal(l))}</b><input value={l.details?.cut_reason||''} onChange={e=>upd(i,{details:{...l.details,cut_reason:e.target.value}})} placeholder="Why? e.g. 1.4 km by chart"/></>:''}</td>
   <td><input list="fs-modes" value={l.payment_mode} onChange={e=>upd(i,{payment_mode:e.target.value})} placeholder="Who paid? e.g. Company QR"/></td>
   <td><input value={l.note} onChange={e=>upd(i,{note:e.target.value})}/></td>
   <td><button type="button" className="textbtn danger" title="Remove line" onClick={()=>set(lines.filter((_:any,j:number)=>j!==i))}><X size={14}/></button></td>
  </tr>)}</tbody>
  <tfoot><tr><td></td><td><b>Total</b></td>{order.map((c:string)=><td key={c} className="num"><b>{inr(totals[c])}</b></td>)}<td className="num"><b>{inr(sum(lines.map(lineTotal)))}</b></td><td className="num"><b>{sum(lines.map(cutTotal))>0?'− '+inr(sum(lines.map(cutTotal))):''}</b></td><td colSpan={3}></td></tr></tfoot></table></div>
  <p className="muted small">Under each amount, <b>Less</b> is your deduction on it (the red cut on paper), for example 24 on an auto claim of 60. Petrol and Auto also get a <b>Km</b> box for the Tracko-field distance; room accessories get a <b>Qty</b> box. Where Rate master suggests a cut, it shows as a small number with a question mark: press it to use it. Only the deductions you enter reduce the payable.</p>
  <datalist id="fs-modes">{modes.map((m:string)=><option key={m} value={m}/>)}</datalist>
  <button type="button" className="soft small mt" onClick={()=>set([...lines,blankLine(lines[lines.length-1]?.date||'')])}><Plus size={14}/>Add line</button>
 </div>;
}

const cleanLines=(lines:any[])=>lines.filter(l=>l.date||l.description||Object.values(l.amounts||{}).some(Boolean)).map(l=>({id:l.id,date:l.date,description:l.description,payment_mode:l.payment_mode,note:l.note,details:Object.fromEntries(Object.entries(l.details||{}).filter(([,v])=>v!==''&&v!==false&&v!==undefined)),amounts:Object.fromEntries(Object.entries(l.amounts||{}).filter(([,v])=>v!==''&&v!==undefined))}));

/** Enter a bill. If the supervisor already has a sheet for the period, the lines are added to it. */
/** Typed names, as on the paper form. Matches a supervisor already saved (same name and PC), else a new one is added on save. */
function WhoFields({opts,who,set,withContact=true}:any){
 const match=(name:string,pc:string)=>{const n=name.trim().toLowerCase();const hits=opts.supervisors.filter((x:any)=>x.name.toLowerCase()===n);return hits.find((x:any)=>!pc.trim()||x.pc_name.toLowerCase()===pc.trim().toLowerCase())||null};
 const onName=(v:string)=>{const m=match(v,'');set(m?{...who,name:v,phone:who.phone||m.phone,ulb:who.ulb||m.ulb,pc_name:who.pc_name||m.pc_name}:{...who,name:v})};
 const m=who.name.trim()?match(who.name,who.pc_name):null;
 return <>
  <div className="fields six">
   <L label="Field supervisor name"><input list="fs-names" value={who.name} onChange={e=>onName(e.target.value)} placeholder="Type the name"/></L>
   {withContact&&<L label="Contact number (optional)"><input value={who.phone} onChange={e=>set({...who,phone:e.target.value})} inputMode="tel"/></L>}
   <L label="ULB"><input list="fs-ulbs" value={who.ulb} onChange={e=>set({...who,ulb:e.target.value})} placeholder="Type the ULB"/></L>
   <L label="Project Coordinator (PC)"><input list="fs-pcs" value={who.pc_name} onChange={e=>set({...who,pc_name:e.target.value})} placeholder="Type the PC's name"/></L>
  </div>
  <datalist id="fs-names">{[...new Set(opts.supervisors.map((x:any)=>x.name))].map((x:any)=><option key={x} value={x}/>)}</datalist>
  {who.name.trim()&&<p className="muted small">{m?`Already saved as ${m.code}${m.pc_name?' under PC '+m.pc_name:''}.`:'New field supervisor: they will be saved with their own ID when you save.'}</p>}
 </>;
}
const resolveWho=(who:any)=>api('supervisor-expenses/resolve',{fs_name:who.name,pc_name:who.pc_name,ulb:who.ulb,phone:who.phone});
const presetWho=(opts:any,preset:any)=>{const x=preset?.supervisor&&opts.supervisors.find((s:any)=>s.id===Number(preset.supervisor));return {name:x?.name||'',phone:x?.phone||'',ulb:x?.ulb||'',pc_name:x?.pc_name||''}};

function BillForm({opts,close,saved,preset}:any){
 const [start0,end0]=monthRange();
 const [who,Who]=useState<any>(()=>presetWho(opts,preset));
 const [p,P]=useState({period_start:preset?.period_start||start0,period_end:preset?.period_end||end0,submitted_on:today(),bill:''});
 const [lines,setLines]=useState<any[]>([blankLine()]);
 const [existing,X]=useState<any>(null),[err,E]=useState(''),[busy,B]=useState(false);
 const [overlaps,O]=useState<any[]>([]),[into,Into]=useState<string>('');
 const picked=who.name.trim()?opts.supervisors.find((x:any)=>x.name.toLowerCase()===who.name.trim().toLowerCase()&&(!who.pc_name.trim()||x.pc_name.toLowerCase()===who.pc_name.trim().toLowerCase())):null;
 const sup=picked?String(picked.id):'';
 useEffect(()=>{X(null);O([]);Into('');if(!sup||!p.period_start||!p.period_end)return;api(`supervisor-expenses/find?supervisor=${sup}&start=${p.period_start}&end=${p.period_end}`).then(r=>{X(r.sheet);O(r.overlaps||[]);Into(r.overlaps?.length?String(r.overlaps[0].id):'')}).catch(()=>{})},[sup,p.period_start,p.period_end]);
 const save=async()=>{
  E('');const body:any={...p,lines:cleanLines(lines)};
  if(!who.name.trim()){E("Type the field supervisor's name.");return}
  if(existing)body.version=existing.version;
  else if(overlaps.length){if(into==='separate')body.overlap='separate';else body.into_sheet=Number(into)}
  B(true);try{const w=await resolveWho(who);body.supervisor=w.supervisor;const r=await api('supervisor-expenses',body);saved(r)}catch(x:any){E(x.message)}finally{B(false)}
 };
 return <Modal title="Enter supervisor bill" sub="From the paper expense form. A bill for the same supervisor and period is added to the existing sheet." onClose={close} wide>
  <div className="pad">
   <WhoFields opts={opts} who={who} set={Who}/>
   <div className="fields six">
    <L label="Expense period from"><input type="date" value={p.period_start} onChange={e=>P({...p,period_start:e.target.value})}/></L>
    <L label="Expense period to"><input type="date" value={p.period_end} onChange={e=>P({...p,period_end:e.target.value})}/></L>
    <L label="Submitted on"><input type="date" value={p.submitted_on} onChange={e=>P({...p,submitted_on:e.target.value})}/></L>
    <L label="Bill reference (optional)"><input value={p.bill} onChange={e=>P({...p,bill:e.target.value})} placeholder="e.g. Bill 2, 15 Nov"/></L>
   </div>
   {existing?<Note kind="warn">This supervisor already has a sheet for this period. These lines will be added to it, and the change is kept in its history.</Note>:overlaps.length?<Note kind="warn"><b>{who.name} already has a sheet for {overlaps.map((o:any)=>`${ddmmyyyy(o.period_start)} to ${ddmmyyyy(o.period_end)}`).join(', ')}, which overlaps these dates.</b> Two sheets for the same days can lead to paying twice. What should happen to these lines?<div className="fs-choice">{overlaps.map((o:any)=><label key={o.id}><input type="radio" checked={into===String(o.id)} onChange={()=>Into(String(o.id))}/> Add them to the sheet for {ddmmyyyy(o.period_start)} to {ddmmyyyy(o.period_end)} (recommended)</label>)}<label><input type="radio" checked={into==='separate'} onChange={()=>Into('separate')}/> Keep a separate sheet for {ddmmyyyy(p.period_start)} to {ddmmyyyy(p.period_end)}</label></div></Note>:who.name.trim()&&<Note>A new sheet will be created for this period.</Note>}
   {bigAmounts(lines).length>0&&<Note kind="warn">Please check {bigAmounts(lines).length===1?'this large amount':'these large amounts'} against the bill: {bigAmounts(lines).join('; ')}. One extra zero is an easy slip (₹1,00,000 instead of ₹10,000).</Note>}
   <LinesGrid lines={lines} set={setLines} categories={opts.categories} modes={opts.payment_modes} period={[p.period_start,p.period_end]}/>
   <ErrorText e={err}/>
  </div>
  <footer><button className="soft" onClick={close}>Cancel</button><button className="primary" disabled={busy} onClick={save}>{busy?'Saving…':existing||(overlaps.length&&into!=='separate')?'Add to existing sheet':'Save sheet'}</button></footer>
 </Modal>;
}

function HistoryList({items}:any){
 return <div>{items.map((h:any,i:number)=>{const d=h.detail||{};return <div key={i} className="history" style={{alignItems:'flex-start'}}><History size={15}/><div style={{flex:1}}>
  <b>{h.event}</b> <span className="muted small">{stamp(h.time)} · {h.actor||'—'}</span>
  {typeof d==='string'?<small>{d}</small>:<>
   {d.reason&&<small>Reason: {d.reason}</small>}
   {d.bill&&<small>Bill: {d.bill}</small>}
   {d.amount&&<small>{d.lines} line{d.lines>1?'s':''}, {inr(d.amount)}</small>}
   {d.total_before!==undefined&&<small>Total {inr(d.total_before)} → {inr(d.total_after)}</small>}
   {(d.header||[]).map((x:string,j:number)=><small key={'h'+j}>Changed {x}</small>)}
   {(d.added||[]).map((x:string,j:number)=><small key={'a'+j}>+ {x}</small>)}
   {(d.changed||[]).map((x:any,j:number)=><small key={'c'+j}>~ {x.before} → {x.after}</small>)}
   {(d.removed||[]).map((x:string,j:number)=><small key={'r'+j}>− {x}</small>)}
  </>}
 </div></div>})}</div>;
}

/** Merge this sheet into another sheet of the same supervisor, or delete it (for a test or duplicate sheet). */
function MergeOrDelete({s,id,changed,close,open}:any){
 const [into,I]=useState<string>(s.overlaps?.[0]?String(s.overlaps[0].id):s.others?.[0]?String(s.others[0].id):'');
 const [err,E]=useState('');
 const target=(s.others||[]).find((o:any)=>String(o.id)===into);
 return <div className="panel pad mt">
  <h3>Merge or delete this sheet</h3>
  {s.others?.length>0?<div className="row gap" style={{alignItems:'end',flexWrap:'wrap'}}>
   <L label={`Move all ${s.lines.length} line${s.lines.length===1?'':'s'} of this sheet into`}><select value={into} onChange={e=>I(e.target.value)}>{s.others.map((o:any)=><option key={o.id} value={o.id}>{s.name}'s sheet for {ddmmyyyy(o.period_start)} to {ddmmyyyy(o.period_end)}</option>)}</select></L>
   <Busy cls="soft" label="Merge sheets" run={async()=>{E('');if(!window.confirm(`Move all lines of this sheet (${ddmmyyyy(s.period_start)} to ${ddmmyyyy(s.period_end)}, ${inr(s.total)}) into the sheet for ${ddmmyyyy(target.period_start)} to ${ddmmyyyy(target.period_end)}? This sheet is then removed; the move is kept in the other sheet's history.`))return;
    try{const r=await api(`supervisor-expenses/${id}/merge`,{into:Number(into),version:s.version,into_version:target.version});changed();open(r.id)}catch(x:any){E(x.message)}}}/>
  </div>:<p className="muted small">{s.name} has no other sheet to merge with.</p>}
  <ErrorText e={err}/>
  <div className="row gap mt"><Busy cls="textbtn danger" label="Delete this sheet" run={async()=>{const reason=window.prompt('Delete this sheet and all its lines? Type the reason (for example "test entry"). It is kept in the audit log.');if(!reason)return;await api(`supervisor-expenses/${id}/delete`,{reason});changed();close()}}/><span className="muted small">For a test or duplicate sheet. Uploaded supervisor sheets are kept.</span></div>
 </div>;
}

function SheetView({id,opts,close,changed,addBill,canWrite,upload,compare,reopen,user}:any){
 const [s,err,load]=useLoad<any>('supervisor-expenses/'+id);
 const [ups]=useLoad<any>('supervisor-expenses/uploads?sheet='+id);
 const [edit,Ed]=useState<any>(null);
 const [e2,E2]=useState('');
 if(!s)return <Modal title="Supervisor expense sheet" onClose={close} wide><div className="pad">{err?<ErrorText e={err}/>:'Loading…'}</div></Modal>;
 const used=opts.categories.filter((c:string)=>Number(s.category_totals[c])>0);
 const suggest:any={};Object.entries(s.checks?.lines||{}).forEach(([lid,rs]:any)=>rs.forEach((r:any)=>{if(Number(r.over)>0){(suggest[lid]=suggest[lid]||{})[r.category]=r.over}}));
 const startEdit=()=>Ed({h:{period_start:s.period_start,period_end:s.period_end,submitted_on:s.submitted_on,name:s.name,phone:s.phone,ulb:s.ulb,pc_name:s.pc_name,note:s.note,reason:''},lines:s.lines.map((l:any)=>({...l,key:l.id}))});
 const saveEdit=async()=>{E2('');try{await api('supervisor-expenses/'+id,{...edit.h,version:s.version,lines:cleanLines(edit.lines)});Ed(null);await load();changed()}catch(x:any){E2(x.message)}};
 return <Modal title={`${s.name} · ${ddmmyyyy(s.period_start)} to ${ddmmyyyy(s.period_end)}`} sub={`Supervisor ID ${s.supervisor_code} · ${s.ulb||'No ULB'} · PC ${s.pc_name||'—'} · ${s.phone||'no contact'} · submitted ${ddmmyyyy(s.submitted_on)}`} onClose={close} wide>
  <div className="pad">
   {edit?<>
    <div className="fields six">
     <L label="Name"><input value={edit.h.name} onChange={e=>Ed({...edit,h:{...edit.h,name:e.target.value}})}/></L>
     <L label="Contact"><input value={edit.h.phone} onChange={e=>Ed({...edit,h:{...edit.h,phone:e.target.value}})}/></L>
     <L label="ULB"><input list="fs-ulbs" value={edit.h.ulb} onChange={e=>Ed({...edit,h:{...edit.h,ulb:e.target.value}})}/></L>
     <L label="Project Coordinator (PC)"><input list="fs-pcs" value={edit.h.pc_name} onChange={e=>Ed({...edit,h:{...edit.h,pc_name:e.target.value}})}/></L>
     <L label="Submitted on"><input type="date" value={edit.h.submitted_on} onChange={e=>Ed({...edit,h:{...edit.h,submitted_on:e.target.value}})}/></L>
     <L label="Period from"><input type="date" value={edit.h.period_start} onChange={e=>Ed({...edit,h:{...edit.h,period_start:e.target.value}})}/></L>
     <L label="Period to"><input type="date" value={edit.h.period_end} onChange={e=>Ed({...edit,h:{...edit.h,period_end:e.target.value}})}/></L>
     <L label="Sheet note"><input value={edit.h.note} onChange={e=>Ed({...edit,h:{...edit.h,note:e.target.value}})}/></L>
     <L label="Reason for change"><input value={edit.h.reason} onChange={e=>Ed({...edit,h:{...edit.h,reason:e.target.value}})} placeholder="e.g. bill amount corrected"/></L>
    </div>
    <p className="muted small">Name, contact, ULB and PC here change this sheet only. To change the supervisor everywhere, use “PCs and field supervisors”.</p>
    <LinesGrid lines={edit.lines} set={(l:any)=>Ed({...edit,lines:l})} categories={opts.categories} modes={opts.payment_modes} period={[edit.h.period_start,edit.h.period_end]} suggest={suggest}/>
    {Object.keys(suggest).length>0&&<button className="soft small" onClick={()=>Ed({...edit,lines:edit.lines.map((l:any)=>{const g=suggest[l.id];if(!g)return l;const cuts={...(l.details?.cuts||{})};Object.entries(g).forEach(([c,v]:any)=>{if(!cuts[c])cuts[c]=String(v)});return {...l,details:{...l.details,cuts,cut_reason:l.details?.cut_reason||'As per Rate master'}}})})}>Use all Rate master suggestions</button>}
    <ErrorText e={e2}/>
    <div className="row gap mt"><button className="primary" onClick={saveEdit}>Save changes</button><button className="soft" onClick={()=>{Ed(null);E2('')}}>Cancel</button></div>
   </>:<>
    {canWrite&&s.pay?.status!=='Draft'&&<div className="row gap" style={{marginBottom:12,alignItems:'center'}}>
     <a className="soft" href={`/api/supervisor-expenses/${id}/xlsx`}><Download size={14}/>Download Excel</a>
     <span className="muted small">{s.pay?.status==='Rejected'?'This sheet is rejected.':s.pay?.status==='Approved'?'This sheet is approved, so it is locked.':'This sheet is waiting for approval, so it is locked.'} To change a bill, return it to draft below{s.pay?.status==='Approved'?' (only while nothing is paid)':''}.</span>
    </div>}
    {canWrite&&s.pay?.status==='Draft'&&<div className="row gap" style={{marginBottom:12}}>
     <button className="soft" onClick={()=>addBill({supervisor:s.supervisor,period_start:s.period_start,period_end:s.period_end})}><Plus size={14}/>Add another bill</button>
     <button className="soft" onClick={()=>upload({supervisor:s.supervisor,period_start:s.period_start,period_end:s.period_end})}><Upload size={14}/>Compare with supervisor's sheet</button>
     <button className="soft" onClick={startEdit}><Pencil size={14}/>Correct this sheet</button>
     <a className="soft" href={`/api/supervisor-expenses/${id}/xlsx`}><Download size={14}/>Download Excel</a>
    </div>}
    {s.checks?.flagged>0&&<Note kind="warn">{s.checks.flagged} line{s.checks.flagged===1?' needs':'s need'} checking: see the “Check” column. Nothing is deducted until you enter it: press “Correct this sheet” and type the cut in the Less box under the amount.{s.checks.provisional?' Some rules are still waiting for Signatory approval in Rate master.':''}</Note>}
    {s.overlaps?.length>0&&<Note kind="warn"><b>{s.name} has another sheet for overlapping dates: {s.overlaps.map((o:any)=>`${ddmmyyyy(o.period_start)} to ${ddmmyyyy(o.period_end)}`).join(', ')}.</b> Merge them below so the same expenses are not paid twice.</Note>}
    {s.note&&<Note>{s.note}</Note>}
    <Settlement s={s} id={id} canWrite={canWrite} changed={async()=>{await load();changed()}}/>
    <PayPanel s={s} id={id} user={user} canWrite={canWrite} compare={compare} changed={async()=>{await load();changed()}}/>
    <h3 className="mt">Expense lines</h3>
    <div className="dt-wrap fs-sheet"><table className="dt"><thead><tr><th>Date</th><th>Description</th>{used.map((c:string)=><th key={c} className="num">{c}</th>)}<th className="num">Total</th><th>Check</th></tr></thead>
     <tbody>{s.lines.map((l:any)=>{const ck=(s.checks?.lines?.[l.id]||[]);const extra=[l.details?.km&&l.details.km+' km',l.details?.qty&&'qty '+l.details.qty,l.details?.separate_auto&&'separate auto'].filter(Boolean).join(' · ');
      const flags=ck.flatMap((c:any)=>[...(Number(c.over)>0&&!l.details?.cuts?.[c.category]?[`${c.category}: Rate master allows ${inr(c.eligible)}, so it suggests cutting ${inr(c.over)}`]:[]),...c.issues]);
      const ADV='Auto was not paid by QR (QR is preferred).';const real=flags.filter((f:string)=>f!==ADV);
      return <tr key={l.id} className={real.length?'fs-flagged':''}><td>{ddmmyyyy(l.date)}</td><td>{l.description||'—'}<small>{[shortMode(l.payment_mode),extra,l.note].filter(Boolean).join(' · ')}</small></td>{used.map((c:string)=><td key={c} className="num">{l.amounts[c]?inr(l.amounts[c]):''}{l.details?.cuts?.[c]&&<small className="fs-red">− {inr(l.details.cuts[c])}</small>}</td>)}<td className="num"><b>{inr(l.total)}</b>{cutTotal(l)>0&&<small className="fs-red">− {inr(cutTotal(l))}{l.details?.cut_reason?' · '+l.details.cut_reason:''}</small>}</td>
      <td className="fs-check">{real.length?real.map((t:string,k:number)=><span key={k} className="fs-flag">⚠ {t}</span>):<span className="fs-ok">✓ OK</span>}{flags.includes(ADV)&&<small className="muted">Paid in cash, not QR</small>}</td></tr>})}</tbody>
     <tfoot><tr><td></td><td><b>Total</b></td>{used.map((c:string)=><td key={c} className="num"><b>{inr(s.category_totals[c])}</b></td>)}<td className="num"><b>{inr(s.total)}</b></td><td></td></tr></tfoot></table></div>
    <h3 className="mt">Category totals</h3>
    <div className="fs-cats">{used.map((c:string)=><div key={c} className={Number(s.category_totals[c])>0?'':'muted'}><span>{c}</span><b>{inr(s.category_totals[c])}</b></div>)}<div className="fs-grand"><span>Grand total</span><b>{inr(s.total)}</b></div></div>
    {canWrite&&s.pay?.status==='Draft'&&<MergeOrDelete s={s} id={id} changed={changed} close={close} open={reopen}/>}
    {ups?.items?.length>0&&(()=>{const row=(x:any)=><div key={x.id} className="history"><GitCompare size={15}/><div style={{flex:1}}><b>{x.file_name}</b> <span className="muted small">uploaded {stamp(x.received)}{x.settled_at?' · final sheet saved '+stamp(x.settled_at):''}</span></div>{upPill(x.status)}<button className="textbtn small" onClick={()=>compare(x.id)}>Open comparison</button></div>;
     const [latest,...older]=ups.items;return <><h3 className="mt">Supervisor's uploaded sheet</h3>{row(latest)}{older.length>0&&<details className="mt"><summary className="muted small">Earlier uploads ({older.length}) — kept for reference</summary>{older.map(row)}</details>}</>})()}
    <h3 className="mt">History</h3>
    <HistoryList items={s.history}/>
   </>}
  </div>
 </Modal>;
}

/** Upload the supervisor's own Excel sheet. It is kept as received and compared with what is recorded. */
function UploadForm({opts,preset,close,saved}:any){
 const [start0,end0]=monthRange();
 const [who,Who]=useState<any>(()=>presetWho(opts,preset));
 const [p,P]=useState({period_start:preset?.period_start||start0,period_end:preset?.period_end||end0});
 const [file,F]=useState<File|null>(null),[err,E]=useState(''),[busy,B]=useState(false);
 const go=async()=>{E('');if(!who.name.trim()||!file){E("Type the field supervisor's name and choose the Excel file.");return}
  B(true);let sup='';try{sup=String((await resolveWho(who)).supervisor)}catch(x:any){E(x.message);B(false);return}
  const fd=new FormData();fd.append('supervisor',sup);fd.append('period_start',p.period_start);fd.append('period_end',p.period_end);fd.append('file',file);
  B(true);try{const r=await api('supervisor-expenses/uploads',fd);saved(r.id)}catch(x:any){E(x.message)}finally{B(false)}};
 return <Modal title="Upload supervisor's expense sheet" sub="The file is kept exactly as received and compared line by line with the expenses already recorded from bills or by hand." onClose={close} wide>
  <div className="pad">
   <WhoFields opts={opts} who={who} set={Who} withContact={false}/>
   <div className="fields six">
    <L label="Expense period from"><input type="date" value={p.period_start} onChange={e=>P({...p,period_start:e.target.value})}/></L>
    <L label="Expense period to"><input type="date" value={p.period_end} onChange={e=>P({...p,period_end:e.target.value})}/></L>
    <L label="Excel file (.xlsx)" wide><input type="file" accept=".xlsx" onChange={e=>F(e.target.files?.[0]||null)}/></L>
   </div>
   <p className="muted small">The sheet needs a Date column and either one column per category (Petrol, Xerox, Travelling, …) like the paper form, or Category and Amount columns. A sheet's “Download Excel” file works as a template.</p>
   <ErrorText e={err}/>
  </div>
  <footer><button className="soft" onClick={close}>Cancel</button><button className="primary" disabled={busy} onClick={go}>{busy?'Comparing…':'Upload and compare'}</button></footer>
 </Modal>;
}

const UP_PILL:any={Settled:['good','Final sheet saved'],Replaced:['grey','Replaced by a later upload'],Open:['amber','To decide']};
const upPill=(st:string)=>{const [t,l]=UP_PILL[st]||['grey',st];return <span className={'pill '+t}>{l}</span>};
const KIND_TONE:any={'Match':'good','Amount differs':'amber','Only in upload':'blue','Only in records':'red','Outside period':'grey'};
const KIND_LABEL:any={'Match':'Same','Amount differs':'Different amount','Only in upload':'Only on supervisor\'s sheet','Only in records':'Not on supervisor\'s sheet','Outside period':'Outside the period'};
const CHOICE_LABEL:any={keep:'Keep',exclude:'Leave out',recorded:'Use our amount',uploaded:'Use supervisor\'s amount',custom:'Type the amount',include:'Add to final sheet'};
const CHOICES:any={'Match':['keep','exclude'],'Amount differs':['recorded','uploaded','custom','exclude'],'Only in upload':['include','exclude'],'Only in records':['include','exclude'],'Outside period':['exclude']};

function CompareView({id,close,changed,canWrite,openSheet}:any){
 const [d,err,load]=useLoad<any>('supervisor-expenses/uploads/'+id);
 const [x,X]=useState<any>(null);const data=x||d;
 const [kind,K]=useState(''),[e2,E2]=useState(''),[reason,R]=useState(''),[draft,Dr]=useState<any>({});
 const decide=async(decisions:any)=>{E2('');try{X(await api(`supervisor-expenses/uploads/${id}/decide`,{decisions}))}catch(e:any){E2(e.message)}};
 if(!data)return <Modal title="Compare supervisor sheet" onClose={close} wide><div className="pad">{err?<ErrorText e={err}/>:'Loading…'}</div></Modal>;
 const open=data.status==='Open'&&canWrite;
 const rowsShown=data.rows.filter((r:any)=>!kind||r.kind===kind||(kind==='Undecided'&&!r.decision));
 const used=data.categories.filter((c:string)=>Number(data.recorded_totals[c])||Number(data.uploaded_totals[c])||Number(data.final_totals[c]));
 const bulk=(k:string,choice:string)=>decide(Object.fromEntries(data.rows.filter((r:any)=>r.kind===k).map((r:any)=>[r.id,{choice}])));
 const diff=(r:any)=>r.recorded&&r.uploaded?sum([r.uploaded.amount,'-'+r.recorded.amount]):'';
 return <Modal title={`${data.supervisor_name} · ${ddmmyyyy(data.period_start)} to ${ddmmyyyy(data.period_end)}`} sub={`Supervisor's file ${data.file_name}, uploaded ${stamp(data.received)} by ${data.uploader_name||'—'} · ${data.status==='Settled'?'Final sheet saved':data.status==='Replaced'?'Replaced by a later upload':'Waiting for your decisions'}`} onClose={close} wide>
  <div className="pad">
   {data.stale&&<Note kind="warn">The recorded expenses changed after this sheet was uploaded. Compare again before settling (this clears the decisions). {open&&<Busy cls="textbtn" label="Compare again" run={async()=>{X(await api(`supervisor-expenses/uploads/${id}/recompare`,{}))}}/>}</Note>}
   {open&&<ol className="fs-steps"><li>Look at the coloured rows: they differ between our records (bills entered here) and the supervisor's sheet.</li><li>Pick a final decision for each one. Rows that are the same are kept automatically.</li><li>Check the totals at the bottom, then press <b>Save final sheet</b>.</li></ol>}
   <div className="row gap" style={{marginBottom:10}}>
    {[['','All',data.rows.length],...Object.entries(data.counts).filter(([,v]:any)=>v>0).map(([k,v])=>[k,KIND_LABEL[k],v]),['Undecided','Still to decide',data.undecided]].map(([k,l,n]:any)=><button key={l} className={'soft small'+(kind===k?' selected':'')} onClick={()=>K(k)}>{l} <b>{n}</b></button>)}
   </div>
   <div className="dt-wrap fs-sheet"><table className="dt"><thead><tr><th>Date</th><th>Result</th><th>Our records (bills)</th><th className="num">Our amount</th><th>Supervisor's sheet</th><th className="num">Supervisor's amount</th><th className="num">Difference</th><th>Final decision</th></tr></thead>
    <tbody>{rowsShown.map((r:any)=>{const dec=r.decision||{};const dd=draft[r.id]??dec.amount??'';return <tr key={r.id} className={!r.decision?'fs-undecided':''}>
     <td>{ddmmyyyy(r.date)}<small>{r.category}</small></td><td><span className={'pill '+KIND_TONE[r.kind]}>{KIND_LABEL[r.kind]}</span></td>
     <td>{r.recorded?<>{r.recorded.description||'—'}<small>{r.recorded.payment_mode}</small></>:'—'}</td><td className="num">{r.recorded?inr(r.recorded.amount):'—'}</td>
     <td>{r.uploaded?<>{r.uploaded.description||'—'}<small>Excel row {r.uploaded.row}{r.uploaded.payment_mode?' · '+r.uploaded.payment_mode:''}</small></>:'—'}</td><td className="num">{r.uploaded?inr(r.uploaded.amount):'—'}</td>
     <td className="num">{diff(r)?inr(diff(r)):''}</td>
     <td>{open?<span className="row gap"><select value={dec.choice||''} onChange={e=>decide({[r.id]:e.target.value?{choice:e.target.value,amount:e.target.value==='custom'?(dd||r.uploaded?.amount):undefined}:null})}>{!r.decision&&<option value="">Choose…</option>}{CHOICES[r.kind].map((c:string)=><option key={c} value={c}>{CHOICE_LABEL[c]}</option>)}</select>
      {dec.choice==='custom'&&<input className="fs-amt" inputMode="decimal" value={dd} onChange={e=>Dr({...draft,[r.id]:e.target.value})} onBlur={()=>draft[r.id]!==undefined&&decide({[r.id]:{choice:'custom',amount:draft[r.id],note:dec.note}})}/>}</span>
      :<span>{r.decision?CHOICE_LABEL[r.decision.choice]+(r.decision.choice==='custom'?' '+inr(r.decision.amount):''):'—'}</span>}</td>
    </tr>})}</tbody></table></div>
   {open&&<div className="row gap mt"><span className="muted small">Decide many at once:</span>
    {data.counts['Amount differs']>0&&<><button className="soft small" onClick={()=>bulk('Amount differs','recorded')}>Different amounts: use ours</button>
    <button className="soft small" onClick={()=>bulk('Amount differs','uploaded')}>Different amounts: use supervisor's</button></>}
    {data.counts['Only in upload']>0&&<button className="soft small" onClick={()=>bulk('Only in upload','include')}>Add all lines only on supervisor's sheet</button>}
    {data.counts['Only in records']>0&&<button className="soft small" onClick={()=>bulk('Only in records','include')}>Keep all our lines missing from their sheet</button>}</div>}
   <ErrorText e={e2}/>
   <h3 className="mt">Totals by category</h3>
   <div className="dt-wrap"><table className="dt"><thead><tr><th></th>{used.map((c:string)=><th key={c} className="num">{c}</th>)}<th className="num">Total</th></tr></thead><tbody>
    <tr><td>Our records (bills)</td>{used.map((c:string)=><td key={c} className="num">{inr(data.recorded_totals[c])}</td>)}<td className="num"><b>{inr(data.recorded_total)}</b></td></tr>
    <tr><td>Supervisor's sheet</td>{used.map((c:string)=><td key={c} className="num">{inr(data.uploaded_totals[c])}</td>)}<td className="num"><b>{inr(data.uploaded_total)}</b></td></tr>
    <tr className="fs-final"><td><b>Final sheet{data.undecided?' (so far)':''}</b></td>{used.map((c:string)=><td key={c} className="num"><b>{inr(data.final_totals[c])}</b></td>)}<td className="num"><b>{inr(data.final_total)}</b></td></tr>
   </tbody></table></div>
   <div className="row gap mt">
    <a className="soft" href={`/api/supervisor-expenses/uploads/${id}/file`}><Download size={14}/>Supervisor's original file</a>
    {open&&<><input placeholder="Note (optional), e.g. checked with PC" value={reason} onChange={e=>R(e.target.value)} style={{minWidth:260}}/>
     <Busy label={data.undecided?`Decide ${data.undecided} more row${data.undecided>1?'s':''} first`:'Save final sheet'} disabled={!!data.undecided||data.stale} run={async()=>{await api(`supervisor-expenses/uploads/${id}/settle`,{reason});await load();X(null);changed()}}/></>}
    {data.status==='Settled'&&<div className="fs-next"><div><b>✓ Comparison done.</b> Final sheet saved on {stamp(data.settled_at)}: {inr(data.final?.total)}. The supervisor's expense sheet now shows these final lines.<small>Next step: open the expense sheet and press <b>Send for approval</b>.</small></div>{data.sheet&&openSheet&&<button className="primary" onClick={()=>openSheet(data.sheet)}>Go to the expense sheet →</button>}</div>}
    {data.status==='Replaced'&&<Note kind="warn">A later upload of this sheet replaced this one, so nothing needs deciding here. It is kept for reference.</Note>}
   </div>
  </div>
 </Modal>;
}

export function SupervisorExpenses({user}:any){
 const canWrite=['Accounts','Signatory'].includes(user?.role);
 const [opts,_e,loadOpts]=useLoad<any>('supervisor-expenses/options');
 const [pc,Pc]=useState('');
 const [st,St]=useState('');
 const [list,err,load]=useLoad<any>('supervisor-expenses'+(pc?'?pc='+encodeURIComponent(pc):''),[pc]);
 const [m,M]=useState<any>(null);
 const [ups,_u,loadUps]=useLoad<any>('supervisor-expenses/uploads');
 const refresh=async()=>{await Promise.all([load(),loadOpts(),loadUps()])};
 const items=(list?.items||[]).filter((x:any)=>!st||x.state===st);
 const total=useMemo(()=>sum(items.map((x:any)=>x.total)),[items]);
 const payable=useMemo(()=>sum(items.map((x:any)=>x.payable||'0')),[items]);
 if(!opts)return <Section title="Supervisor expenses"><ErrorText e={_e}/>{!_e&&'Loading…'}</Section>;
 return <>
  <datalist id="fs-pcs">{opts.pcs.map((x:string)=><option key={x} value={x}/>)}</datalist>
  <datalist id="fs-ulbs">{opts.ulbs.map((x:string)=><option key={x} value={x}/>)}</datalist>
  <Section title="Field supervisor expense sheets" sub="Type in the supervisors' paper forms here. Each supervisor has one sheet per expense period: a later bill for the same period is added to the same sheet."
   actions={<>{canWrite&&<><button className="primary" onClick={()=>M({type:'bill'})}><Plus size={15}/>Enter bill</button><button className="soft" onClick={()=>M({type:'upload'})}><Upload size={15}/>Upload supervisor sheet</button></>}<button className="soft" onClick={()=>M({type:'sups'})}><UsersRound size={15}/>PCs and field supervisors</button></>}>
   <div className="row gap" style={{marginBottom:10}}>
    <L label="Project Coordinator (PC)"><input list="fs-pcs" value={pc} onChange={e=>Pc(e.target.value)} placeholder="All PCs — type a name"/></L>
    <L label="Approval / payment"><select value={st} onChange={e=>St(e.target.value)}><option value="">All</option>{['Draft','Waiting for approval','Unpaid','Part paid','Paid','Rejected'].map(x=><option key={x} value={x}>{STATE_LABEL[x]}</option>)}</select></L>
    <span className="muted small" style={{alignSelf:'end'}}>{items.length} sheet{items.length===1?'':'s'} · claimed {inr(total)} · payable to supervisors {inr(payable)}</span>
   </div>
   <ErrorText e={err}/>
   <DataTable rows={items} onRow={(r:any)=>M({type:'sheet',id:r.id})} initialSort="period_start" cols={[
    {key:'name',label:'Supervisor',render:(r:any)=><>{r.name}<small>{r.supervisor_code} · {r.phone||'no contact'}</small></>},{key:'ulb',label:'ULB'},{key:'pc_name',label:'PC'},
    {key:'period_start',label:'Expense period',render:(r:any)=>`${ddmmyyyy(r.period_start)} – ${ddmmyyyy(r.period_end)}`},{key:'submitted_on',label:'Submitted',date:true},
    {key:'total',label:'Claimed',money:true},{key:'deductions',label:'Deductions',render:(r:any)=>Number(r.deductions)>0?'− '+inr(r.deductions):'—',num:true},{key:'advance',label:'Advance + QR',render:(r:any)=>Number(r.advance)+Number(r.company_paid)>0?'− '+inr(String(Number(r.advance)+Number(r.company_paid))):'—',num:true},{key:'payable',label:'Payable',money:true},
    {key:'state',label:'Approval / payment',render:(r:any)=><><StatePill state={r.state}/>{r.state==='Part paid'&&<small>{inr(r.balance)} still to pay</small>}</>},
    {key:'flagged',label:'To check',render:(r:any)=><>{r.flagged>0?<span className="pill amber">{r.flagged} line{r.flagged===1?'':'s'}</span>:<span className="pill good">All OK</span>}{r.open_uploads>0&&<small className="warn">Supervisor's sheet to compare</small>}{r.overlaps>0&&<small className="warn">Dates overlap another sheet: open to merge</small>}</>},
    {key:'modified',label:'Last updated',render:(r:any)=>stamp(r.modified)}]}
    empty={canWrite?'No expense sheets yet. Press “Enter bill” to type in a supervisor’s paper form; the supervisor is added the first time.':'No expense sheets yet.'}/>
  </Section>
  <AdvancesSection canWrite={canWrite} supervisors={opts.supervisors}/>
  {(ups?.items||[]).length>0&&<Section title="Uploaded supervisor sheets" sub="Excel sheets sent by supervisors, compared line by line with the bills entered here. Open one marked “To decide” to make the final sheet.">
   <DataTable rows={ups.items} onRow={(r:any)=>M({type:'compare',id:r.id})} cols={[{key:'supervisor_code',label:'Supervisor ID'},{key:'supervisor_name',label:'Supervisor'},
    {key:'period_start',label:'Period',render:(r:any)=>`${ddmmyyyy(r.period_start)} – ${ddmmyyyy(r.period_end)}`},{key:'file_name',label:'Supervisor\'s file'},{key:'received',label:'Uploaded',render:(r:any)=>stamp(r.received)},
    {key:'status',label:'Status',render:(r:any)=>upPill(r.status)}]}/>
  </Section>}
  {m?.type==='bill'&&<BillForm opts={opts} preset={m.preset} close={()=>M(null)} saved={async(r:any)=>{await refresh();M({type:'sheet',id:r.id})}}/>}
  {m?.type==='sheet'&&<SheetView key={m.id} id={m.id} opts={opts} user={user} canWrite={canWrite} close={()=>M(null)} changed={refresh} addBill={(preset:any)=>M({type:'bill',preset})} upload={(preset:any)=>M({type:'upload',preset})} compare={(cid:number)=>M({type:'compare',id:cid})} reopen={(sid:number)=>M({type:'sheet',id:sid})}/>}
  {m?.type==='upload'&&<UploadForm opts={opts} preset={m.preset} close={()=>M(null)} saved={async(uid:number)=>{await loadUps();M({type:'compare',id:uid})}}/>}
  {m?.type==='compare'&&<CompareView key={m.id} id={m.id} canWrite={canWrite} close={()=>M(null)} changed={refresh} openSheet={(sid:number)=>M({type:'sheet',id:sid})}/>}
  {m?.type==='sups'&&<FieldTeam canWrite={canWrite} close={()=>M(null)} changed={()=>{refresh();loadOpts()}}/>}
 </>;
}
