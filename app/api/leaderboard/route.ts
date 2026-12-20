import {discordLeaderboardPayload} from '@/lib/discord-leaderboard-payload.mjs';
import {leaderboardResults, providerRows} from '@/lib/leaderboard-provider';
import {affiliateStandings} from '@/lib/leaderboard-data';
import {discordWeeklyPeriods, discordWeeklyLeaderboards} from '@/lib/discord-weekly-leaderboards.mjs';
export const runtime='nodejs';
export const maxDuration=60;
export async function GET(request:Request){try{
 const params=new URL(request.url).searchParams;
 if (params.get('format') === 'discord-weeks') {
  const now = Date.now();
  const periods = discordWeeklyPeriods(now);
  const currentStart = periods.at(-1)?.start;
  if (!currentStart) throw new Error('No weekly Discord leaderboard periods.');
  const readPeriod = async (start: string) => {
   const period = periods.find(candidate => candidate.start === start);
   if (!period) throw new Error('Choose an available Discord leaderboard week.');
   const rows = await providerRows(period.start, period.end);
   return {success: true, period, periods, currentStart, ...affiliateStandings(rows)};
  };
  const boards = await discordWeeklyLeaderboards(await readPeriod(currentStart), readPeriod, now);
  return Response.json(boards, {headers: {'Cache-Control': 'no-store'}});
 }
 const discord=params.get('format')==='discord';
 const result=await leaderboardResults(discord?null:params.get('period'));
 if(discord)return Response.json(discordLeaderboardPayload({...result,success:true}),{headers:{'Cache-Control':'no-store'}});
 const affiliates=result.affiliates;
 return Response.json({success:true,affiliates,players:result.players.slice(0,10),period:result.period,periods:result.periods,currentStart:result.currentStart,weighting:result.weighting,updatedAt:result.updatedAt},{headers:{'Cache-Control':'no-store'}});
}catch(error){const limited=error instanceof Error&&error.message==='PROVIDER_RATE_LIMIT';return Response.json({success:false,error:limited?'Roulo is limiting requests. The leaderboard will retry automatically within a minute.':'The provider leaderboard is temporarily unavailable. Please retry.'},{status:limited?429:503,headers:{'Cache-Control':'no-store'}});}}
