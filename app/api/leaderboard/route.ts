import {after} from 'next/server';
import {unstable_cache} from 'next/cache';
import {discordLeaderboardPayload} from '@/lib/discord-leaderboard-payload.mjs';
import {leaderboardResults,providerRows} from '@/lib/leaderboard-provider';
import {affiliateStandings} from '@/lib/leaderboard-data';
import {discordWeeklyLeaderboards} from '@/lib/discord-weekly-leaderboards.mjs';
export const runtime='nodejs';
export const maxDuration=60;
const readLeaderboard=(selected?:string|null)=>leaderboardResults(selected,{afterResponse:after});
const completedDiscordPlayers=unstable_cache(async(start:string,end:string)=>{
 return affiliateStandings(await providerRows(start,end,{fresh:true})).players.slice(0,10);
},['discord-weekly-completed-players-v1'],{revalidate:3600});
export async function GET(request:Request){try{
 const params=new URL(request.url).searchParams;
 if(params.get('format')==='discord-current'){
  const current=await readLeaderboard();
  const period=current.period;
  return Response.json({boards:[{start:period.start,end:period.end,weekNumber:period.weekNumber,cycleStart:period.cycleStart,payload:discordLeaderboardPayload({...current,success:true})}],updatedAt:new Date().toISOString()},{headers:{'Cache-Control':'no-store'}});
 }
 if(params.get('format')==='discord-weeks'){
  const current=await readLeaderboard();
  return Response.json(await discordWeeklyLeaderboards({...current,success:true},async(start:string)=>{
   const period=current.periods.find(p=>p.start===start);
   if(!period)throw Error('Choose an available Discord leaderboard week.');
   const players=Date.parse(period.start+'T00:00:00Z')>Date.now()?[]:
    Date.parse(period.end+'T00:00:00Z')<=Date.now()?await completedDiscordPlayers(period.start,period.end):
    (await readLeaderboard(start)).players;
   return {...current,period,players};
  }),{headers:{'Cache-Control':'no-store'}});
 }
 const discord=params.get('format')==='discord';
 const result=await readLeaderboard(discord?null:params.get('period'));
 if(discord)return Response.json(discordLeaderboardPayload({...result,success:true}),{headers:{'Cache-Control':'no-store'}});
 const affiliates=result.affiliates;
 return Response.json({success:true,affiliates,players:result.players.slice(0,10),period:result.period,periods:result.periods,currentStart:result.currentStart,weighting:result.weighting,updatedAt:result.updatedAt},{headers:{'Cache-Control':'no-store'}});
}catch(error){const limited=error instanceof Error&&error.message==='PROVIDER_RATE_LIMIT';return Response.json({success:false,error:limited?'Roulo is limiting requests. The leaderboard will retry automatically within a minute.':'The provider leaderboard is temporarily unavailable. Please retry.'},{status:limited?429:503,headers:{'Cache-Control':'no-store'}});}}
