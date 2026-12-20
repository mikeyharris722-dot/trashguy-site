import type {PrizeSettings} from '@/lib/prize-settings';
import {WEEKLY_WAGER_TARGETS,WEEKLY_MONSTERS} from '@/lib/weekly-program';
const dollars=(n:number)=>'$'+n.toLocaleString('en-US');
export default function AffiliateRewards({settings}:{settings?:PrizeSettings}) {
  const ladders=[{title:'Weekly wager rewards',detail:'Weighted wager',targets:settings?.weeklyWager?.targets||WEEKLY_WAGER_TARGETS},
    {title:'Weekly Trash Monsters',detail:'Slot-call winnings',targets:settings?.trashBosses||WEEKLY_MONSTERS}];
  return <section className="home-rewards grid gap-3 lg:grid-cols-2" aria-label="Affiliate rewards">
    <div data-home-reveal className="home-affiliate-card rounded-2xl border border-purple-300/20 bg-black/55 p-4 backdrop-blur-sm sm:p-5 lg:col-span-2">
      <h3 className="text-center text-sm font-black tracking-wide text-purple-100 sm:text-lg">🎁 AFFILIATE REWARDS</h3>
      <p className="mt-2 text-center text-xs font-semibold text-white/65 sm:text-sm">$50+ weekly weighted wager on the previous or current weekly leaderboard</p>
      <ul className="home-affiliate-benefits mx-auto mt-3 grid max-w-3xl gap-2 text-xs font-semibold text-white/80 sm:grid-cols-2 sm:text-sm">
        <li>⭐ Daily $50 bonus buy <span className="block pl-5 text-white/55">50/50 with $20 guaranteed</span></li>
        <li>⭐ Weekly wager rewards</li><li>⭐ Weekly slot call monster rewards</li><li>⭐ Prediction winners</li>
      </ul>
    </div>
    {ladders.map(ladder=><div data-home-reveal key={ladder.title} className="home-reward-card rounded-2xl border border-purple-300/15 bg-black/55 p-4 backdrop-blur-sm sm:p-5">
      <h3 className="text-sm font-black text-purple-100">{ladder.title}</h3>
      <table className="mt-3 w-full text-left text-xs sm:text-sm"><thead className="text-white/45"><tr><th className="pb-2 font-medium">{ladder.detail}</th><th className="pb-2 text-right font-medium">Reward</th></tr></thead>
        <tbody>{ladder.targets.map(t=><tr key={t.target} className="border-t border-white/5"><th className="py-2 font-semibold text-white/75">{dollars(t.target)}</th><td className="py-2 text-right font-bold text-purple-200">{dollars(t.reward)}</td></tr>)}</tbody>
      </table>
    </div>)}
  </section>;
}
