import React,{useState} from 'react';
import {api,Modal,Form,Field,badge} from './lib';
import {Reconcile} from './check';
export function Compare({s,close,finish}:any){
 const [result,R]=useState(null),[config,C]=useState(null);
 const docs=s.documents.filter(d=>/\.(xlsx?|csv)$/i.test(d.name)).map(d=>[d.id,d.name]);
 return <Modal title="Compare wage work counts" sub="Compare field data with the matching House Scanify export for the same ULB and reporting period." wide onClose={close}><Form label="Compare counts" cancel={close} onSave={async d=>{let p={};for(let side of ['field','system'])p[side]=Object.fromEntries(['doc','sheet','key','count','first','last'].map(k=>[k,d[side+k]]));R(await api('compare',p));C(p)}}>
 {['field','system'].map(side=><div className="linebox" key={side}><h3>{side==='field'?'Field submission':'System export'}</h3><div className="fields"><Field full name={side+'doc'} label="Uploaded spreadsheet" options={docs}/><Field name={side+'sheet'} label="Worksheet number" initial="1"/><Field name={side+'key'} label="Worker / ID column" placeholder="e.g. B"/><Field name={side+'count'} label="Work count column" placeholder="e.g. M"/><Field name={side+'first'} label="First data row"/><Field name={side+'last'} label="Last data row"/></div></div>)}
 <p className="muted full">Choose data rows only. Repeated worker IDs are summed within each selected range. Unmatched identities remain visible for coordinator confirmation.</p></Form>{result&&<div className="pad"><h3>Comparison results</h3>{result.issues.map(i=><p className="flag" key={i}>{i}</p>)}<div className="tablewrap"><table><thead><tr><th>Source worker / ID</th><th>Field count</th><th>System count</th><th>Result</th></tr></thead><tbody>{result.rows.map(r=><tr key={r.identity}><td>{r.identity}</td><td>{r.field??'—'}<small>Rows {r.field_rows.join(', ')}</small></td><td>{r.system??'—'}<small>Rows {r.system_rows.join(', ')}</small></td><td>{badge(r.status)}</td></tr>)}</tbody></table></div><Reconcile s={s} result={result} config={config} finish={finish}/></div>}</Modal>
}

