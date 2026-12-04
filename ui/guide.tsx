import React from 'react';
import {ChevronRight} from 'lucide-react';

// Getting-started guide shown on the Help page: the weekly flow, who does what, and the words used.
type Step={title:string,text:string,go:[string,string?],label:string};
const FLOW:{h:string,when:string,steps:Step[]}[]=[
 {h:'1. Set up once',when:'First day',steps:[
  {title:'Add your team',text:'Add the people who sign in. Supervisor and PC names for expenses are added as you type them on a bill.',go:['Workspace setup'],label:'Team and settings'},
  {title:'Check the expense limits',text:'Auto chart, petrol per km, room items and water. The Signatory approves each limit.',go:['Rate master'],label:'Expense limits'},
  {title:'Save bank accounts',text:'One entry per account. The account holder may be a relative of the worker.',go:['Wages','Bank details'],label:'Wages → Bank details'},
 ]},
 {h:'2. Field supervisor expenses',when:'As bills arrive',steps:[
  {title:'Type in the paper bill',text:'Press “Enter bill”. Type the supervisor and PC names; new names are added for you.',go:['Expenses','Supervisor expenses'],label:'Expenses → Supervisor expenses'},
  {title:'Compare with the supervisor’s Excel',text:'Upload their sheet; each line is matched by date, category and amount.',go:['Expenses','Supervisor expenses'],label:'Expenses → Supervisor expenses'},
  {title:'Settle and send for approval',text:'Open the sheet, enter cuts and advances, then press “Send for approval”.',go:['Expenses','Supervisor expenses'],label:'Expenses → Supervisor expenses'},
 ]},
 {h:'3. Wages',when:'Weekly, usually Wednesday',steps:[
  {title:'Fetch counts from Scanify',text:'Choose the ULB and dates. Fetching never creates wages or payments.',go:['Scanify Data'],label:'Scanify counts'},
  {title:'Make the wage sheet',text:'Press “New regular wage sheet” (or FE wages), check the counts and rates, then send it.',go:['Wages','Scanify wages'],label:'Wages'},
 ]},
 {h:'4. Approve',when:'Signatory',steps:[
  {title:'See everything waiting',text:'Wage sheets, supervisor expense sheets and claims waiting for approval are listed together.',go:['Approvals'],label:'Approvals'},
 ]},
 {h:'5. Pay',when:'After approval',steps:[
  {title:'Download the bank payment sheet',text:'Wages: open the approved sheet. Supervisors: download the weekly sheet.',go:['Expenses','Pay supervisors'],label:'Expenses → Pay supervisors'},
  {title:'Mark paid with the UTR',text:'Type the UTR on screen, or upload the paid sheet with UTRs filled in.',go:['Wages','Paid wages'],label:'Wages → Paid wages'},
  {title:'Check what is still to pay',text:'Approved, paid and still-to-pay amounts in one table.',go:['Payments'],label:'Payments'},
 ]},
 {h:'6. Report and check',when:'Any time',steps:[
  {title:'Download reports',text:'Excel and PDF reports for wages, expenses, advances and payments.',go:['Report centre'],label:'Reports'},
  {title:'See who did what',text:'Every change is recorded with the person and time.',go:['Audit log'],label:'Who did what'},
 ]},
];
const ROLES=[
 ['Project manager / PC','Sends field sheets and bills, confirms wage sheets when asked, and follows what is approved and paid on the Overview and Payments pages.'],
 ['Accountant','Types in supervisor bills, compares uploaded sheets, makes wage sheets, saves bank details and marks payments with UTRs.'],
 ['Finance / Signatory','Approves wage sheets, supervisor expense sheets and expense limits on the Approvals and Expense limits pages, and decides what is paid.'],
 ['Analyser / auditor','Reads reports on the Reports page and checks “Who did what”. Can download Excel and PDF but cannot change records.'],
];
const WORDS=[
 ['ULB','The town or city body the work is for, for example Panvel Mahanagar Palika.'],
 ['PC','Project Coordinator: the person responsible for a group of field supervisors.'],
 ['Field supervisor (FS)','Works in the field and claims expenses. Each gets a fixed code such as FS-0001.'],
 ['Signatory','The person who approves sheets and payments.'],
 ['UTR','The bank’s transfer reference number. Marking a payment paid needs it.'],
 ['Settlement','The final payable on an expense sheet after cuts, advances and company-paid amounts.'],
 ['Expense limits (Rate master)','The expense limits used to flag lines. Flags never change an amount by themselves.'],
 ['Scanify','The scanning app the plate counts and FE work come from.'],
];
export function GettingStarted({go,role}:any){
 return <>
  <section className="panel wb-section"><header className="wb-head"><div><h2>Your week in FieldLedger</h2><p className="muted">Follow the steps in order. Each button opens the page where that step is done.</p></div></header>
   <div className="guideFlow">{FLOW.map(g=><div className="guideCol" key={g.h}><div className="guideHead"><b>{g.h}</b><small>{g.when}</small></div>
    {g.steps.map(st=><button key={st.title} className="guideStep" onClick={()=>go(...st.go)}><b>{st.title}</b><small>{st.text}</small><span className="linklike">{st.label} <ChevronRight size={13}/></span></button>)}</div>)}</div>
  </section>
  <div className="guideTwo">
   <section className="panel wb-section"><header className="wb-head"><div><h2>Who does what</h2>{role&&<p className="muted">You are signed in as {role}.</p>}</div></header><div className="wb-body"><dl className="guideList">{ROLES.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div></section>
   <section className="panel wb-section"><header className="wb-head"><div><h2>Words used in FieldLedger</h2></div></header><div className="wb-body"><dl className="guideList">{WORDS.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div></section>
  </div>
 </>;
}
