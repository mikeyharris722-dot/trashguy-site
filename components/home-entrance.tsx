"use client";
import {useEffect,useRef,type ReactNode} from 'react';

export default function HomeEntrance({children}:{children:ReactNode}){
 const root=useRef<HTMLElement>(null);
 useEffect(()=>{
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  if(media.matches||!root.current||!('IntersectionObserver' in window))return;
  const cards=Array.from(root.current.querySelectorAll<HTMLElement>('[data-home-reveal]'));
  const observer=new IntersectionObserver(entries=>{
   let delay=0;
   for(const entry of entries)if(entry.isIntersecting){
    const card=entry.target as HTMLElement;
    card.style.setProperty('--reveal-delay',`${delay++*85}ms`);
    card.classList.add('home-revealed');observer.unobserve(card);
   }
  },{threshold:.12});
  cards.forEach(card=>{card.classList.add('home-reveal-ready');observer.observe(card);});
  const showAll=()=>{if(media.matches)cards.forEach(card=>card.classList.add('home-revealed'));};
  media.addEventListener('change',showAll);
  return()=>{observer.disconnect();media.removeEventListener('change',showAll);};
 },[]);
 return <section ref={root} className="home-dashboard space-y-4 sm:space-y-5">{children}</section>;
}
