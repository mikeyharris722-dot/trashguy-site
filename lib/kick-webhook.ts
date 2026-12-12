import {verify} from 'node:crypto';

export function validKickSignature(headers:Headers,raw:string,key:string,now=Date.now()) {
  const id=headers.get('kick-event-message-id')||'';
  const timestamp=headers.get('kick-event-message-timestamp')||'';
  const signature=headers.get('kick-event-signature')||'';
  const time=Date.parse(timestamp);
  if(!id||id.length>200||!Number.isFinite(time)||now-time>600_000||time-now>60_000||!signature)return false;
  try{return verify('RSA-SHA256',Buffer.from(`${id}.${timestamp}.${raw}`),key,Buffer.from(signature,'base64'));}catch{return false;}
}

let cachedKey:{value:string;until:number}|undefined;
export async function kickPublicKey(){
  if(cachedKey&&cachedKey.until>Date.now())return cachedKey.value;
  const response=await fetch('https://api.kick.com/public/v1/public-key',{cache:'no-store',signal:AbortSignal.timeout(10_000)});
  const body=await response.json();
  if(!response.ok||typeof body.data?.public_key!=='string')throw Error('Kick signing key unavailable');
  cachedKey={value:body.data.public_key,until:Date.now()+300_000};return cachedKey.value;
}
