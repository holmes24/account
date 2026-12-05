import React,{useState} from 'react';
import {Paperclip,Clock} from 'lucide-react';
import {api} from './lib';
import {DataTable,useLoad,Section,ErrorText,inr,ddmmyyyy} from './workbench';
import {StatePill} from './supervisor-pay';

/* Bills that arrive later. A line can be marked "Bill to come" when the supervisor is paid before the bill
   is in hand. When it arrives, its photo is attached to the line or the sheet, even after approval or payment.
   Attaching a bill never changes an amount. */

const photoLink=(b:any)=><a key={b.id} className="fs-photo" href={`/api/supervisor-expenses/bills/${b.id}/file`} target="_blank" rel="noopener" title={`Attached ${ddmmyyyy(String(b.done_at||b.uploaded_at||'').slice(0,10))}`}><Paperclip size={11}/>{b.name}</a>;

function AttachButton({sheet,line,label,changed,onError}:any){
 const [busy,B]=useState(false);
 return <label className={'textbtn small fs-attach'+(busy?' disabled':'')} title="Attach a photo or PDF of the bill. Amounts do not change.">
  <Paperclip size={12}/>{busy?'Attaching…':label}
  <input type="file" accept="image/*,.pdf" hidden disabled={busy} onChange={async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;B(true);onError('');
   try{const fd=new FormData();fd.append('file',file);if(line)fd.append('line',String(line));await api(`supervisor-expenses/${sheet}/attach-bill`,fd);await changed()}catch(x:any){onError(x.message)}finally{B(false)}}}/>
 </label>;
}

/** The bill column on one line of a sheet: its state, attached photos and what can be done. */
export function BillCell({l,sheet,canWrite,changed}:any){
 const [err,E]=useState('');
 const set=async(status:string,ask:string,need=false)=>{const note=window.prompt(ask);if(note===null)return;if(need&&note.trim().length<3){E('Please type the reason.');return}
  E('');try{await api(`supervisor-expenses/lines/${l.id}/bill`,{status,note:note.trim()});await changed()}catch(x:any){E(x.message)}};
 const due=l.bill_status==='To come';
 return <div className="fs-billcell">
  {due&&<span className="pill amber" title={l.bill_note||''}><Clock size={11}/> Bill to come</span>}
  {l.bill_status==='Received'&&<span className="pill good">Bill received</span>}
  {due&&l.bill_note&&<small>{l.bill_note}</small>}
  {(l.photos||[]).map(photoLink)}
  {canWrite&&<span className="row gap" style={{flexWrap:'wrap'}}>
   <AttachButton sheet={sheet} line={l.id} label={due?'Attach bill':'Attach'} changed={changed} onError={E}/>
   {!l.bill_status&&!(l.photos||[]).length&&<button className="textbtn small" onClick={()=>set('To come','Mark this line “Bill to come”. Add a note if you like (for example: hotel will send the bill next week).')}>Bill to come</button>}
   {due&&<button className="textbtn small" onClick={()=>set('Received','The paper bill is in hand (no photo to attach). Add a note if you like (for example: filed in the August folder).')}>Paper bill received</button>}
   {due&&<button className="textbtn small" onClick={()=>set('','Stop waiting for this bill? Type the reason (for example: bill not given, amount accepted without it).',true)}>Not coming</button>}
  </span>}
  <ErrorText e={err}/>
 </div>;
}

/** Bill photos attached to the whole sheet (one photo with several bills, or the signed form). */
export function SheetPhotos({s,id,canWrite,changed}:any){
 const [err,E]=useState('');
 if(!canWrite&&!(s.photos||[]).length)return null;
 return <div className="row gap mt" style={{alignItems:'center',flexWrap:'wrap'}}>
  <b className="small">Bills attached to the whole sheet:</b>{(s.photos||[]).length?(s.photos||[]).map(photoLink):<span className="muted small">none</span>}
  {canWrite&&<AttachButton sheet={id} label="Attach a bill to the sheet" changed={changed} onError={E}/>}
  <span className="muted small">Bills can be attached at any step, even after payment. Amounts never change.</span>
  <ErrorText e={err}/>
 </div>;
}

/** Every expense line still waiting for its bill, across all supervisors. */
export function BillsDue({open}:any){
 const [data,err,load]=useLoad<any>('supervisor-expenses/bills-due');
 const items=data?.items||[];
 if(!items.length&&!err)return null;
 return <Section title={`Bills still to come (${items.length})`} sub="Lines marked “Bill to come”, oldest first. Open the sheet to attach the bill when it arrives, even if the sheet is already approved or paid."
  actions={<button className="soft small" onClick={()=>load()}>Reload</button>}>
  <ErrorText e={err}/>
  <DataTable rows={items} onRow={open?(r:any)=>open(r.sheet):undefined} initialSort="date" cols={[
   {key:'date',label:'Date',date:true},
   {key:'name',label:'Supervisor',render:(r:any)=><>{r.name}<small>{r.supervisor_code}{r.pc_name?' · PC '+r.pc_name:''}</small></>},
   {key:'description',label:'Line',render:(r:any)=><>{r.description||'—'}<small>{Object.keys(r.amounts).join(', ')}</small></>},
   {key:'total',label:'Amount',money:true},
   {key:'bill_note',label:'Note',render:(r:any)=>r.bill_note||'—'},
   {key:'period_start',label:'Sheet',render:(r:any)=>`${ddmmyyyy(r.period_start)} – ${ddmmyyyy(r.period_end)}`},
   {key:'state',label:'Approval / payment',render:(r:any)=><StatePill state={r.state}/>}]}/>
  <p className="muted small">Total waiting: {inr(items.reduce((t:number,x:any)=>t+Number(x.total||0),0).toFixed(2).replace(/\.00$/,''))}</p>
 </Section>;
}
