/** A scoped refresh must replace only its own hunt, retaining the full selector/history. */
export function mergeHuntRefresh<T extends {id:string}>(current:T[],incoming:T[],huntId?:string):T[]{
 if(!huntId)return incoming;
 if(incoming.length!==1||incoming[0].id!==huntId)throw Error('The updated hunt could not be refreshed. Please reload before continuing.');
 return current.some(h=>h.id===huntId)?current.map(h=>h.id===huntId?incoming[0]:h):[incoming[0],...current];
}

/** Only artwork hosted by this site goes through the thumbnail optimizer. */
export function optimizeTrackerArtwork(src:string){
 if(src.startsWith('/slot-artwork/'))return true;
 try{const u=new URL(src);return u.protocol==='https:'&&u.hostname==='trashguy.me'&&u.pathname.startsWith('/slot-artwork/');}catch{return false;}
}
