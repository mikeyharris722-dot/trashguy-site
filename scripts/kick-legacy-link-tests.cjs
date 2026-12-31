const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
let rows=[],readError=false,queries=[],writes=[];
const db={from(table){assert.equal(table,'roulo_links');const filters=[];queries.push(filters);const q={select(){return q},eq(k,v){filters.push([k,v]);return q},is(k,v){filters.push([k,v]);return q},in(k,v){filters.push([k,v]);return q},limit(){return q},update(value){writes.push(value);return q},maybeSingle:async()=>({data:rows.find(r=>filters.every(([k,v])=>Array.isArray(v)?v.includes(r[k]):r[k]===v))||null,error:readError?{message:'offline'}:null}),then(resolve,reject){return Promise.resolve({error:null}).then(resolve,reject)}};return q;}};
const m={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/chat-giveaway-entry.ts','utf8')+'\nexports.lookupForTest=getSavedRouloBoost;',{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:m,exports:m.exports,require:n=>{
 if(n==='@/lib/review-client')return {createClient:()=>db};
 if(n==='@/lib/giveaway-affiliate')return {giveawayAffiliateLists:async()=>({}),giveawayAffiliateStatus:()=> 'qualified'};
 if(n==='@/lib/vip')return {VIP_WAGER_REQUIREMENT:10000};
 if(n==='next/server')return {NextResponse:{json:Response.json}};
 throw Error(n);
},process:{env:{}},console});
const lookup=m.exports.lookupForTest;
(async()=>{
 rows=[{id:'legacy',kick_username:'lw666',kick_user_id:null,twitch_username:null,roulo_username:'lw669',is_in_discord:false}];
 let value=await lookup('LW666','kick','63377253');assert.equal(value.rouloUsername,'lw669');assert.equal(value.weight,2);assert(queries.some(q=>q.some(([k,v])=>k==='kick_user_id'&&v===null)));
 rows=[{...rows[0],kick_user_id:'different-user'}];assert.equal((await lookup('lw666','kick','63377253')).rouloUsername,null,'never claim an account bound to a different Kick ID');
 rows=[{...rows[0],kick_username:'lw666_',kick_user_id:null}];assert.equal((await lookup('lw666','kick','63377253')).rouloUsername,null,'legacy fallback requires an exact login');
 rows=[{...rows[0],kick_username:'new-name',kick_user_id:'63377253'}];assert.equal((await lookup('lw666','kick','63377253')).rouloUsername,'lw669','numeric ID remains preferred');
 readError=true;await assert.rejects(lookup('lw666','kick','63377253'),/verify linked account/);
 assert(writes.every(w=>!('luck' in w)&&!('kick_user_id' in w)));
 console.log('PASS legacy Kick-only Roulo lookup, numeric-ID priority, exact-name fallback, mismatched IDs refused, read errors and no identity/luck changes.');
})().catch(e=>{console.error(e);process.exitCode=1});
