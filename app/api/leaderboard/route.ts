import {unstable_cache} from 'next/cache';
import {discordLeaderboardPayload} from '@/lib/discord-leaderboard-payload.mjs';
import {leaderboardResults, providerRows} from '@/lib/leaderboard-provider';
import {affiliateStandings} from '@/lib/leaderboard-data';
import {discordWeeklyPeriods, discordWeeklyLeaderboards} from '@/lib/discord-weekly-leaderboards.mjs';
export const runtime='nodejs';
export const maxDuration=60;

const completedDiscordPlayers = unstable_cache(
 async (start: string, end: string) => {
  const rows = await providerRows(start, end, {fresh: true});
  return affiliateStandings(rows).players.slice(0, 10);
 },
 ['discord-weekly-completed-players-v1'],
 {revalidate: 3600},
);
export async function GET(request:Request){try{
 const params=new URL(request.url).searchParams;
 if (params.get('format') === 'discord-weeks') {
  const now = Date.now();
  const periods = discordWeeklyPeriods(now);
  const period = periods.at(-1);
  if (!period) throw new Error('No weekly Discord leaderboard periods.');
  const currentStart = period.start;
  // Recover completed weeks first so a temporary provider limit cannot starve the archive.
  const completed = new Map<string, {success: boolean; period: typeof period; periods: typeof periods; currentStart: string; players: ReturnType<typeof affiliateStandings>["players"]}>();
  for (const period of periods.slice(0, -1)) {
   const players = await completedDiscordPlayers(period.start, period.end);
   completed.set(period.start, {success: true, period, periods, currentStart, players});
  }
  const currentRows = await providerRows(period.start, period.end);
  const current = {success: true, period, periods, currentStart, players: affiliateStandings(currentRows).players.slice(0, 10)};
  const boards = await discordWeeklyLeaderboards(current, async (start: string) => {
   const board = completed.get(start);
   if (!board) throw new Error('Choose an available Discord leaderboard week.');
   return board;
  }, now);
  return Response.json(boards, {headers: {'Cache-Control': 'no-store'}});
 }
 const discord=params.get('format')==='discord';
 const result=await leaderboardResults(discord?null:params.get('period'));
 if(discord)return Response.json(discordLeaderboardPayload({...result,success:true}),{headers:{'Cache-Control':'no-store'}});
 const affiliates=result.affiliates;
 return Response.json({success:true,affiliates,players:result.players.slice(0,10),period:result.period,periods:result.periods,currentStart:result.currentStart,weighting:result.weighting,updatedAt:result.updatedAt},{headers:{'Cache-Control':'no-store'}});
}catch(error){const limited=error instanceof Error&&error.message==='PROVIDER_RATE_LIMIT';return Response.json({success:false,error:limited?'Roulo is limiting requests. The leaderboard will retry automatically within a minute.':'The provider leaderboard is temporarily unavailable. Please retry.'},{status:limited?429:503,headers:{'Cache-Control':'no-store'}});}}
