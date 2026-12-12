import 'server-only';
import {siteDb} from './site-db';
import {unseal} from './twitch-points-security';
type ChatApp={purpose:'kick-chat-v1';clientId:string;clientSecret:string};
/** Dedicated event app; never replace the credentials used by viewer sign-in. */
export async function kickChatAppToken(){
 const {data,error}=await siteDb().from('kick_chat_config').select('credentials_ciphertext').eq('id',true).single();
 if(error)throw Error('Could not read Kick chat configuration');
 let clientId=process.env.KICK_CLIENT_ID||'',clientSecret=process.env.KICK_CLIENT_SECRET||'';
 if(data.credentials_ciphertext){
  const saved=unseal<ChatApp>(data.credentials_ciphertext);
  if(saved.purpose!=='kick-chat-v1'||!saved.clientId||!saved.clientSecret)throw Error('Kick chat app configuration is invalid');
  clientId=saved.clientId;clientSecret=saved.clientSecret;
 }
 const response=await fetch('https://id.kick.com/oauth/token',{method:'POST',body:new URLSearchParams({grant_type:'client_credentials',client_id:clientId,client_secret:clientSecret}),cache:'no-store',signal:AbortSignal.timeout(15_000)});
 const token=await response.json();
 if(!response.ok||typeof token.access_token!=='string')throw Error('Could not connect to the Kick chat app');
 return token.access_token as string;
}
