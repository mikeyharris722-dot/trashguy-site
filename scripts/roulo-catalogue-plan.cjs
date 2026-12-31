const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function sourceModule(file) {
  const m = {exports:{}};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:m,exports:m.exports,fetch,AbortSignal});
  return m.exports;
}
const {providerName} = sourceModule('lib/slot-providers.ts');
const {normaliseSlot} = sourceModule('lib/slot-matching.ts');
function planCatalogue(current, cards, metadata = {}) {
  const games = new Map(current.map(g=>[g.identifier,{...g}]));
  const logical = new Map(current.map(g=>[normaliseSlot(g.name)+'|'+normaliseSlot(providerName(g.provider,g.producer)),g.identifier]));
  const changes=[], skipped=[];
  for (const card of cards) {
    const engine = /^\/casino\/engine\/studio\/[^/?#]+\/[^/?#]+$/.test(card.href||'');
    if (!engine && !/^\/casino\/slots\/[^/?#]+:[^/?#]+$/.test(card.href||'')) continue;
    const id=engine?card.href.slice('/casino/'.length).replaceAll('/',':'):decodeURIComponent(card.href.slice('/casino/slots/'.length));
    const meta=metadata[id];
    let name=String(card.title||'').replace(/ slot on Roulo Casino$/,'').trim();
    if(name.startsWith('Roulo Casino slot game ')) name=games.get(id)?.name||meta?.title||'';
    if(!name || /lobby$/i.test(id)){skipped.push(id);continue;}
    let image=null;
    try {const u=new URL(card.imageUrl,'https://roulobets.com');if(u.protocol==='https:'&&['roulobets.com','api.roulobets.com','studio.engine.io'].includes(u.hostname))image=u.href;}catch{}
    const game={identifier:id,name,provider:engine?id.split(':')[2]:id.split(':')[0],producer:meta?.producer||'',artwork_url:image};
    const key=normaliseSlot(name)+'|'+normaliseSlot(providerName(game.provider,game.producer));
    const target=games.get(id)||(!engine&&games.get(logical.get(key)));
    if(target){
      // Keep manual names, disabled games and already-hosted artwork intact.
      if(!target.artwork_url&&image){target.artwork_url=image;changes.push(target);}
      continue;
    }
    if(!image){skipped.push(id);continue;}
    games.set(id,game);logical.set(key,id);changes.push(game);
  }
  return {games:[...games.values()],changes:[...new Map(changes.map(g=>[g.identifier,g])).values()],skipped};
}
module.exports={planCatalogue,artwork:sourceModule('lib/roulo-artwork.ts')};
