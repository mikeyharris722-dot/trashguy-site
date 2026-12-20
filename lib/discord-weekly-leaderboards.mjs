import {discordLeaderboardPayload} from './discord-leaderboard-payload.mjs';
/** Stable chronological slots let Discord display newest at the bottom without deleting posts. */
export async function discordWeeklyLeaderboards(current,readPeriod,now=Date.now()) {
 if(!current.success||!Array.isArray(current.periods))throw Error('Weekly leaderboard periods are unavailable.');
 const periods=current.periods.filter(p=>p.cycleStart===current.period?.cycleStart&&p.weekNumber>=1&&p.weekNumber<=4)
  .sort((a,b)=>a.weekNumber-b.weekNumber);
 if(periods.length!==4||periods.some((p,i)=>p.weekNumber!==i+1)||new Set(periods.map(p=>p.start)).size!==4)throw Error('Four labelled weeks for the current monthly cycle are required.');
 const boards=[];
 for(const period of periods){
  const result=period.start===current.period?.start?current:await readPeriod(period.start);
  if(result.period?.start!==period.start||result.period?.end!==period.end)throw Error('Weekly leaderboard period changed during refresh.');
  boards.push({start:period.start,end:period.end,weekNumber:period.weekNumber,cycleStart:period.cycleStart,payload:discordLeaderboardPayload({...result,success:true},{historical:true,now})});
 }
 return {boards,updatedAt:new Date(now).toISOString()};
}
