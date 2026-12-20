const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const moduleFor=(source,mocks={})=>{const m={exports:{}};vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:m,exports:m.exports,require:n=>{if(n in mocks)return mocks[n];throw Error('Unexpected dependency '+n);},process:{env:{}},Set,Map,Date,console});return m.exports;};
const status=moduleFor(fs.readFileSync('lib/giveaway-affiliate-status.ts','utf8')).giveawayAffiliateStatus;
let names={currentNames:new Set(),previousNames:new Set()},link={id:'linked',twitch_username:'twitch_user',kick_username:'kick_user',kick_user_id:'42',roulo_username:'roulo_user',role:'vip',is_in_discord:true};
let writes=0;
const db={from(table){assert.equal(table,'roulo_links','qualification must never read or write luck');let patch;const q={select(){return q;},eq(){return q;},in(){return q;},limit(){return q;},maybeSingle:async()=>({data:{...link},error:null}),update(value){patch=value;return q;},then(ok,bad){if(patch){writes++;Object.assign(link,patch);}return Promise.resolve({error:null}).then(ok,bad);}};return q;}};
const api=moduleFor(fs.readFileSync('lib/chat-giveaway-entry.ts','utf8')+'\nexport const testBoost=getSavedRouloBoost;',{
 '@/lib/giveaway-affiliate':{giveawayAffiliateLists:async()=>names,giveawayAffiliateStatus:status},
 '@/lib/vip':{VIP_WAGER_REQUIREMENT:10000},'next/server':{},'@/lib/review-client':{createClient:()=>db},
});
(async()=>{
 for(const period of ['currentNames','previousNames']){
  names={currentNames:new Set(),previousNames:new Set()};names[period].add('roulo_user');
  const twitch=await api.testBoost('twitch_user','twitch'),kick=await api.testBoost('kick_user','kick','42');
  assert.equal(twitch.weight,3);assert.equal(kick.weight,3);assert.equal(twitch.role,'affiliate');assert.equal(kick.isVip,false);
 }
 names={currentNames:new Set(),previousNames:new Set()};const below=await api.testBoost('twitch_user','twitch');assert.equal(below.role,'viewer');assert.equal(below.weight,2);assert.equal(below.isVip,false);
 assert.equal(writes,5);assert.equal(link.role,'viewer');
 console.log('PASS Twitch/Kick share either-week affiliate bonus, $50 qualification drives base weight, former VIP adds no bonus, below-threshold accounts remain valid viewers, and no luck wallet is touched.');
})().catch(e=>{console.error(e);process.exitCode=1;});
