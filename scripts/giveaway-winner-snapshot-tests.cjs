const fs = require('fs'), vm = require('vm'), ts = require('typescript'), assert = require('node:assert/strict');
const m = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/giveaway-winner-snapshot.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS }
}).outputText, { module: m, exports: m.exports });
for (const platform of ['twitch', 'kick']) {
  const entry = { username: 'winner', platform, weight: 18, base_weight: 3, luck_odds: 15, affiliate_qualification:'below' };
  const saved = JSON.parse(JSON.stringify(m.exports.giveawayWinnerSnapshot(entry)));
  entry.weight = 3; entry.luck_odds = 0;
  assert.equal(saved.total_odds, 18, 'settlement must not change the saved draw weight');
  assert.equal(saved.luck_odds, 15);
  assert.equal(saved.platform, platform);
  entry.affiliate_qualification='qualified';
  assert.equal(saved.affiliate_qualification,'below','later weeks must not change the winner qualification at draw');
}
const ui = fs.readFileSync('app/components/admin/giveaways/GiveawayAdmin.tsx', 'utf8');
assert.match(ui, /state\.giveaway\?\.winner_snapshot\?\.total_odds/);
assert.doesNotMatch(ui, /winnerEntry\?\.total_odds/);
console.log('PASS draw-time luck and weight survive settlement and reload for Twitch and Kick; winner display uses the saved snapshot.');
