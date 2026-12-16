export function giveawayAffiliateStatus(username:unknown,lists:{currentNames:Set<string>|null;previousNames:Set<string>|null}):'qualified'|'below'|'unavailable'|'unlinked' {
 const name=String(username||'').replace(/^@/,'').trim().toLowerCase();
 if(!name)return 'unlinked';
 if(lists.currentNames?.has(name)||lists.previousNames?.has(name))return 'qualified';
 return lists.currentNames&&lists.previousNames?'below':'unavailable';
}
