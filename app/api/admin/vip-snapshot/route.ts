import {requireTrackerAdmin,apiError} from '@/lib/site-db';
/** Old admin clients cannot recreate VIP roles after the affiliate-only change. */
export async function POST(request:Request){
 try{await requireTrackerAdmin(request);return Response.json({ok:false,error:'VIP has been retired. Affiliate qualification uses the current or previous weekly leaderboard.'},{status:410});}
 catch(error){return apiError(error);}
}
