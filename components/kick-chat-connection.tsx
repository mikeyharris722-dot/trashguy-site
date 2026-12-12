'use client';
import {useEffect,useState} from 'react';
import {siteFetch} from '@/lib/site-fetch';
export default function KickChatConnection(){
 const [connected,setConnected]=useState<boolean|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{const controller=new AbortController();void siteFetch('/api/admin/kick-chat',{signal:controller.signal}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);setConnected(d.connected);}).catch(()=>{});return()=>controller.abort();},[]);
 async function connect(){setBusy(true);setMessage('');try{const r=await siteFetch('/api/admin/kick-chat',{method:'POST'}),d=await r.json();if(!r.ok)throw Error(d.error);setConnected(d.connected);setMessage('Kick chat subscription connected. Type trash in Kick chat during a live giveaway to test.');}catch(e){setMessage(e instanceof Error?e.message:'Could not connect Kick');}finally{setBusy(false);}}
 return <details className="rounded-xl border border-purple-300/15 bg-black/30 p-3 text-xs"><summary className="cursor-pointer font-bold text-purple-100">Kick giveaway chat · {connected===null?'Not checked':connected?'Connected':'Setup needed'}</summary><p className="my-2 text-purple-200/70">Twitch and Kick can both enter with “trash”. Linked accounts receive one entry.</p><button disabled={busy} onClick={()=>void connect()} className="rounded-lg border border-purple-300/25 bg-purple-400/15 px-3 py-2 disabled:opacity-50">{busy?'Connecting…':'Connect / repair Kick chat'}</button>{message&&<p role="status" className="mt-2 text-purple-200">{message}</p>}</details>;
}
