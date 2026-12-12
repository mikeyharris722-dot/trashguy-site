import {siteDb,requireTrackerAdmin,apiError} from '@/lib/site-db';
import {kickChatAppToken} from '@/lib/kick-chat-app';
export async function GET(request:Request){try{
 await requireTrackerAdmin(request);
 const {data,error}=await siteDb().from('kick_chat_config').select('enabled,subscription_id,updated_at').eq('id',true).single();
 if(error)throw Error('Could not load Kick chat connection');
 return Response.json({ok:true,connected:!!data.enabled&&!!data.subscription_id,updatedAt:data.updated_at});
}catch(e){return apiError(e);}}
export async function POST(request:Request){try{
 await requireTrackerAdmin(request);
 const headers={Authorization:`Bearer ${await kickChatAppToken()}`,'Content-Type':'application/json'};
 const url='https://api.kick.com/public/v1/events/subscriptions';
 const listResponse=await fetch(url+'?broadcaster_user_id=2883812',{headers,cache:'no-store',signal:AbortSignal.timeout(15_000)});
 const list=await listResponse.json();
 if(!listResponse.ok)throw Error('Could not check Kick subscriptions');
 let subscription=(list.data||[]).find((s:{event:string;broadcaster_user_id:number})=>s.event==='chat.message.sent'&&String(s.broadcaster_user_id)==='2883812');
 if(!subscription){
  const response=await fetch(url,{method:'POST',headers,body:JSON.stringify({broadcaster_user_id:2883812,events:[{name:'chat.message.sent',version:1}],method:'webhook'}),signal:AbortSignal.timeout(15_000)});
  const created=await response.json();subscription=created.data?.[0];
  if(!response.ok||subscription?.error||!subscription?.subscription_id)throw Error('Enable Webhooks in the Kick developer app and set its URL to https://trashguy.me/api/kick/webhook, then retry.');
 }
 const subscriptionId=subscription.subscription_id||subscription.id;
 if(!subscriptionId)throw Error('Kick did not confirm a chat subscription');
 const {error}=await siteDb().from('kick_chat_config').update({enabled:true,subscription_id:subscriptionId,updated_at:new Date().toISOString()}).eq('id',true);
 if(error)throw Error('Could not save Kick connection');
 return Response.json({ok:true,connected:true});
}catch(e){return apiError(e);}}
