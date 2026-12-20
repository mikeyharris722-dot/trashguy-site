"use client";
const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
const format=(n:number)=>currency.format(Math.round(n));

export default function HomeGiveawayTotal({total,winners,loading}:{total:number;winners:number;loading:boolean}){
 const amount=Number.isFinite(total)?Math.max(0,total):0;
 return <div className="home-giveaway-total" data-home-reveal>
  <h2><span aria-hidden="true"/>Total given away</h2>
  <div className="home-giveaway-amount" aria-label={loading?'Loading giveaway total':format(amount)+' given away'}>
   <span key={loading?'loading':amount} className={loading?'':'home-total-ready'} aria-hidden="true">{loading?'—':format(amount)}</span>
  </div>
  <div className="home-giveaway-caption"><span>And counting</span><span className="home-giveaway-winners">{loading?'Loading winners…':winners.toLocaleString('en-US')+' winners'}</span></div>
 </div>;
}
