/** Retry only a failed public read, never a giveaway draw or reward write. */
export async function fetchLeaderboard(url:string,signal:AbortSignal,fetcher:typeof fetch=fetch){
 for(let attempt=0;attempt<2;attempt++){
  try{
   const response=await fetcher(url,{cache:'no-store',signal:AbortSignal.any([signal,AbortSignal.timeout(12000)])});
   if(response.status===429)throw Error('Roulo is limiting requests. The leaderboard will retry automatically shortly.');
   if(!response.ok){
    if(attempt===0&&[502,503,504].includes(response.status))continue;
    throw Error('The leaderboard is temporarily unavailable. Please retry.');
   }
   const body=await response.json();
   if(body.success!==true||!Array.isArray(body.players)||!body.period?.start||!body.period?.end)throw Error('The leaderboard returned incomplete data. Please retry.');
   return body;
  }catch(error){
   if(signal.aborted)throw error;
   const timedOut=error instanceof DOMException&&['TimeoutError','AbortError'].includes(error.name);
   const network=error instanceof TypeError;
   if(attempt===0&&(timedOut||network))continue;
   if(timedOut||network)throw Error('The leaderboard connection timed out. Please retry.');
   throw error;
  }
 }
 throw Error('The leaderboard is temporarily unavailable. Please retry.');
}
