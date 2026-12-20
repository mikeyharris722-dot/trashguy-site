const fs=require('fs'),vm=require('vm'),ts=require('typescript'),assert=require('assert/strict');
let formatterCount=0,dateCalculations=0;class CountedFormatter extends Intl.DateTimeFormat{constructor(...args){super(...args);formatterCount++}formatToParts(...args){dateCalculations++;return super.formatToParts(...args)}}
const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/community-stats.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:m,exports:m.exports,require,Date,Intl:{DateTimeFormat:CountedFormatter}});
const {achievementBadgeContext,achievementBadges,londonWeek}=m.exports;
const now='2026-12-20T12:00:00Z',rows=Array.from({length:200},(_,i)=>({username:'viewer'+i%40,amount:i%10===0?1000:i+1,payoutDate:i%2?now:'2026-12-01T12:00:00Z'}));
rows.push({username:'@TIED',amount:1000,payoutDate:now},{username:'zero',amount:0,payoutDate:now},{username:'failed',amount:null,payoutDate:now});
const hunts=[{id:'finished',phase:'finished',members:[{name:'viewer1',status:'accepted'},{name:'VIEWER1',status:'accepted'},{name:'TIED',status:'pending'}]},{id:'open',phase:'collecting',members:[{name:'TIED',status:'accepted'}]}];
const ctx=achievementBadgeContext(rows,now),once=dateCalculations;
for(let i=0;i<40;i++){const badges=achievementBadges('viewer'+i,hunts,rows,now,ctx);assert.equal(badges[0].earned,i===1);assert.equal(badges[0].description,(i===1?'1 completed Community Hunt':'0 completed Community Hunts'));}
assert.equal(dateCalculations,once,'Shared context must not repeat weekly date scans per viewer');assert.equal(formatterCount,1);assert.equal(once,202);
const tied=achievementBadges('@tied',hunts,rows,now,ctx);assert.equal(tied[1].earned,true);assert.equal(tied[2].earned,true);assert.equal(tied[0].earned,false);
assert.equal(achievementBadges('failed',hunts,rows,now,ctx)[2].earned,false);
assert.equal(londonWeek('2026-03-29T23:30:00Z'),'2026-03-30');assert.equal(londonWeek('invalid'),'');
console.log('PASS shared badge context performs one date scan, uses one formatter, preserves ties, case-insensitive accounts, completed-hunt tiers, zero/failed calls and London daylight-saving boundaries.');
