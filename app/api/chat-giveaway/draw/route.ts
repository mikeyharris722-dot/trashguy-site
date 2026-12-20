import {linkedGiveawayLuck,uniqueGiveawayLuck,giveawayLuckIdentity} from '@/lib/linked-giveaway-luck';
import {giveawayVipNames} from "@/lib/giveaway-vip-list";
import {giveawayLuckFields,giveawayLuckSelect} from "@/lib/giveaway-luck";
import { NextRequest, NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import { giveawayWinnerSnapshot } from '@/lib/giveaway-winner-snapshot';
import {giveawayAffiliateLists,giveawayAffiliateStatus} from '@/lib/giveaway-affiliate';
import { retryLuckRead } from "@/lib/giveaway-luck-retry";
import { createClient } from "@/lib/review-client";

export const runtime = "nodejs";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.SUPABASE_SERVICE_ROLE_KEY || ""
);

type GiveawayType = "regular" | "vip";

function normalizeUsername(value: unknown) {
  return String(value || "").replace("@", "").trim().toLowerCase();
}

function getGiveawayType(req: NextRequest): GiveawayType {
  return req.nextUrl.searchParams.get("type") === "vip" ? "vip" : "regular";
}

function pickWeightedWinner(entries: any[]) {
  const totalWeight = entries.reduce(
    (sum, entry) => sum + Math.max(1, Number(entry.weight || 1)),
    0
  );

  let random = (randomInt(0, 2 ** 48 - 1) / (2 ** 48 - 1)) * totalWeight;

  for (const entry of entries) {
    random -= Math.max(1, Number(entry.weight || 1));
    if (random < 0) return entry;
  }

  return entries[entries.length - 1];
}

export async function POST(req: NextRequest) {
  if(req.nextUrl.searchParams.get('type')==='vip')return NextResponse.json({ok:false,error:'VIP giveaways have been retired. Use the affiliate giveaway.'},{status:410});
  try {
    const giveawayType = getGiveawayType(req);
    const luckFields = giveawayLuckFields(giveawayType);
    const amount = Number(req.nextUrl.searchParams.get("amount") || 0);

    const { data: giveaway, error: giveawayError } = await supabase
      .from("chat_giveaways")
      .select("*, winner_snapshot")
      .eq("status", "live")
      .eq("giveaway_type", giveawayType)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (giveawayError || !giveaway) {
      return NextResponse.json({ ok: false, error: `No live ${giveawayType} giveaway` });
    }

    const { data: entries, error: entriesError } = await supabase
      .from("chat_giveaway_entries")
      .select("*")
      .eq("giveaway_id", giveaway.id);

    if (entriesError) {
      return NextResponse.json({ ok: false, error: entriesError.message });
    }

    if (!entries || entries.length === 0) {
      return NextResponse.json({ ok: false, error: "No entries" });
    }

    const { data: existingRewards, error: rewardsError } = await supabase
      .from("rewards")
      .select("twitch_username, kick_username, platform")
      .eq("giveaway_id", giveaway.id);

    if (rewardsError) {
      return NextResponse.json({ ok: false, error: rewardsError.message });
    }

    const rewardEntrants=(existingRewards||[]).map((reward: any)=>({platform:reward.platform==='kick'?'kick':'twitch',username:reward.platform==='kick'?reward.kick_username:reward.twitch_username}));
    const resolved=await linkedGiveawayLuck(supabase,[...entries,...rewardEntrants]).catch(()=>null);
    if(!resolved)return NextResponse.json({ok:false,error:'Could not verify linked giveaway luck. No winner was drawn; no balances were changed.'},{status:503});
    const previousWinners=new Set(resolved.slice(entries.length).map(giveawayLuckIdentity));
    const previousVips = giveawayType === "vip" ? giveawayVipNames(giveaway.vip_eligibility) : null;
    const eligibleEntries=uniqueGiveawayLuck(resolved.slice(0,entries.length).filter((entry: any)=>normalizeUsername(entry.username)&&!previousWinners.has(giveawayLuckIdentity(entry))&&(!previousVips||previousVips.has(normalizeUsername(entry.roulo_username)))));

    if (eligibleEntries.length === 0) {
      return NextResponse.json({
        ok: false,
        error: giveawayType === "vip" ? "No eligible VIP entries remain. Entrants must qualify from the previous leaderboard and not have already won." : "All entries have already won. Start a new giveaway for more winners.",
      });
    }

    // Read every eligible entrant's luck before choosing or settling a draw.
    // A missing row is a new entrant; a failed query is not zero luck.
    const usernames = [...new Set(eligibleEntries.map((entry: any) => entry.luck_username))];
    // Insert only missing accounts; a simultaneous draw in the other mode
    // cannot overwrite an existing balance or create a duplicate account.
    const {error:ensureError}=await supabase.from('giveaway_luck').upsert(usernames.map(username=>({
      twitch_username:username,
      platform:eligibleEntries.find((entry:any)=>entry.luck_username===username)?.luck_platform==='kick'?'kick':'twitch',
      luck:0,loss_count:0,win_count:0,vip_luck:0,vip_loss_count:0,vip_win_count:0,luck_modes_split:true,
    })),{onConflict:'twitch_username',ignoreDuplicates:true});
    if(ensureError)return NextResponse.json({ok:false,error:'Could not prepare entrant luck. No winner was drawn.'},{status:503});
    const { data: luckRows, error: luckError } = await retryLuckRead(() => supabase
      .from("giveaway_luck")
      .select(giveawayLuckSelect(giveawayType))
      .in("twitch_username", usernames));
    if (luckError || !Array.isArray(luckRows)) {
      return NextResponse.json({ ok: false, error: "Could not verify entrant luck after three attempts. No winner was drawn. Please try again." }, { status: 503 });
    }
    const luckByUsername = new Map<string, number>();
    for (const row of luckRows) {
      const username = normalizeUsername(row.twitch_username);
      const luck = Number(row.luck);
      if (row.luck == null || !Number.isFinite(luck) || luck < 0 || luckByUsername.has(username)) {
        return NextResponse.json({ ok: false, error: "An entrant has invalid or duplicate luck records. No winner was drawn. Check the luck records before retrying." }, { status: 503 });
      }
      luckByUsername.set(username, luck);
    }
    const entriesWithLuck = eligibleEntries.map((entry: any) => {
      const baseWeight = Math.max(1, Number(entry.weight || 1));
      const luckOdds = luckByUsername.get(entry.luck_username) ?? 0;
      const totalWeight = Number((baseWeight + luckOdds).toFixed(2));
      if (!Number.isFinite(totalWeight)) throw new Error("Invalid entrant weight. No winner was drawn.");
      return { ...entry, base_weight: baseWeight, luck_odds: luckOdds, weight: totalWeight, total_weight: totalWeight };
    });

    const winner = pickWeightedWinner(entriesWithLuck);
    winner.affiliate_qualification = await giveawayAffiliateLists()
      .then(lists=>giveawayAffiliateStatus(winner.roulo_username,lists)).catch(()=>'unavailable');
    const winnerUsername = normalizeUsername(winner.username);
    const winnerLuckUsername=winner.luck_username;
    const winnerPlatform = winner.platform === "kick" ? "kick" : "twitch";
    const winnerDisplayName = winner.display_name || winnerUsername;

    const { data: existingWinner, error: winnerLookupError } = await supabase
      .from("giveaway_luck")
      .select("*")
      .eq("twitch_username", winnerLuckUsername)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (winnerLookupError) {
      return NextResponse.json(
        { ok: false, error: winnerLookupError.message },
        { status: 500 }
      );
    }

    if (existingWinner) {
      const { error } = await supabase
        .from("giveaway_luck")
        .update({
          luck_modes_split:true,
          platform: winner.luck_platform,
          [luckFields.luck]: 0,
          [luckFields.wins]: Number(existingWinner[luckFields.wins] || 0) + 1,
          updated_at: new Date().toISOString(),
        })
        .eq("twitch_username", winnerLuckUsername);

      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      }
    } else {
      const { error } = await supabase.from("giveaway_luck").insert({
        twitch_username: winnerLuckUsername,
        luck_modes_split:true,
        platform: winner.luck_platform,
        [luckFields.luck]: 0,
        [luckFields.losses]: 0,
        [luckFields.wins]: 1,
        updated_at: new Date().toISOString(),
      });

      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      }
    }

    const uniqueLosers = Array.from(
      new Map(
        eligibleEntries
          .filter((entry: any) => entry.luck_username !== winnerLuckUsername)
          .map((entry: any) => [entry.luck_username, entry])
      ).values()
    ) as any[];

    for (const loser of uniqueLosers) {
      const username = loser.luck_username;
      const platform = loser.luck_platform;

      const { data: existingLoser, error: lookupError } = await supabase
        .from("giveaway_luck")
        .select("*")
        .eq("twitch_username", username)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (lookupError) {
        return NextResponse.json({ ok: false, error: lookupError.message }, { status: 500 });
      }

      if (existingLoser) {
        const nextLuck = Number((Number(existingLoser[luckFields.luck] || 0) + 1).toFixed(2));
        const { error } = await supabase
          .from("giveaway_luck")
          .update({
            luck_modes_split:true,
            platform,
            [luckFields.luck]: nextLuck,
            [luckFields.losses]: Number(existingLoser[luckFields.losses] || 0) + 1,
            updated_at: new Date().toISOString(),
          })
          .eq("twitch_username", username);

        if (error) {
          return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
        }
      } else {
        const { error } = await supabase.from("giveaway_luck").insert({
          twitch_username: username,
          luck_modes_split:true,
          platform,
          [luckFields.luck]: 1,
          [luckFields.losses]: 1,
          [luckFields.wins]: 0,
          updated_at: new Date().toISOString(),
        });

        if (error) {
          return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
        }
      }
    }

    const totalWeight = entriesWithLuck.reduce(
      (sum, entry) => sum + Math.max(1, Number(entry.weight || 1)),
      0
    );

    const { error: giveawayUpdateError } = await supabase
      .from("chat_giveaways")
      .update({
        winner_username: winnerUsername,
        winner_snapshot: giveawayWinnerSnapshot(winner),
        finished_at: new Date().toISOString(),
      })
      .eq("id", giveaway.id);

    if (giveawayUpdateError) {
      return NextResponse.json(
        { ok: false, error: giveawayUpdateError.message },
        { status: 500 }
      );
    }

    const { data: reward, error: rewardError } = await supabase
      .from("rewards")
      .insert({
        twitch_username: winnerPlatform === "twitch" ? winnerUsername : null,
        kick_username: winnerPlatform === "kick" ? winnerUsername : null,
        twitch_id: winner.twitch_id || null,
        display_name: winnerDisplayName,
        platform: winnerPlatform,
        amount: amount > 0 ? amount : 0,
        title: giveawayType === "vip" ? "VIP Chat Giveaway" : "Chat Giveaway",
        status: "unclaimed",
        claimed: false,
        paid: false,
        giveaway_id: giveaway.id,
      })
      .select("*")
      .single();

    if (rewardError) {
      return NextResponse.json(
        { ok: false, error: rewardError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      giveawayType,
      winner,
      reward,
      amount,
      total_entries: entries.length,
      eligible_entries: entriesWithLuck.length,
      total_weight: totalWeight,
      winner_weight: Number(winner.weight || 1),
      winner_base_weight: Number(winner.base_weight || winner.weight || 1),
      winner_luck_odds: Number(winner.luck_odds || 0),
      winner_role: winner.role || "viewer",
      winner_roulo_username: winner.roulo_username || null,
    });
  } catch (error: any) {
    return NextResponse.json(
      { ok: false, error: error?.message || "Failed to draw winner" },
      { status: 500 }
    );
  }
}
