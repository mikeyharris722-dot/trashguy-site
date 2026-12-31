const fs=require('fs'),vm=require('vm'),ts=require('typescript'),assert=require('node:assert/strict');
let winner={id:'draw',winner_username:'alice',finished_at:'2026-12-31T00:00:00Z'},platform='kick',link=null,writes=new Map(),reads=[],fail=false;
const db={from(table){reads.push(table);const q={select(){return q},eq(){return q},order(){return q},limit(){return q},maybeSingle:async()=>({data:table==='chat_giveaways'?winner:table==='chat_giveaway_entries'?{platform}:link,error:fail?{message:'unavailable'}:null}),upsert:async(row)=>{if(!writes.has(row.id))writes.set(row.id,row);return {error:null}}};return q;}};
const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/kick-winner-chat.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:m,exports:m.exports,require:n=>n==='server-only'?{}:n==='./site-db'?{siteDb:()=>db}:require(n),Date});
const input={eventId:'message-1',senderId:'123',username:'alice',message:'Here!',sentAt:Date.parse('2026-12-31T00:00:10Z')};
(async()=>{
 await m.exports.saveKickWinnerChat(input);assert.equal(writes.size,1);let row=[...writes.values()][0];assert.equal(row.platform,'kick');assert.equal(row.username,'alice');assert.equal(row.message,'Here!');assert.match(row.id,/^[a-f0-9-]{36}$/);
 await m.exports.saveKickWinnerChat(input);assert.equal(writes.size,1,'Kick retries deduplicate');
 await m.exports.saveKickWinnerChat({...input,eventId:'before',sentAt:Date.parse('2026-12-30T23:59:59Z')});assert.equal(writes.size,1,'pre-draw message ignored');
 await m.exports.saveKickWinnerChat({...input,eventId:'other',username:'someone_else'});assert.equal(writes.size,1);
 platform='twitch';await m.exports.saveKickWinnerChat({...input,eventId:'same-name'});assert.equal(writes.size,1,'same name on another platform is insufficient');
 link={twitch_username:'alice',kick_username:'kickalice'};await m.exports.saveKickWinnerChat({...input,eventId:'linked',username:'kickalice'});assert.equal(writes.size,2);row=[...writes.values()][1];assert.equal(row.username,'alice','canonical winner key matches existing panel');assert.equal(row.display_name,'kickalice');
 winner={...winner,winner_username:null};await m.exports.saveKickWinnerChat({...input,eventId:'reset'});assert.equal(writes.size,2,'reset giveaway captures no old winner');
 fail=true;await assert.rejects(m.exports.saveKickWinnerChat(input),/temporarily unavailable/);
 assert(!reads.includes('giveaway_luck'));assert(!reads.includes('rewards'));
 console.log('PASS Kick winner chat, verified linked identities, cross-platform names, pre-draw/reset guards, replay deduplication, retryable outages and no luck/reward writes.');
})().catch(e=>{console.error(e);process.exitCode=1});
