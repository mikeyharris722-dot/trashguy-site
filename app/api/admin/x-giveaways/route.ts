import { requireTrackerAdmin, apiError } from '@/lib/site-db';
import { readX,saveX,localX } from '@/lib/x-giveaway-store';
import {startCollection,pollCollection} from '@/lib/x-collection';
import { xCommand } from '@/lib/x-giveaway-server';
export const runtime = 'nodejs';
export const maxDuration = 60;
export async function GET(request: Request) { try {
    await requireTrackerAdmin(request);
    const {reviewTestEntries,...state}=(await readX()).state;
    return Response.json({...state,...(localX()&&process.env.NEXT_PUBLIC_LOCAL_REVIEW==='1'&&reviewTestEntries?{localTestEntries:reviewTestEntries}:{})}, { headers: { 'Cache-Control': 'private, no-store' } });
}
catch (e) {
    return apiError(e);
} }
export async function POST(request: Request) { try {
    const actor = await requireTrackerAdmin(request);
    const text = await request.text();
    if (text.length > 2000000)
        throw Error('Request too large.');
    const body=JSON.parse(text);
    if(body.action==='clearLocalTestEntries'){
        if(!localX()||process.env.NEXT_PUBLIC_LOCAL_REVIEW!=='1')throw Error('Local test data is unavailable.');
        for(let attempt=0;attempt<8;attempt++){
            const {state,version}=await readX();delete state.reviewTestEntries;
            if(await saveX(state,version))return Response.json({ok:true},{headers:{'Cache-Control':'private, no-store'}});
        }
        throw Error('Could not clear local test entries. Please retry.');
    }
    const result=body.action==='fetch' ? await startCollection(String(body.postUrl||'')) : body.action==='fetchStatus' ? await pollCollection(String(body.id||'')) : await xCommand(actor,body);
    return Response.json(result, { headers: { 'Cache-Control': 'private, no-store' } });
}
catch (e) {
    return apiError(e);
} }
