import {NextRequest,NextResponse} from 'next/server';
import {requireViewer} from '@/lib/viewer-auth';
import {siteDb,apiError} from '@/lib/site-db';
import {beginKickOAuth} from '@/lib/kick-oauth';
export async function POST(request:NextRequest){try{
 const viewer=await requireViewer(request,'twitch'),db=siteDb();
 const {data:user,error}=await db.auth.getUser((request.headers.get('authorization')||'').replace(/^Bearer\s+/i,''));
 if(error||!user.user)throw Error('AUTH: Sign in to link Kick.');
 const identity=user.user.identities?.find(i=>i.provider==='twitch');const twitchId=String(identity?.identity_data?.provider_id||identity?.identity_data?.sub||'');
 if(!/^\d+$/.test(twitchId))throw Error('AUTH: Twitch identity could not be verified.');
 let profile=await db.from('profiles').select('id,twitch_user_id').eq('twitch_user_id',twitchId).maybeSingle();if(profile.error)throw Error('Could not verify website profile.');
 if(!profile.data){
  const legacy=await db.from('profiles').select('id,twitch_user_id').eq('username',viewer.name).maybeSingle();
  if(legacy.error)throw Error('Could not verify website profile.');
  if(legacy.data&&(legacy.data.id===viewer.id||String(legacy.data.twitch_user_id).toLowerCase()===viewer.name))profile=legacy;
 }
 const profileId=profile.data?.id||viewer.id;
 if(!profile.data){const {error}=await db.from('profiles').upsert({id:profileId,username:viewer.name,twitch_user_id:twitchId},{onConflict:'id'});if(error)throw Error('Could not prepare website profile.');}
 return beginKickOAuth({profileId,twitchUsername:viewer.name});
}catch(e){return apiError(e);}}
export async function GET(request:NextRequest){try{
 const platform=request.nextUrl.searchParams.get('platform')==='kick'?'kick':'twitch';const viewer=await requireViewer(request,platform);
 const {data,error}=await siteDb().from('roulo_links').select('twitch_username,kick_username,discord_username,roulo_username').eq(platform==='kick'?'kick_username':'twitch_username',viewer.name).maybeSingle();
 if(error)throw Error('Could not load connected accounts.');return NextResponse.json({ok:true,accounts:data||{}});
}catch(e){return apiError(e);}}
