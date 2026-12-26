const fs=require('fs'),vm=require('vm'),ts=require('typescript'),assert=require('assert/strict');
let requests=[],status=200,body={ok:true};const m={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/kick-slot-call.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:m,exports:m.exports,require:n=>n==='server-only'?{}:require(n),AbortSignal,fetch:async(url,options)=>{requests.push({url,options});return Response.json(body,{status})}});
(async()=>{await m.exports.submitKickSlotCall('alice','Wanted Dead or a Wild');assert.equal(requests[0].url,'https://trashguy.me/api/slot-calls');assert.equal(requests[0].options.method,'POST');assert.equal(requests[0].options.redirect,'error');assert(requests[0].options.signal);assert.deepEqual(JSON.parse(requests[0].options.body),{username:'alice',slotName:'Wanted Dead or a Wild',platform:'kick'});
for(const code of [400,409]){status=code;await m.exports.submitKickSlotCall('alice','duplicate')}
for(const code of [401,403,429,500,503]){status=code;await assert.rejects(m.exports.submitKickSlotCall('alice','retry'),/temporarily unavailable/)}
status=200;body={ok:false};await assert.rejects(m.exports.submitKickSlotCall('alice','retry'),/not confirmed/);
console.log('PASS Kick uses the exact Twitch slot-call endpoint with Kick identity, bounded fetch, no redirects, duplicate/invalid acknowledgement and retryable outage handling. No live slot calls.');})().catch(e=>{console.error(e);process.exitCode=1});
