import {giveawayAffiliateLists,giveawayAffiliateStatus,prepareGiveawayAffiliates} from './giveaway-affiliate';
import {saveAffiliatePeriod} from './affiliate-period-cache';
import {serverPrizeSettings} from "./server-prize-settings";
import {providerRows} from "./leaderboard-provider";
import { createClient } from "@/lib/review-client";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.SUPABASE_SERVICE_ROLE_KEY || ""
);

function normalize(value: string) {
  return String(value || "").replace("@", "").trim().toLowerCase();
}

function getDateRange() {
  // providerRows uses an exclusive end; include all of today in lifetime totals.
  const end = new Date(Date.now() + 86400000);

  return {
    start_at: "2024-01-01",
    end_at: end.toISOString().slice(0, 10),
  };
}

function getRoleAndWeight({
  isOnCode,
  isInDiscord,
}: {
  isOnCode: boolean;
  isInDiscord: boolean;
}) {
  const weight =
    1 +
    (isInDiscord ? 1 : 0) +
    (isOnCode ? 1 : 0);

  const role = isOnCode ? "affiliate" : "viewer";

  return {
    role,
    weight: Number(weight.toFixed(2)),
  };
}

function getPlayerName(player: any) {
  return normalize(
    player?.username ||
      player?.name ||
      player?.display_name ||
      player?.user_name ||
      player?.player_name ||
      player?.affiliate_username ||
      player?.user?.username ||
      player?.user?.name ||
      ""
  );
}

function getPlayerWagered(player: any) {
  return Number(
    player?.wagered_amount ??
      player?.amount_wagered ??
      player?.wagered ??
      player?.total_wagered ??
      player?.totalWagered ??
      player?.wageredAmount ??
      player?.wager ??
      player?.amount ??
      player?.stats?.wagered ??
      player?.stats?.total_wagered ??
      0
  );
}


export async function syncRouloLinks() {
  const key = process.env.ROULO_API_KEY;

  if (!key) {
    throw new Error("Missing ROULO_API_KEY");
  }

  const { data: links, error: linksError } = await supabase
    .from("roulo_links")
    .select("*");

  if (linksError) {
    throw new Error(linksError.message);
  }

  if (!links || links.length === 0) {
    return { ok: true, updated: 0, matched: 0, totalLinks: 0 };
  }

  const { start_at, end_at } = getDateRange();

  const settings = await serverPrizeSettings();
  const currentRange = {start_at:settings.leaderboardStart,end_at:settings.leaderboardEnd};
  const [affiliates,currentAffiliates] = await Promise.all([
    providerRows(start_at,end_at,{weighted:false,fresh:true}),
    providerRows(currentRange.start_at,currentRange.end_at,{fresh:true}),
  ]);

  await prepareGiveawayAffiliates();
  const qualification=await giveawayAffiliateLists();
  await saveAffiliatePeriod(currentRange.start_at,currentRange.end_at,currentAffiliates);

  let updated = 0;
  let matched = 0;

  for (const link of links) {
    const rouloUsername = normalize(link.roulo_username || "");

    if (!rouloUsername) continue;

    const match = affiliates.find((player: any) => {
      const apiRouloName = getPlayerName(player);
      return apiRouloName === rouloUsername;
    });

    if (!match) {
      console.log("No Roulo match for:", rouloUsername);
      continue;
    }

    matched++;

const wagered = getPlayerWagered(match);

const isOnCode = !!rouloUsername && giveawayAffiliateStatus(rouloUsername,qualification)==='qualified';
const isInDiscord = !!link.is_in_discord;

const { role, weight } = getRoleAndWeight({
  isOnCode,
  isInDiscord,
});

    console.log("Roulo matched:", {
      twitch: link.twitch_username,
      rouloUsername,
      wagered,
      role,
      apiPlayer: match,
    });

    const { error: updateError } = await supabase
      .from("roulo_links")
      .update({
        wagered,
        role,
        weight,
        updated_at: new Date().toISOString(),
      })
      .eq("id", link.id);

    if (updateError) {
      console.error("Roulo link update failed:", updateError.message);
      continue;
    }

    updated++;
  }

  return {
    ok: true,
    updated,
    matched,
    totalLinks: links.length,
    affiliateCount: affiliates.length,
  };
}
