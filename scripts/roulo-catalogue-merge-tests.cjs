const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),assert=require('node:assert/strict');
const dbGame={identifier:'test:existing',name:'Admin name',provider:'test',artwork_url:'https://trashguy.me/manual.webp',enabled:false};
const extra=[{...dbGame,name:'Source name',artwork_url:'https://trashguy.me/source.webp'},{identifier:'test:new',name:'New',provider:'test',artwork_url:'https://trashguy.me/new.webp'}];
const db={from(table){
  if(table==='roulo_catalogue_state')return {select(){return this},eq(){return this},maybeSingle:async()=>({data:{games:[dbGame]}})};
  return {select:async()=>({data:[{identifier:'test:new',name:'Override',enabled:false}]})};
}};
const m={exports:{}};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/roulo-catalogue.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,{module:m,exports:m.exports,require:n=>{
  if(n==='server-only'||n==='./roulo-artwork')return {};
  if(n==='./site-db')return {siteDb:()=>db};
  if(n==='@/data/roulo-catalogue.json')return [];
  if(n==='@/data/roulo-catalogue-updates.json')return extra;
  throw Error(n);
}});
(async()=>{const result=await m.exports.catalogue();assert.equal(result.length,2);assert.equal(result[0].name,'Admin name');assert.equal(result[0].enabled,false);assert.equal(result[0].artwork_url,dbGame.artwork_url);assert.equal(result[1].name,'Override');assert.equal(result[1].enabled,false);console.log('PASS deployed additions merge, database values and administrator overrides preserved');})().catch(e=>{console.error(e);process.exitCode=1});
