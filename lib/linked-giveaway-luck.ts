import type {SupabaseClient} from '@supabase/supabase-js';
type Entrant={username?:unknown;platform?:unknown;roulo_username?:string|null};
type Link={id:string;twitch_username:string|null;kick_username:string|null;roulo_username:string|null};
const normalize=(value:unknown)=>String(value||'').replace(/^@/,'').trim().toLowerCase();
/** Resolve the existing wallet; never migrate, merge, sum or reset live balances. */
export async function linkedGiveawayLuck<T extends Entrant>(db:Pick<SupabaseClient,'from'>,entries:T[]){
 const names=(platform:string)=>[...new Set(entries.filter(e=>(e.platform==='kick'?'kick':'twitch')===platform).map(e=>normalize(e.username)).filter(Boolean))];
 const twitch=names('twitch'),kick=names('kick');
 const [t,k]=await Promise.all([
  twitch.length?db.from('roulo_links').select('id,twitch_username,kick_username,roulo_username').in('twitch_username',twitch):Promise.resolve({data:[],error:null}),
  kick.length?db.from('roulo_links').select('id,twitch_username,kick_username,roulo_username').in('kick_username',kick):Promise.resolve({data:[],error:null}),
 ]);
 if(t.error||k.error)throw Error('Could not verify linked giveaway luck. Please retry.');
 const links=new Map<string,Link>();for(const row of [...(t.data||[]),...(k.data||[])])links.set(row.id,row as Link);
 const byName=new Map<string,Link>();
 for(const row of links.values())for(const [platform,name] of [['twitch',row.twitch_username],['kick',row.kick_username]]){
  if(!name)continue;const key=platform+':'+normalize(name),old=byName.get(key);
  if(old&&old.id!==row.id)throw Error('Conflicting linked giveaway accounts. Please contact an admin.');byName.set(key,row);
 }
 const candidates=[...new Set([...links.values()].flatMap(row=>[normalize(row.twitch_username),normalize(row.kick_username)]).filter(Boolean))];
 const wallets=new Map<string,{name:string;active:boolean}>();
 if(candidates.length){const {data,error}=await db.from('giveaway_luck').select('twitch_username,luck,vip_luck,loss_count,win_count,vip_loss_count,vip_win_count').in('twitch_username',candidates);
  if(error)throw Error('Could not verify existing giveaway luck. Please retry.');
  for(const row of data||[]){const name=normalize(row.twitch_username);wallets.set(name,{name,active:[row.luck,row.vip_luck,row.loss_count,row.win_count,row.vip_loss_count,row.vip_win_count].some(v=>Number(v)>0)});}
 }
 const owners=new Map<string,{name:string;platform:string}>();
 for(const row of links.values()){
  const tw=normalize(row.twitch_username),ki=normalize(row.kick_username),existing=[...new Set([tw,ki].filter(n=>n&&wallets.has(n)))],active=existing.filter(n=>wallets.get(n)?.active);
  if(active.length>1)throw Error('Both linked accounts have existing luck. An admin must choose the shared record; no balances have been changed.');
  const name=active[0]||existing[0]||tw||ki;owners.set(row.id,{name,platform:name===tw?'twitch':'kick'});
 }
 return entries.map(entry=>{const name=normalize(entry.username),platform=entry.platform==='kick'?'kick':'twitch',link=byName.get(platform+':'+name),owner=link?owners.get(link.id):undefined;
  return {...entry,roulo_username:entry.roulo_username||(platform==='kick'?link?.roulo_username:null)||null,luck_username:owner?.name||name,luck_platform:owner?.platform||platform,luck_identity:link?'account:'+link.id:platform+':'+name};
 });
}
export function giveawayLuckIdentity(entry:{luck_username:string;luck_platform:string;luck_identity?:string}){return entry.luck_identity||entry.luck_platform+':'+entry.luck_username;}
export function uniqueGiveawayLuck<T extends {luck_username:string;luck_platform:string;luck_identity?:string}>(entries:T[]):T[]{
 const seen=new Set<string>();return entries.filter(entry=>{const key=giveawayLuckIdentity(entry);if(seen.has(key))return false;seen.add(key);return true;});
}
