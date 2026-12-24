/** Load large datasets only on screens that actually display them. */
export function screenDataNeeds(section:string,adminTab:string){
 const trackerAdmin=section==='admin'&&['bonusTracker','slotWheel'].includes(adminTab);
 return {hunts:section==='hunts'||section==='slotpicker'||trackerAdmin,
  catalogue:section==='slotpicker'||(section==='admin'&&adminTab==='slotWheel'),
  giveaways:section==='home',tournaments:section==='tournaments'||(section==='admin'&&adminTab==='tournament')};
}
