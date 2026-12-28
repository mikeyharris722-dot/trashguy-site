"use client";
import {useRef,useState} from 'react';
import WheelEntry from './wheel-entry';
import type {StatsEntry} from '@/lib/community-stats';
import {trashBossProgress} from '@/lib/trash-bosses';
import {WEEKLY_MONSTERS} from '@/lib/weekly-program';

type DemoEntry=StatsEntry&{call_id:string;bonus_tier:string;payout_recorded_at:string};
export default function BonusBuyReview(){
 const [open,setOpen]=useState(true),[bet,setBet]=useState('1.00'),[rows,setRows]=useState<DemoEntry[]>([]),[busy,setBusy]=useState(false);
 const saved=useRef(false);
 const record=async(status:'collected'|'failed',tier:string,payout?:string)=>{
  if(saved.current)return;
  saved.current=true;setBusy(true);
  const now=new Date().toISOString();
  setRows([{id:'local-entry',call_id:'local-test-call',username:'test_viewer',slot_name:'Strawberry Land',status,bet_size:bet,payout:payout===undefined?null:Number(payout),payout_usd:payout===undefined?null:Number(payout),bonus_tier:tier,payout_recorded_at:now,updated_at:now}]);
  setBusy(false);setOpen(false);
 };
 const progress=trashBossProgress([{id:'local-test-hunt',title:'Local bonus buy test',phase:'collecting',source:'site',casino:'Roulobets',currency:'USD',startCost:0,entries:rows}],'2000-01-01','2099-01-01',WEEKLY_MONSTERS)[0];
 const reset=()=>{saved.current=false;setRows([]);setOpen(true);};
 return <main className="mx-auto min-h-screen max-w-3xl space-y-5 p-4 text-white sm:p-8">
  <div className="rounded-xl border border-amber-300/30 bg-amber-400/10 p-4 text-sm text-amber-100"><strong>LOCAL TEST ONLY</strong><p className="mt-1">This uses the real result-entry popup with a disposable test caller. Saves stay in this page; live hunts, luck, claims and rewards are untouched.</p></div>
  <h1 className="text-2xl font-black">Bonus buy test</h1>
  <p className="text-sm text-white/65">Click BONUS BUY, enter a payout such as 750, then save. The test hunt and monster progress below should update together. Refresh this page to start over.</p>
  <div className="flex flex-wrap gap-3"><button disabled={rows.length>0} onClick={()=>setOpen(true)} className="rounded-xl bg-purple-500/30 px-4 py-3 font-bold disabled:opacity-40">Open result popup</button><button onClick={reset} className="rounded-xl border border-white/20 px-4 py-3">Reset local test</button></div>
  <section aria-label="Test hunt results" className="rounded-xl border border-purple-300/25 bg-black/60 p-4"><h2 className="font-bold">Local test hunt · USD</h2>{rows.length?<ul className="mt-3 space-y-2">{rows.map(row=><li key={row.id} className="text-sm"><strong>{row.slot_name}</strong> · {row.username}<p className="mt-1 text-white/65">Bet ${row.bet_size} · {row.bonus_tier} · {row.status==='failed'?'Didn’t get in':row.payout===null?'Payout pending':'Paid $'+Number(row.payout).toFixed(2)}</p></li>)}</ul>:<p className="mt-3 text-sm text-white/50">No result saved yet.</p>}</section>
  <section aria-label="Test Slot Monsters progress" className="rounded-xl border border-purple-300/25 bg-black/60 p-4"><h2 className="font-bold">test_viewer · Slot Monsters</h2><p className="mt-2 text-xl font-bold">${(progress?.total||0).toFixed(2)} called-slot winnings</p><div className="mt-3 grid grid-cols-3 gap-2">{WEEKLY_MONSTERS.map(t=><div key={t.target} className="rounded-lg border border-white/10 p-3 text-center text-xs"><strong>${t.target.toLocaleString()}</strong><p className="mt-1">{(progress?.total||0)>=t.target?'Reached':'Not reached'}</p></div>)}</div><p className="mt-3 text-xs text-white/45">Progress preview only. No reward is created or claimed.</p></section>
  {open&&<WheelEntry key={rows.length} currency="USD" call={{id:'local-test-call',username:'test_viewer',slotName:'Strawberry Land',createdAt:0}} bet={bet} onBet={setBet} busy={busy} huntId="local-test-hunt" onClose={()=>setOpen(false)} onResolve={async()=>{}} onRecord={record}/>}
 </main>;
}
