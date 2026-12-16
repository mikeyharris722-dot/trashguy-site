const fs=require('fs'),vm=require('vm'),ts=require('typescript'),assert=require('node:assert/strict');
function load(file){const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{module:m,exports:m.exports,Set});return m.exports;}
const {giveawayAffiliateStatus:status}=load('lib/giveaway-affiliate-status.ts');
const {isAffiliateWeighted}=load('lib/affiliate.ts');
assert.equal(isAffiliateWeighted(49.99),false);assert.equal(isAffiliateWeighted(50),true);
const lists={currentNames:new Set(['current']),previousNames:new Set(['previous'])};
assert.equal(status('@PREVIOUS',lists),'qualified');
assert.equal(status('current',lists),'qualified');
assert.equal(status('below',lists),'below');
assert.equal(status('',lists),'unlinked');
assert.equal(status('below',{...lists,previousNames:null}),'unavailable');
assert.equal(status('current',{...lists,previousNames:null}),'qualified');
assert.equal(status('previous',{...lists,currentNames:null}),'qualified');
assert.equal(status('below',{currentNames:new Set(),previousNames:new Set()}),'below');
console.log('PASS $50 inclusive, either leaderboard qualifies, case normalization, below-both marker, missing account and unavailable data never misreported as under $50.');
