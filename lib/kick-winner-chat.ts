import 'server-only';
import {createHash} from 'node:crypto';
import {siteDb} from './site-db';
const normalize=(value:unknown)=>String(value||'').trim().toLowerCase();

// Called only after the Kick webhook signature, broadcaster, subscription and
// sender have been verified. It never enters a giveaway or changes luck.
export async function saveKickWinnerChat(input:{eventId:string;senderId:string;username:string;message:string;sentAt:number}){
  if(!input.message||!Number.isFinite(input.sentAt))return;
  const db=siteDb();
  const latest=await db.from('chat_giveaways').select('id,winner_username,finished_at')
    .eq('giveaway_type','regular').order('created_at',{ascending:false}).limit(1).maybeSingle();
  if(latest.error)throw Error('Winner chat temporarily unavailable');
  const giveaway=latest.data;
  if(!giveaway?.winner_username||!giveaway.finished_at||input.sentAt<Date.parse(giveaway.finished_at))return;
  const winner=normalize(giveaway.winner_username);
  const entry=await db.from('chat_giveaway_entries').select('platform').eq('giveaway_id',giveaway.id).eq('username',winner).limit(1).maybeSingle();
  if(entry.error)throw Error('Winner identity temporarily unavailable');
  if(!entry.data)return;
  let matches=entry.data.platform==='kick'&&winner===normalize(input.username);
  if(!matches){
    const link=await db.from('roulo_links').select('kick_username,twitch_username').eq('kick_user_id',input.senderId).limit(1).maybeSingle();
    if(link.error)throw Error('Linked winner identity temporarily unavailable');
    matches=normalize(link.data?.kick_username)===normalize(input.username)&&
      winner===normalize(entry.data.platform==='kick'?link.data?.kick_username:link.data?.twitch_username);
  }
  if(!matches)return;
  const hash=createHash('sha256').update('kick-winner:'+input.eventId+':'+giveaway.id).digest('hex');
  const id=`${hash.slice(0,8)}-${hash.slice(8,12)}-4${hash.slice(13,16)}-8${hash.slice(17,20)}-${hash.slice(20,32)}`;
  const saved=await db.from('chat_giveaway_winner_messages').upsert({id,giveaway_id:giveaway.id,username:winner,
    display_name:input.username,platform:'kick',message:input.message.slice(0,2000),created_at:new Date(input.sentAt).toISOString()},
    {onConflict:'id',ignoreDuplicates:true});
  if(saved.error)throw Error('Could not save winner chat');
}
