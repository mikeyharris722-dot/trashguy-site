import "server-only";
import {serverPrizeSettings} from "./server-prize-settings";
import {leaderboardPeriods} from "./leaderboard-data";
import {providerRows} from "./leaderboard-provider";
import {previousVipRequirement} from "./vip";

/** Resolve the exact preceding leaderboard, never the newest available saved snapshot. */
export async function previousLeaderboardVipNames():Promise<Set<string>> {
  const settings=await serverPrizeSettings();
  const period=leaderboardPeriods(settings).find(p=>p.end<=settings.leaderboardStart);
  if(!period)throw Error("The previous leaderboard period is unavailable. Please retry.");
  const rows=await providerRows(period.start,period.end);
  const names=new Set<string>();
  for(const row of rows){
    const wager=Number(row.weighted_wagered_amount??row.weightedWageredAmount??row.weighted_wagered);
    if(!Number.isFinite(wager)||wager<0)throw Error("Previous leaderboard weighted wagers are unavailable. Please retry.");
    const name=String(row.username||row.name||row.display_name||"").trim().toLowerCase();
    if(name&&wager>=previousVipRequirement(period.end))names.add(name);
  }
  return names;
}

export async function isPreviousLeaderboardVip(username:string):Promise<boolean> {
  const name=String(username||"").replace(/^@/,"").trim().toLowerCase();
  return name ? (await previousLeaderboardVipNames()).has(name) : false;
}
