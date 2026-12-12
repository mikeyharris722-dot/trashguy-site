import {NextResponse} from 'next/server';
import {beginKickOAuth} from '@/lib/kick-oauth';
export async function GET(){try{return beginKickOAuth();}catch{return NextResponse.json({error:'Kick OAuth is not configured.'},{status:503});}}
