/** Kept for older clients; VIP is retired and no account data is queried. */
export async function GET(){return Response.json({users:[]},{headers:{'Cache-Control':'no-store'}});}
