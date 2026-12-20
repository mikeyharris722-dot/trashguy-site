import assert from 'node:assert/strict';
import {discordWeeklyLeaderboards,discordWeeklyPeriods} from '../lib/discord-weekly-leaderboards.mjs';
const periods=Array.from({length:6},(_,i)=>{const start=new Date(Date.UTC(2026,11,5+i*7)).toISOString().slice(0,10),end=new Date(Date.UTC(2026,11,12+i*7)).toISOString().slice(0,10);return {start,end,prizes:[350,175,75,0,0,0,0,0,0,0]};});
const now=Date.parse('2027-01-10T00:00:00Z');
const result=p=>({success:true,period:p,periods:[...periods].reverse(),currentStart:periods.at(-1).start,players:[{username:'@everyone_test',wagered:1234.5}]});
const requested=[];const output=await discordWeeklyLeaderboards(result(periods.at(-1)),async start=>{requested.push(start);return result(periods.find(p=>p.start===start));},now);
assert.deepEqual(output.boards.map(b=>b.start),periods.slice(-4).map(p=>p.start));
assert.equal(requested.length,3);
assert(output.boards.every(b=>b.payload.allowed_mentions.parse.length===0&&b.payload.embeds[0].description.includes('$600.00')));
assert(output.boards[0].payload.embeds[0].description.includes('Completed'));
assert(!output.boards.at(-1).payload.embeds[0].description.includes('Completed'));
assert.deepEqual((await discordWeeklyLeaderboards({...result(periods[2]),periods:periods.slice(0,3)},async start=>result(periods.find(p=>p.start===start)),Date.parse('2026-12-20'))).boards.map(b=>b.start),periods.slice(0,3).map(p=>p.start));
await assert.rejects(discordWeeklyLeaderboards(result(periods.at(-1)),async()=>{throw Error('Provider down');},now),/Provider down/);
await assert.rejects(discordWeeklyLeaderboards(result(periods.at(-1)),async()=>result(periods[0]),now),/period changed/);
assert.deepEqual(discordWeeklyPeriods(Date.parse('2026-12-20')).map(p => p.start), ['2026-12-05', '2026-12-12', '2026-12-19']);
assert.equal(discordWeeklyPeriods(Date.parse('2026-12-25T23:59:59Z')).length, 3);
assert.deepEqual(discordWeeklyPeriods(Date.parse('2026-12-26T00:00:00Z')).map(p => p.start),
 ['2026-12-05', '2026-12-12', '2026-12-19', '2026-12-26']);
assert.deepEqual(discordWeeklyPeriods(Date.parse('2027-01-02T00:00:00Z')).map(p => p.start),
 ['2026-12-12', '2026-12-19', '2026-12-26', '2027-01-02']);
assert.throws(() => discordWeeklyPeriods(Date.parse('2026-12-04')), /has not started/);
console.log('PASS latest four weekly boards, chronological order, newest bottom, first-three-week history, $600 pool, completed/live status, no mentions and no partial output on provider failures.');
