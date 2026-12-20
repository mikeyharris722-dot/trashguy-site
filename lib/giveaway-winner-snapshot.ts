export function giveawayWinnerSnapshot(winner: Record<string, any>) {
  return { username: winner.username, platform: winner.platform,
    total_odds: Number(winner.weight), luck_odds: Number(winner.luck_odds),
    base_weight: Number(winner.base_weight),
    ...(winner.affiliate_qualification ? {affiliate_qualification:winner.affiliate_qualification} : {}) };
}
