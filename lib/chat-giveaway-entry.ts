import {giveawayVipNames} from "@/lib/giveaway-vip-list";
import { VIP_WAGER_REQUIREMENT } from "@/lib/vip";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/review-client";



const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.SUPABASE_SERVICE_ROLE_KEY || ""
);




function normalize(value: unknown) {
  return String(value || "")
    .replace("@", "")
    .trim()
    .toLowerCase();
}

function withoutTrailingUnderscores(value: unknown) {
  return normalize(value).replace(/_+$/g, "");
}

function usernameOptions(value: unknown) {
  return Array.from(
    new Set([
      normalize(value),
      withoutTrailingUnderscores(value),
    ])
  ).filter(Boolean);
}

/* Saved VIP eligibility and existing account bonuses; no provider reads on chat entry. */

async function getSavedRouloBoost(
  username: string,
  platform: string,
  previousVips: Set<string>
) {
  const cleanUsername =
    normalize(username);

  const usernameColumn =
    platform === "kick"
      ? "kick_username"
      : "twitch_username";

  const viewerOptions =
    usernameOptions(cleanUsername);

  const {
    data: link,
    error: linkError,
  } = await supabase
    .from("roulo_links")
    .select(
      `
        id,
        twitch_username,
        kick_username,
        roulo_username,
        wagered,
        role,
        weight,
        is_in_discord,
        discord_id,
        discord_username
      `
    )
    .in(
      usernameColumn,
      viewerOptions
    )
    .limit(1)
    .maybeSingle();

  if (linkError) {
    console.error(
      "Roulo link lookup failed:",
      linkError
    );
  }

  if (!link) {
    return {
      weight: 1,
      role: "viewer",

      isRouloAffiliate: false,

      rouloWagered: 0,

      currentWeightedWagered: 0,

      rouloUsername: null,

      isInDiscord: false,

      discordUsername: null,

      previousLeaderboardVip: false,

      currentLeaderboardVip: false,

      isVip: false,
    };
  }

  const rouloUsername =
    normalize(
      link.roulo_username
    );

  const hasRoulo =
    Boolean(rouloUsername);

  const hasDiscord =
    Boolean(
      link.is_in_discord ||
        link.discord_id ||
        link.discord_username
    );

  const previousLeaderboardVip=previousVips.has(rouloUsername);
  // Preserve the saved site VIP status bonus for ALL without querying Roulo during chat bursts.
  const currentWeightedWagered=null;
  const currentLeaderboardVip=false;
  const isVip=previousLeaderboardVip || normalize(link.role)==='vip';

  const role = isVip
    ? "vip"
    : hasRoulo
    ? "affiliate"
    : "viewer";

  const weight = Number(
    (
      1 +
      (hasRoulo ? 1 : 0) +
      (hasDiscord ? 1 : 0) +
      (isVip ? 1 : 0)
    ).toFixed(2)
  );

  /*
   * Keep roulo_links role + weight fresh.
   *
   * This means someone can become VIP simply
   * from the saved previous-month VIP list.
   */
  if (link.id) {
    const {
      error: updateError,
    } = await supabase
      .from("roulo_links")
      .update({
        role,
        weight,

        updated_at:
          new Date().toISOString(),
      })
      .eq("id", link.id);

    if (updateError) {
      console.error(
        "Giveaway entry role refresh failed:",
        updateError
      );
    }
  }

  return {
    weight,
    role,

    isRouloAffiliate:
      hasRoulo,

    rouloWagered:
      Number(link.wagered || 0),

    currentWeightedWagered,

    rouloUsername:
      link.roulo_username ||
      null,

    isInDiscord:
      hasDiscord,

    discordUsername:
      link.discord_username ||
      null,

    previousLeaderboardVip,

    currentLeaderboardVip,

    isVip,
  };
}

/* =========================================================
   ENTER GIVEAWAY
========================================================= */

export async function enterChatGiveaway(body: {username?: unknown; platform?: unknown; display_name?: string; twitch_id?: string; avatar_url?: string}) {
  try {

    const username =
      normalize(
        body.username
      );

    const platform =
      normalize(
        body.platform
      ) === "kick"
        ? "kick"
        : "twitch";

    if (!username) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Missing username",
        },
        {
          status: 400,
        }
      );
    }

    const {
      data: liveGiveaways,
      error: giveawayError,
    } = await supabase
      .from("chat_giveaways")
      .select(
        "id, giveaway_type, vip_eligibility"
      )
      .eq(
        "status",
        "live"
      )
      .in(
        "giveaway_type",
        [
          "regular",
          "vip",
        ]
      )
      .order(
        "created_at",
        {
          ascending: false,
        }
      );

    if (giveawayError) {
      return NextResponse.json(
        {
          ok: false,
          error:
            giveawayError.message,
        },
        {
          status: 500,
        }
      );
    }

    if (!liveGiveaways?.length) {
      return NextResponse.json({ ok: false, error: "No live giveaway" }, { status: 400 });
    }

    const vipLists=new Map<string,Set<string>>((liveGiveaways||[])
      .filter(g=>g.giveaway_type==='vip').map(g=>[g.id,giveawayVipNames(g.vip_eligibility)]));
    const previousVips=new Set([...vipLists.values()].flatMap(names=>[...names]));
    const boost=await getSavedRouloBoost(username,platform,previousVips);

    /*
     * Everyone may enter regular.
     *
     * VIP giveaway eligibility now uses:
     *
     * At least $10K weighted wager in the previous completed leaderboard.
     * Current-month qualification does not admit someone to this VIP draw.
     */
    const eligibleGiveaways =
      (
        liveGiveaways || []
      ).filter(
        (giveaway: any) => {
          if (
            giveaway.giveaway_type ===
            "regular"
          ) {
            return true;
          }

          return (
            giveaway.giveaway_type ===
              "vip" &&
            vipLists.get(giveaway.id)?.has(normalize(boost.rouloUsername))
          );
        }
      );

    if (
      eligibleGiveaways.length === 0
    ) {
      return NextResponse.json(
        {
          ok: false,

          error:
            boost.isVip
              ? "No live giveaway"
              : "No live regular giveaway",
        },
        {
          status: 400,
        }
      );
    }

    const savedEntries: any[] =
      [];

    for (
      const giveaway of
      eligibleGiveaways
    ) {
      const {
        data,
        error: entryError,
      } = await supabase
        .from(
          "chat_giveaway_entries"
        )
        .upsert(
          {
            giveaway_id:
              giveaway.id,

            username,

            display_name:
              body.display_name ||
              username,

            twitch_id:
              body.twitch_id ||
              null,

            avatar_url:
              body.avatar_url ||
              null,

            platform,

            /*
             * BASE WEIGHT AT ENTRY TIME
             */
            weight:
              boost.weight,

            role:
              boost.role,

            is_roulo_affiliate:
              boost.isRouloAffiliate,

            /*
             * Existing lifetime value.
             */
            roulo_wagered:
              boost.rouloWagered,

            roulo_username:
              boost.rouloUsername,

            is_in_discord:
              boost.isInDiscord,

            discord_username:
              boost.discordUsername,
          },
          {
            onConflict:
              "giveaway_id,username",
          }
        )
        .select("*")
        .single();

      if (entryError) {
        return NextResponse.json(
          {
            ok: false,
            error:
              entryError.message,
          },
          {
            status: 500,
          }
        );
      }

      savedEntries.push({
        ...data,

        giveaway_type:
          giveaway.giveaway_type,
      });
    }

    return NextResponse.json({
      ok: true,

      entry:
        savedEntries[0],

      entries:
        savedEntries,

      enteredRegular:
        savedEntries.some(
          (entry) =>
            entry.giveaway_type ===
            "regular"
        ),

      enteredVip:
        savedEntries.some(
          (entry) =>
            entry.giveaway_type ===
            "vip"
        ),

      /*
       * Useful debugging/profile info.
       */
      role:
        boost.role,

      weight:
        boost.weight,

      isVip:
        boost.isVip,

      previousLeaderboardVip:
        boost.previousLeaderboardVip,

      currentLeaderboardVip:
        boost.currentLeaderboardVip,

      currentWeightedWagered:
        boost.currentWeightedWagered,

      vipRequirement:
        VIP_WAGER_REQUIREMENT,
    });
  } catch (error: any) {
    return NextResponse.json(
      {
        ok: false,

        error:
          error?.message ||
          "Failed to enter giveaway",
      },
      {
        status: 500,
      }
    );
  }
}
