"use client";
import {useEffect,useRef,useState} from 'react';
const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
const format=(n:number)=>currency.format(Math.round(n));

export default function HomeGiveawayTotal({total,winners,loading}:{total:number;winners:number;loading:boolean}){
 const root=useRef<HTMLDivElement>(null),number=useRef<HTMLSpanElement>(null),shown=useRef(0);
 const [visible,setVisible]=useState(false);
 useEffect(()=>{
  if(!root.current)return;
  if(!('IntersectionObserver' in window)){setVisible(true);return;}
  const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setVisible(true);observer.disconnect();}},{threshold:.2});
  observer.observe(root.current);return()=>observer.disconnect();
 },[]);
 useEffect(()=>{
  if(!visible||loading||!number.current)return;
  const target=Number.isFinite(total)?Math.max(0,total):0;
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0,start:number|undefined;const from=shown.current;
  // Only this text node changes per frame; the surrounding React tree stays idle.
  const paint=(value:number)=>{shown.current=value;const text=format(value);if(number.current&&number.current.textContent!==text)number.current.textContent=text;};
  const finish=()=>{cancelAnimationFrame(frame);paint(target);};
  if(media.matches){finish();return;}
  if(from===target){paint(target);return;}
  const duration=from===0?1000:400;
  const step=(now:number)=>{start??=now;const t=Math.min(1,(now-start)/duration);paint(from+(target-from)*(1-Math.pow(1-t,3)));if(t<1)frame=requestAnimationFrame(step);};
  frame=requestAnimationFrame(step);media.addEventListener('change',finish);
  return()=>{cancelAnimationFrame(frame);media.removeEventListener('change',finish);};
 },[visible,loading,total]);
 return <div ref={root} className="home-giveaway-total" data-home-reveal>
  <h2><span aria-hidden="true"/>Total given away</h2>
  <div className="home-giveaway-amount" aria-label={loading?'Loading giveaway total':format(total)+' given away'}>
   <span ref={number} aria-hidden="true">{loading?'—':format(0)}</span>
  </div>
  <div className="home-giveaway-caption"><span>And counting</span><span className="home-giveaway-winners">{loading?'Loading winners…':winners.toLocaleString('en-US')+' winners'}</span></div>
 </div>;
}
