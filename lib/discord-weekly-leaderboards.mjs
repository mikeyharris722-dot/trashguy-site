import {discordLeaderboardPayload} from './discord-leaderboard-payload.mjs';
/** Stable chronological slots let Discord display newest at the bottom without deleting posts. */
export async function discordWeeklyLeaderboards(current,readPeriod,now=Date.now()) {
 if(!current.success||!Array.isArray(current.periods))throw Error('Weekly leaderboard periods are unavailable.');
 const periods=current.periods.filter(p=>Date.parse(p.end)-Date.parse(p.start)===7*86400000&&Date.parse(p.start+'T00:00:00Z')<=now)
  .sort((a,b)=>a.start.localeCompare(b.start)).slice(-4);
 if(!periods.length||new Set(periods.map(p=>p.start)).size!==periods.length)throw Error('No valid weekly leaderboard periods.');
 const boards=[];
 for(const period of periods){
  const result=period.start===current.period?.start?current:await readPeriod(period.start);
  if(result.period?.start!==period.start||result.period?.end!==period.end)throw Error('Weekly leaderboard period changed during refresh.');
  boards.push({start:period.start,end:period.end,payload:discordLeaderboardPayload({...result,success:true},{historical:true,now})});
 }
 return {boards,updatedAt:new Date(now).toISOString()};
}

// Discord starts at the approved weekly anchor independently of the website's prize settings.
const weekMs = 7 * 24 * 60 * 60 * 1000;
const anchor = Date.UTC(2026, 11, 5);
const prizes = [350, 175, 75, 0, 0, 0, 0, 0, 0, 0];

export function discordWeeklyPeriods(now = Date.now()) {
 if (!Number.isFinite(now) || now < anchor) throw new Error('The weekly Discord leaderboard has not started.');
 const currentWeek = Math.floor((now - anchor) / weekMs);
 const firstWeek = Math.max(0, currentWeek - 3);
 return Array.from({length: currentWeek - firstWeek + 1}, (_, offset) => {
  const start = anchor + (firstWeek + offset) * weekMs;
  return {
   start: new Date(start).toISOString().slice(0, 10),
   end: new Date(start + weekMs).toISOString().slice(0, 10),
   prizes: [...prizes],
  };
 });
}
