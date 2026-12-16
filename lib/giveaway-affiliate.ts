import 'server-only';
import {serverPrizeSettings} from './server-prize-settings';
import {providerRows} from './leaderboard-provider';
import {saveAffiliatePeriod,affiliatePeriodNames} from './affiliate-period-cache';
import {leaderboardPeriods} from './leaderboard-data';
import {giveawayAffiliateStatus} from './giveaway-affiliate-status';

/** Read cached qualification only; never call the provider during entry, polling or drawing. */
export async function giveawayAffiliateLists(){
 const s=await serverPrizeSettings();
 const previous=leaderboardPeriods(s).find(p=>p.end<=s.leaderboardStart);
 const [currentNames,previousNames]=await Promise.all([
  affiliatePeriodNames(s.leaderboardStart,s.leaderboardEnd).catch(()=>null),
  previous?affiliatePeriodNames(previous.start,previous.end).catch(()=>null):Promise.resolve(null),
 ]);
 return {currentNames,previousNames};
}
export {giveawayAffiliateStatus};
/** Refresh at reset; reuse only the same period's last complete pull on failure. */
export async function prepareGiveawayAffiliates(){
 const s=await serverPrizeSettings();
 try{const rows=await providerRows(s.leaderboardStart,s.leaderboardEnd,{fresh:true});await saveAffiliatePeriod(s.leaderboardStart,s.leaderboardEnd,rows);}
 catch{await affiliatePeriodNames(s.leaderboardStart,s.leaderboardEnd);}
 const previous=leaderboardPeriods(s).find(p=>p.end<=s.leaderboardStart);
 if(previous){
  try{const rows=await providerRows(previous.start,previous.end,{fresh:true});await saveAffiliatePeriod(previous.start,previous.end,rows);}
  catch{/* An unavailable marker must not block entry or change luck. A same-period cached list remains available. */}
 }
}
