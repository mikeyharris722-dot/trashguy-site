import type {PrizeSettings} from './prize-settings';
const DAY = 86400000;
export const WEEKLY_LEADERBOARD_PRIZES = [350,175,75,0,0,0,0,0,0,0];
export const WEEKLY_WAGER_TARGETS = [
  {id:'weekly-1k',target:1000,reward:5},
  {id:'weekly-2500',target:2500,reward:10},
  {id:'weekly-5k',target:5000,reward:20},
  {id:'weekly-10k',target:10000,reward:35},
];
export const WEEKLY_MONSTERS = [{target:500,reward:5},{target:1000,reward:10},{target:2500,reward:20}];
export function leaderboardESTDate(value:string) {
  return new Date(Date.parse(value+'T00:00:00Z')-5*3600000).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
}
export function weeklyPeriodLabel(period:{start:string;end:string;weekNumber?:number}) {
  return (period.weekNumber?'WEEK '+period.weekNumber+' · ':'')+leaderboardESTDate(period.start)+' – '+leaderboardESTDate(period.end)+' · 7pm EST';
}
export function weeklyPeriod(anchor:string, now=Date.now()) {
  const from=Date.parse(anchor+'T00:00:00Z');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(anchor)||!Number.isFinite(from)||new Date(from).toISOString().slice(0,10)!==anchor||!Number.isFinite(now))throw Error('Choose a valid weekly anchor date.');
  if(new Date(from).getUTCDate()!==5)throw Error('The monthly anchor must be the 4th at 7pm EST (5th at 00:00 UTC).');
  const date=new Date(Math.max(now,from)),month=date.getUTCMonth(),year=date.getUTCFullYear();
  let cycle=Date.UTC(year,month,5);
  if(date.getTime()<cycle)cycle=Date.UTC(year,month-1,5);
  const cycleDate=new Date(cycle),next=Date.UTC(cycleDate.getUTCFullYear(),cycleDate.getUTCMonth()+1,5);
  const index=Math.min(3,Math.max(0,Math.floor((now-cycle)/(7*DAY))));
  const iso=(value:number)=>new Date(value).toISOString().slice(0,10);
  return {start:iso(cycle+index*7*DAY),end:iso(index===3?next:cycle+(index+1)*7*DAY),
    weekNumber:index+1,cycleStart:iso(cycle),cycleEnd:iso(next)};
}
/** An explicit conversion; never replace history or change an account's luck. */
export function weeklyProgramSettings(settings:PrizeSettings):PrizeSettings {
  const anchor=settings.leaderboardSchedule?.anchor||settings.leaderboardStart;
  return {...settings,leaderboardSchedule:{cadence:'weekly',anchor},leaderboardStart:anchor,
    leaderboardEnd:weeklyPeriod(anchor,Date.parse(anchor)).end,leaderboard:[...WEEKLY_LEADERBOARD_PRIZES],
    weeklyWager:{enabled:true,periodMode:'leaderboard',start:anchor,end:new Date(Date.parse(anchor)+6*DAY).toISOString().slice(0,10),targets:WEEKLY_WAGER_TARGETS.map(t=>({...t}))},
    trashBossesEnabled:true,trashBosses:WEEKLY_MONSTERS.map(t=>({...t})),
    navigation:{tournaments:settings.navigation?.tournaments!==false,community:false}};
}
