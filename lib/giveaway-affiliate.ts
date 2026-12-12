import 'server-only';
import {serverPrizeSettings} from './server-prize-settings';
import {providerRows} from './leaderboard-provider';
import {saveAffiliatePeriod,affiliatePeriodNames} from './affiliate-period-cache';
/** Refresh at reset; a provider outage may use only the same leaderboard's last complete pull. */
export async function prepareGiveawayAffiliates(){
 const s=await serverPrizeSettings();
 try{const rows=await providerRows(s.leaderboardStart,s.leaderboardEnd,{fresh:true});await saveAffiliatePeriod(s.leaderboardStart,s.leaderboardEnd,rows);}
 catch{await affiliatePeriodNames(s.leaderboardStart,s.leaderboardEnd);}
}
