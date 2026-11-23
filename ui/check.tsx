import React,{useState} from 'react';
import {api,Field,Form,money,sum} from './lib';
export function Reconcile({s,result,config,finish}:any){
 const [claim,C]=useState(null),[error,E]=useState('');
 const choices=s.claims.filter(c=>c.kind==='Wages'&&['Submitted','Verified','On hold'].includes(c.stage));
 return <section className="pad"><h3>Accounts calculation</h3><Field label="Actual employee’s wages submission" options={choices.map(c=>[c.id,c.employee_name+' · '+c.title])} value={claim?.id||''} onChange={async e=>{const value=e.target.value;C(null);E('');try{if(value)C(await api('claims/'+value))}catch(x){E(x.message)}}}/>{error&&<p role="alert">{error}</p>}{claim&&<Form label="Confirm reconciliation" onSave={async d=>{await api('wage-checks',{...d,...config,claim:claim.id,version:claim.version});await finish()}}>
 <Field full name="line" label="Accounts wage line" options={claim.lines.map(l=>[l.id,l.category+' · '+l.qty+' × '+money(l.unit_rate)+' · gross '+money(l.gross)])}/>
 <Field name="field_key" label="Submitted worker ID" required={false} options={result.rows.filter(r=>r.field!==null).map(r=>[r.identity,r.identity+' · '+r.field])}/>
 <Field name="system_key" label="Downloaded worker ID" required={false} options={result.rows.filter(r=>r.system!==null).map(r=>[r.identity,r.identity+' · '+r.system])}/>
 <Field name="field_rate" type="decimal" required={false} label="Rate on submitted sheet"/><Field name="system_rate" type="decimal" required={false} label="Rate on system export"/><Field name="approved_count" type="decimal" label="Approved property count"/><Field name="note" label="Actual worker confirmation and decision reason" type="textarea" full/>
 </Form>}</section>
}
const diff=(a,b)=>a==null||b==null?'—':sum([a,'-'+b]);
export function Checked({line}:any){
 if(!line.checks?.length)return null;
 return <div>{line.checks.map(c=><div className="rec" key={c.id}><strong>Wage reconciliation</strong><div className="sheetFacts">{[['Submitted properties',c.field_count],['Scanify properties',c.system_count],['Submitted − Scanify',diff(c.field_count,c.system_count)],['Accounts approved',c.approved_count],['Submitted rate',c.field_rate],['System rate',c.system_rate],['Accounts rate',c.approved_rate],['Accounts − submitted rate',diff(c.approved_rate,c.field_rate)],['Accounts gross',money(line.gross)],['Gross difference at compared units',c.field_gross_difference==null?'—':money(c.field_gross_difference)]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v??'—'}</dd></div>)}</div><p>{c.field_key||'Unmatched'} / {c.system_key||'Unmatched'} · {c.confirmation} · {c.reviewer_name}</p></div>)}</div>
}
