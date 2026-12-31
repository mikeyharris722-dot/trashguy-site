import {siteDb} from '@/lib/site-db';
import {kickPublicKey,validKickSignature} from '@/lib/kick-webhook';
import {enterChatGiveaway} from '@/lib/chat-giveaway-entry';
import {submitKickSlotCall} from '@/lib/kick-slot-call';
import {saveKickWinnerChat} from '@/lib/kick-winner-chat';
export const runtime='nodejs';
export const maxDuration=30;
export async function POST(request:Request){
 try{
  const raw=await request.text();
  if(Buffer.byteLength(raw)>65_536)return new Response(null,{status:413});
  if(!validKickSignature(request.headers,raw,await kickPublicKey()))return new Response(null,{status:401});
  if(request.headers.get('kick-event-type')!=='chat.message.sent'||request.headers.get('kick-event-version')!=='1')return new Response(null,{status:204});
  const body=JSON.parse(raw);
  const text=String(body.content||'').trim();
  const slot=text.match(/^!slot\s+([\s\S]+)$/i)?.[1].trim().slice(0,120);
  if(!text)return new Response(null,{status:204});
  const db=siteDb();
  const config=await db.from('kick_chat_config').select('*').eq('id',true).single();
  if(config.error)throw Error('Kick configuration unavailable');
  if(!config.data.enabled||String(body.broadcaster?.user_id)!==config.data.broadcaster_id||request.headers.get('kick-event-subscription-id')!==config.data.subscription_id)return new Response(null,{status:204});
  const senderId=String(body.sender?.user_id||''),username=String(body.sender?.username||'').trim().toLowerCase();
  if(!/^\d+$/.test(senderId)||!username||username.length>80||body.sender?.is_anonymous)return new Response(null,{status:204});
  const id=request.headers.get('kick-event-message-id')!;
  const sentAt=Date.parse(body.created_at||request.headers.get('kick-event-message-timestamp')||'');
  if(!Number.isFinite(sentAt))return new Response(null,{status:400});
  await saveKickWinnerChat({eventId:id,senderId,username,message:text,sentAt});
  if(text.toLowerCase()!=='trash'&&!slot)return new Response(null,{status:204});
  if(slot){
   const saved=await db.from('kick_chat_receipts').upsert({id,sender_id:senderId,username,giveaway_ids:[]},{onConflict:'id',ignoreDuplicates:true});
   if(saved.error)throw Error('Could not save Kick slot receipt');
   const receipt=await db.from('kick_chat_receipts').select('*').eq('id',id).single();
   if(receipt.error||!receipt.data)throw Error('Could not read Kick slot receipt');
   if(receipt.data.sender_id!==senderId||receipt.data.username!==username)return new Response(null,{status:409});
   if(receipt.data.processed)return new Response(null,{status:204});
   await submitKickSlotCall(username,slot);
   const done=await db.from('kick_chat_receipts').update({processed:true}).eq('id',id);
   if(done.error)throw Error('Could not finish Kick slot receipt');
   return new Response(null,{status:204});
  }
  const giveaways=await db.from('chat_giveaways').select('id,created_at').eq('status','live').in('giveaway_type',['regular','vip']);
  if(giveaways.error)throw Error('Giveaway unavailable');
  const ids=(giveaways.data||[]).filter(g=>Date.parse(g.created_at)<=sentAt).map(g=>g.id);
  const saved=await db.from('kick_chat_receipts').upsert({id,sender_id:senderId,username,giveaway_ids:ids},{onConflict:'id',ignoreDuplicates:true});
  if(saved.error)throw Error('Could not save Kick receipt');
  const receipt=await db.from('kick_chat_receipts').select('*').eq('id',id).single();
  if(receipt.error)throw Error('Could not read Kick receipt');
  if(receipt.data.processed)return new Response(null,{status:204});
  if(receipt.data.sender_id!==senderId||receipt.data.username!==username)return new Response(null,{status:409});
  if(receipt.data.giveaway_ids.length){
   const result=await enterChatGiveaway({platform:'kick',username,kick_id:senderId,display_name:username,avatar_url:body.sender.profile_picture,giveaway_ids:receipt.data.giveaway_ids});
   if(result.status>=500)throw Error('Giveaway entry temporarily unavailable');
  }
  const done=await db.from('kick_chat_receipts').update({processed:true}).eq('id',id);
  if(done.error)throw Error('Could not finish Kick receipt');
  return new Response(null,{status:204});
 }catch{return Response.json({error:'Kick chat processing temporarily unavailable'},{status:503});}
}
