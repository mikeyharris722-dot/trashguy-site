export const AFFILIATE_WEIGHTED_REQUIREMENT=50;
export function isAffiliateWeighted(value:unknown):boolean {
  return value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value))&&Number(value)>=AFFILIATE_WEIGHTED_REQUIREMENT;
}
