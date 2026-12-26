import 'server-only';
/** Use the same entry endpoint as the existing Twitch bot, including all queue rules. */
export async function submitKickSlotCall(username:string,slotName:string){
 const response=await fetch('https://trashguy.me/api/slot-calls',{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({username,slotName,platform:'kick'}),
  cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000),
 });
 // Invalid/duplicate requests are final decisions; outages must be retried by Kick.
 if(response.status===400||response.status===409)return;
 if(!response.ok)throw Error('Slot call temporarily unavailable');
 const result=await response.json();
 if(result.ok!==true)throw Error('Slot call was not confirmed');
}
