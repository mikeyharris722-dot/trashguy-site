import {randomBytes,createHash} from 'node:crypto';
import {NextResponse} from 'next/server';
import {createKickLinkIntent,KICK_LINK_COOKIE} from './kick-session';
export function beginKickOAuth(link?:{profileId:string;twitchUsername:string}) {
 if(!process.env.KICK_CLIENT_ID||!process.env.KICK_REDIRECT_URI)throw Error('Kick OAuth is not configured.');
 const verifier=randomBytes(32).toString('base64url'),state=randomBytes(24).toString('base64url');
 const url=new URL('https://id.kick.com/oauth/authorize');url.search=new URLSearchParams({response_type:'code',client_id:process.env.KICK_CLIENT_ID,redirect_uri:process.env.KICK_REDIRECT_URI,scope:'user:read',code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',state}).toString();
 const response=link?NextResponse.json({ok:true,url:url.href}):NextResponse.redirect(url);
 const cookie={httpOnly:true,sameSite:'lax' as const,secure:process.env.NODE_ENV==='production',path:'/',maxAge:600};
 response.cookies.set('kick_code_verifier',verifier,cookie);response.cookies.set('kick_state',state,cookie);
 response.cookies.set(KICK_LINK_COOKIE,link?createKickLinkIntent({...link,state}):'',{...cookie,maxAge:link?600:0});return response;
}
