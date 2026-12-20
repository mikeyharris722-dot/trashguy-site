import {leaderboardPeriods} from './leaderboard-data';
import 'server-only';
import {siteDb} from './site-db';
import {isAffiliateWeighted} from './affiliate';
import {serverPrizeSettings} from './server-prize-settings';
export async function currentAffiliateNames(){const s=await serverPrizeSettings(),previous=leaderboardPeriods(s).find(p=>p.end<=s.leaderboardStart);const [current,prior]=await Promise.all([affiliatePeriodNames(s.leaderboardStart,s.leaderboardEnd).catch(()=>null),previous?affiliatePeriodNames(previous.start,previous.end).catch(()=>null):Promise.resolve(new Set<string>())]);if(!current&&!prior)throw Error('Affiliate qualification is refreshing.');return new Set([...(current||[]),...(prior||[])]);}
export async function saveAffiliatePeriod(start:string,end:string,rows:Record<string,unknown>[]) {
  const names=new Set<string>();
  for(const row of rows){const wager=row.weighted_wagered_amount??row.weightedWageredAmount??row.weighted_wagered;
    if(wager===undefined||wager===null||!Number.isFinite(Number(wager))||Number(wager)<0)throw Error('Incomplete weighted affiliate data');
    const name=String(row.username||row.affiliate_username||row.name||row.display_name||row.user_name||row.player_name||(row.user as {username?:string})?.username||'').replace(/^@/,'').trim().toLowerCase();
    if(!name)throw Error('Incomplete weighted affiliate data');
    if(isAffiliateWeighted(wager))names.add(name);
  }
  const {error}=await siteDb().from('affiliate_period_cache').upsert({period_start:start,period_end:end,names:[...names],complete:true,pulled_at:new Date().toISOString()},{onConflict:'period_start,period_end'});
  if(error)throw Error('Could not save affiliate qualification');
}
export async function affiliatePeriodNames(start:string,end:string):Promise<Set<string>> {
  const {data,error}=await siteDb().from('affiliate_period_cache').select('names,complete').eq('period_start',start).eq('period_end',end).maybeSingle();
  if(error||!data?.complete||!Array.isArray(data.names)||data.names.some((n:unknown)=>typeof n!=='string'))throw Error('Affiliate qualification is refreshing. Please try entering again shortly.');
  return new Set(data.names.map((n:string)=>n.trim().toLowerCase()));
}
