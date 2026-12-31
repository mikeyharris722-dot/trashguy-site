// Hosted maintenance job. Ordinary public browsing only: no login, stealth,
// challenge solving, proxy rotation or retries after an access restriction.
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {planCatalogue,artwork} from './roulo-catalogue-plan.cjs';
const require=createRequire(import.meta.url);
const args=process.argv.slice(2);
const snapshot=args.indexOf('--snapshot');
const assetManifest=args.indexOf('--assets');
const prior=JSON.parse(await fs.readFile('data/roulo-catalogue-updates.json','utf8'));
const liveResponse=await fetch('https://trashguy.me/api/catalogue?all=true',{signal:AbortSignal.timeout(30000)});
if(!liveResponse.ok)throw Error('Current catalogue unavailable: '+liveResponse.status);
const current=(await liveResponse.json()).games;
if(!Array.isArray(current)||current.length<1000)throw Error('Current catalogue invalid');
let browser,page,cards,reported=0;
const imageBodies=new Map();
await fs.mkdir('.local',{recursive:true});
if(assetManifest>=0){
  const manifest=JSON.parse(await fs.readFile(args[assetManifest+1],'utf8'));
  for(const asset of manifest.assets||[])imageBodies.set(asset.url,fs.readFile(asset.path).catch(()=>null));
}
try {
  if(snapshot>=0){cards=JSON.parse(await fs.readFile(args[snapshot+1],'utf8'));}
  else {
    const {chromium}=await import('playwright');
    browser=await chromium.launch();
    page=await browser.newPage();
    let blocked=false;
    const pageErrors=[],catalogueResponses=[];
    page.on('pageerror',error=>pageErrors.push(error.message));
    page.on('response',response=>{
      const url=response.url();
      if(/(api\.roulobets\.com\/api\/(games\/catalog|engine)|game-maps\/byKey\.json)/.test(url))catalogueResponses.push({url,status:response.status()});
      if(/api\.roulobets\.com\/api\/(games\/catalog|engine)/.test(url)&&[401,403,429].includes(response.status())) blocked=true;
      if(response.request().resourceType()==='image'&&response.ok()&&/^(https:\/\/(api\.roulobets\.com|studio\.engine\.io)\/)/.test(url)) {
        const pending=response.body().catch(()=>null);imageBodies.set(url,pending);
      }
    });
    const navigation=await page.goto('https://roulobets.com/casino/slots',{waitUntil:'domcontentloaded',timeout:60000});
    console.log('Public listing HTTP '+navigation?.status());
    const gameLinks=page.locator('a[href^="/casino/slots/"],a[href^="/casino/engine/"]');
    try{await gameLinks.first().waitFor({timeout:60000});}catch{
      const diagnostic={status:navigation?.status(),title:await page.title(),headings:await page.getByRole('heading').allTextContents(),pageErrors,catalogueResponses};
      await fs.writeFile('.local/roulo-refresh-report.json',JSON.stringify({ok:false,diagnostic},null,2));
      console.log(JSON.stringify(diagnostic));
      throw Error('Roulo did not expose game cards to the hosted browser. Existing catalogue retained.');
    }
    if(blocked)throw Error('Roulo restricted hosted catalogue access. Existing catalogue retained.');
    const sort=page.getByRole('button',{name:'Sort by',exact:true});
    if(!(await sort.innerText()).includes('New Releases')){
      await sort.click();await page.getByRole('menuitem',{name:'New Releases',exact:true}).click();
    }
    const countText=await page.getByRole('heading',{name:/[\d,]+ games/}).innerText();
    reported=Number(countText.replace(/[^0-9]/g,''));
    for(let i=0;i<350;i++){
      const more=page.getByRole('button',{name:'Load More',exact:true});
      if(!await more.isVisible())break;
      const before=await gameLinks.count();
      await more.focus();await more.press('Enter');
      await page.waitForFunction(before=>document.querySelectorAll('a[href^="/casino/slots/"],a[href^="/casino/engine/"]').length>before||!Array.from(document.querySelectorAll('button')).some(e=>e.textContent==='Load More'),before,{timeout:15000});
      if(blocked)throw Error('Roulo access restricted during collection; stopped.');
      if(i%25===24)console.log('Loaded '+await gameLinks.count()+' game cards');
    }
    cards=await gameLinks.evaluateAll(els=>els.map(a=>({href:a.getAttribute('href'),title:a.querySelector('img')?.alt||'',imageUrl:a.querySelector('img')?.getAttribute('src')})));
    if(reported<1000||cards.length<reported*0.95)throw Error('Incomplete catalogue listing; existing catalogue retained.');
  }
  let metadata={};
  const source=await fetch('https://roulobets.com/game-maps/byKey.json',{signal:AbortSignal.timeout(25000)});
  if(source.ok)metadata=(await source.json()).entries||{};
  const plan=planCatalogue(current,cards,metadata);
  let staticArtwork=new Map();
  try{staticArtwork=await artwork.refreshArtworkIndex();}catch{}
  const updates=new Map(prior.map(g=>[g.identifier,g]));
  const sharp=require('sharp');
  const artworkFailures=[];
  let cursor=0,rateLimited=false;
  await Promise.all(Array.from({length:6},async()=>{while(cursor<plan.changes.length){
    const game=plan.changes[cursor++];
    let url=game.artwork_url;
    if(!imageBodies.has(url)&&url?.startsWith('https://api.roulobets.com/'))url=artwork.findArtwork(staticArtwork,{...game,identifier2:metadata[game.identifier]?.identifier2})||url;
    try{
    let bytes=await imageBodies.get(url);
    if(!bytes){
      if(rateLimited)throw Error('Artwork source rate limited; retained placeholder');
      const response=await fetch(url,{signal:AbortSignal.timeout(20000)});
      if(response.status===429)rateLimited=true;
      if(!response.ok)throw Error('Artwork HTTP '+response.status);
      bytes=Buffer.from(await response.arrayBuffer());
    }
    if(!bytes||bytes.length>3000000)throw Error('Artwork invalid for '+game.name);
    const info=await sharp(bytes).metadata();
    if(!info.width||!info.height||!['webp','png','jpeg'].includes(info.format))throw Error('Invalid image for '+game.name);
    const file=crypto.createHash('sha256').update(bytes).digest('hex').slice(0,32)+'.webp';
    await fs.mkdir('public/slot-artwork/roulo-sync',{recursive:true});
    await sharp(bytes).resize({width:480,withoutEnlargement:true}).webp({quality:85}).toFile('public/slot-artwork/roulo-sync/'+file);
    updates.set(game.identifier,{...game,artwork_url:'https://trashguy.me/slot-artwork/roulo-sync/'+file});
    }catch(e){
      artworkFailures.push({identifier:game.identifier,name:game.name,error:e.message});
      // Keep the game available, with the UI's honest missing-artwork fallback.
      if(!current.some(g=>g.identifier===game.identifier))updates.set(game.identifier,{...game,artwork_url:null});
    }
  }}));
  const result=[...updates.values()].sort((a,b)=>a.identifier.localeCompare(b.identifier));
  await fs.writeFile('data/roulo-catalogue-updates.json',JSON.stringify(result,null,2)+'\n');
  await fs.mkdir('.local',{recursive:true});
  const report={reported,cards:cards.length,uniqueCards:new Set(cards.map(c=>c.href)).size,before:current.length,after:plan.games.length,changed:plan.changes.length,artworkFailures,skipped:plan.skipped,newGames:plan.changes.filter(g=>!current.some(c=>c.identifier===g.identifier)).map(g=>({name:g.name,provider:g.provider,identifier:g.identifier}))};
  await fs.writeFile('.local/roulo-refresh-report.json',JSON.stringify(report,null,2));
  console.log(JSON.stringify({...report,newGames:report.newGames.slice(0,15)},null,2));
} finally {await browser?.close();}
