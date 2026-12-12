'use client';
import {useEffect,useState} from 'react';
import {siteFetch} from '@/lib/site-fetch';
type Accounts={twitch_username?:string;kick_username?:string};
export default function StreamingAccountLinks({platform,viewer,onTwitchLogin}:{platform:string;viewer:string;onTwitchLogin:()=>void}){
 const [accounts,setAccounts]=useState<Accounts>({}),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{const controller=new AbortController();
  void siteFetch('/api/kick/link?platform='+encodeURIComponent(platform),{signal:controller.signal}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error||'Could not load accounts');if(controller.signal.aborted)return;setAccounts(d.accounts);
   const params=new URLSearchParams(location.search);
   if(params.has('kick_linked'))setMessage('Kick connected. Your Twitch, Discord and Roulo connections are kept.');
   if(params.has('kick_error'))setMessage('Kick could not be connected. If it already belongs to another website account, ask an admin to help.');
  }).catch(e=>{if(!controller.signal.aborted)setMessage(e.message);});
  return()=>controller.abort();
 },[platform,viewer]);
 async function link(){setBusy(true);setMessage('');try{const r=await siteFetch('/api/kick/link',{method:'POST'});const d=await r.json();if(!r.ok||!d.url)throw Error(d.error||'Could not connect Kick');location.assign(d.url);}catch(e){setMessage(e instanceof Error?e.message:'Could not connect Kick');setBusy(false);}}
 return <div className="col-span-full rounded-lg border border-purple-300/15 bg-black/25 p-2.5 text-[10px] sm:p-3.5 sm:text-xs">
  <div className="flex flex-wrap items-center justify-between gap-2"><div><div className="font-bold text-purple-100">Streaming accounts</div><div className="mt-1 text-purple-200/70">Twitch: {accounts.twitch_username||(platform==='twitch'?viewer:'Not connected')} · Kick: {accounts.kick_username||(platform==='kick'?viewer:'Not connected')}</div></div>
  {!accounts.kick_username&&platform==='twitch'&&<button disabled={busy} onClick={()=>void link()} className="rounded-lg border border-green-400/30 bg-green-400/10 px-3 py-2 font-bold text-green-200 disabled:opacity-50">{busy?'Connecting…':'Link Kick'}</button>}
  {platform==='kick'&&!accounts.twitch_username&&<button onClick={onTwitchLogin} className="rounded-lg border border-purple-300/30 px-3 py-2">Sign in with Twitch to link both</button>}</div>
  {message&&<p role="status" className="mt-2 text-purple-200">{message}</p>}
 </div>;
}
