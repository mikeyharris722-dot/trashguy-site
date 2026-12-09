import "server-only";
import {siteDb} from "./site-db";
import {serverPrizeSettings} from "./server-prize-settings";
import {leaderboardPeriods} from "./leaderboard-data";
import {providerRows} from "./leaderboard-provider";
import {previousVipRequirement} from "./vip";

export type GiveawayVipList = {
  version:1; complete:true; periodStart:string; periodEnd:string;
  minimumWeightedWager:number; pulledAt:string; names:string[]; usedFallback:boolean;
};
type Period={start:string;end:string};
const normalize=(name:string)=>name.replace(/^@/,"").trim().toLowerCase();
const validDate=(date:unknown):date is string=>typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date+'T00:00:00Z'))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date;

export function savedGiveawayVipList(value:unknown,period?:Period):GiveawayVipList {
  const v=value as Partial<GiveawayVipList>|null;
  if(!v||v.version!==1||v.complete!==true||!validDate(v.periodStart)||!validDate(v.periodEnd)||v.periodEnd<=v.periodStart||
    v.minimumWeightedWager!==previousVipRequirement(v.periodEnd)||typeof v.pulledAt!=='string'||!Number.isFinite(Date.parse(v.pulledAt))||Date.parse(v.pulledAt)>Date.now()+300000||
    typeof v.usedFallback!=='boolean'||!Array.isArray(v.names)||v.names.length>10000||v.names.some(n=>typeof n!=='string'||!n.trim()||n.length>160)||
    (period&&(v.periodStart!==period.start||v.periodEnd!==period.end))) {
    throw Error("A verified VIP list for the correct leaderboard month is unavailable. Please start the VIP giveaway again.");
  }
  return {...v,names:[...new Set(v.names.map(normalize))]} as GiveawayVipList;
}

export function giveawayVipNames(value:unknown):Set<string> {
  return new Set(savedGiveawayVipList(value).names);
}

/** Called only when starting/resetting a VIP giveaway, before changing the live giveaway. */
export async function prepareGiveawayVipList():Promise<GiveawayVipList> {
  const settings=await serverPrizeSettings();
  const period=leaderboardPeriods(settings).find(p=>p.end<=settings.leaderboardStart);
  if(!period)throw Error("The previous leaderboard month is unavailable. The existing giveaway was kept.");
  try {
    const rows=await providerRows(period.start,period.end,{fresh:true});
    const names=new Set<string>();
    for(const row of rows){
      const wager=Number(row.weighted_wagered_amount??row.weightedWageredAmount??row.weighted_wagered);
      const name=String(row.username||row.name||row.display_name||"").trim();
      if(!Number.isFinite(wager)||wager<0||!name)throw Error("Incomplete weighted wager data");
      if(wager>=previousVipRequirement(period.end))names.add(normalize(name));
    }
    return savedGiveawayVipList({version:1,complete:true,periodStart:period.start,periodEnd:period.end,
      minimumWeightedWager:previousVipRequirement(period.end),pulledAt:new Date().toISOString(),names:[...names],usedFallback:false},period);
  } catch {
    // Same-period snapshots include valid empty lists. Never infer completeness from VIP rows alone.
    const {data,error}=await siteDb().from('chat_giveaways').select('vip_eligibility')
      .eq('giveaway_type','vip').eq('vip_eligibility->>periodStart',period.start)
      .eq('vip_eligibility->>periodEnd',period.end).order('created_at',{ascending:false}).limit(1000);
    if(error)throw Error("Could not read the saved VIP list. The existing giveaway was kept.");
    const saved:GiveawayVipList[]=[];
    for(const row of data||[]){try{saved.push(savedGiveawayVipList(row.vip_eligibility,period));}catch{/* Reject incomplete, corrupt or wrong-period pulls. */}}
    saved.sort((a,b)=>Date.parse(b.pulledAt)-Date.parse(a.pulledAt));
    if(!saved.length)throw Error("Roulo is unavailable and no verified VIP pull exists for this leaderboard month. The existing giveaway was kept. Please retry.");
    return {...saved[0],usedFallback:true};
  }
}
