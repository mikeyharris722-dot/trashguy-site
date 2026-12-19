"use client";
import {useEffect,useRef,useState} from 'react';

export default function HomeGiveawayTotal({total,winners,loading}:{total:number;winners:number;loading:boolean}){
 const root=useRef<HTMLDivElement>(null),shown=useRef(0);
 const [visible,setVisible]=useState(false),[amount,setAmount]=useState(0);
 useEffect(()=>{
  if(!root.current)return;
  if(!('IntersectionObserver' in window)){setVisible(true);return;}
  const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setVisible(true);observer.disconnect();}},{threshold:.2});
  observer.observe(root.current);return()=>observer.disconnect();
 },[]);
 useEffect(()=>{
  if(!visible||loading)return;
  const target=Number.isFinite(total)?Math.max(0,total):0;
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0;const from=shown.current,start=performance.now();
  const finish=()=>{cancelAnimationFrame(frame);shown.current=target;setAmount(target);};
  if(media.matches){finish();return;}
  const duration=from===0?1500:500;
  const step=(now:number)=>{const t=Math.min(1,(now-start)/duration);const next=from+(target-from)*(1-Math.pow(1-t,3));shown.current=next;setAmount(next);if(t<1)frame=requestAnimationFrame(step);};
  frame=requestAnimationFrame(step);media.addEventListener('change',finish);
  return()=>{cancelAnimationFrame(frame);media.removeEventListener('change',finish);};
 },[visible,loading,total]);
 const format=(n:number)=>'$'+Math.round(n).toLocaleString('en-US');
 return <div ref={root} className="home-giveaway-total" data-home-reveal>
  <h2><span aria-hidden="true"/>Total given away</h2>
  <div className="home-giveaway-amount" aria-label={loading?'Loading giveaway total':format(total)+' given away'}>
   <span aria-hidden="true">{loading?'—':format(amount)}</span>
  </div>
  <div className="home-giveaway-caption"><span>And counting</span><span className="home-giveaway-winners">{loading?'Loading winners…':winners.toLocaleString('en-US')+' winners'}</span></div>
 </div>;
}
