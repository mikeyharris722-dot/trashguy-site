const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const cache={};function load(name){if(cache[name])return cache[name];const m={exports:{}};cache[name]=m.exports;vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/'+name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:m,exports:m.exports,require:n=>n.startsWith('./')?load(n.slice(2)):require(n),Date,Set,Map});return cache[name]=m.exports;}
const {weeklyPeriod,weeklyProgramSettings,weeklyPeriodLabel}=load('weekly-program'),{defaultPrizeSettings,resolvedPrizeSettings,validatePrizeSettings}=load('prize-settings'),{leaderboardPeriods}=load('leaderboard-data');
const legacy={...defaultPrizeSettings,leaderboardStart:'2026-12-05',leaderboardEnd:'2027-01-05'};
const weekly=weeklyProgramSettings(legacy),now=Date.parse('2026-12-20T12:00:00Z'),s=resolvedPrizeSettings(weekly,now);
assert.equal(s.leaderboardStart,'2026-12-19');assert.equal(s.leaderboardEnd,'2026-12-26');
assert.equal(weeklyPeriod('2026-12-05',Date.parse('2026-12-11T23:59:59.999Z')).start,'2026-12-05');
assert.equal(weeklyPeriod('2026-12-05',Date.parse('2026-12-12T00:00:00Z')).start,'2026-12-12');
assert.equal(weeklyPeriod('2026-12-05',Date.parse('2027-01-02T00:00:00Z')).end,'2027-01-05');
for(const [stamp,start,end,number]of [
 ['2027-01-04T23:59:59Z','2026-12-26','2027-01-05',4],
 ['2027-01-05T00:00:00Z','2027-01-05','2027-01-12',1],
 ['2027-02-28T12:00:00Z','2027-02-26','2027-03-05',4],
 ['2028-02-29T12:00:00Z','2028-02-26','2028-03-05',4]]){
 const period=weeklyPeriod('2026-12-05',Date.parse(stamp));assert.equal(period.start,start);assert.equal(period.end,end);assert.equal(period.weekNumber,number);
}
assert.equal(weeklyPeriodLabel(weeklyPeriod('2026-12-05',Date.parse('2027-01-02'))),'WEEK 4 · 25 Dec 2026 – 4 Jan 2027 · 7pm EST');
const periods=leaderboardPeriods(s,now);assert.deepEqual(Array.from(periods.slice(0,4),p=>p.start),['2026-12-26','2026-12-19','2026-12-12','2026-12-05']);
assert(periods.slice(1,4).every(p=>Date.parse(p.end)-Date.parse(p.start)===7*86400000&&p.prizes.reduce((a,b)=>a+b,0)===600));
assert.equal(new Set(periods.map(p=>p.start)).size,periods.length);
assert.equal(s.weeklyWager.start,s.leaderboardStart);assert.equal(s.weeklyWager.end,'2026-12-25');
assert.equal(s.weeklyWager.targets.reduce((a,t)=>a+t.reward,0),70);
assert.equal(JSON.stringify(s.trashBosses),'[{"target":500,"reward":5},{"target":1000,"reward":10},{"target":2500,"reward":20}]');
assert.equal(JSON.stringify(weekly.leaderboardArchives),JSON.stringify(legacy.leaderboardArchives));
assert.equal(validatePrizeSettings(s).leaderboardSchedule.anchor,'2026-12-05');
assert.throws(()=>validatePrizeSettings({...s,leaderboardEnd:'2026-12-27'}),/four-week/);
assert.throws(()=>weeklyPeriod('2026-02-30',now),/anchor/);
assert.equal(resolvedPrizeSettings(legacy,now).leaderboardEnd,'2027-01-05');
console.log('PASS anchored weeks, exact midnight rollover, year boundary, two backdated weeks, $600 prizes, $70 stacked wager ladder, corrected monsters, aligned claim dates, preserved archives and legacy settings.');
