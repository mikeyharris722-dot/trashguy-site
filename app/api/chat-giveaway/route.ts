import {linkedGiveawayLuck,uniqueGiveawayLuck} from '@/lib/linked-giveaway-luck';
import {giveawayVipNames,prepareGiveawayVipList} from "@/lib/giveaway-vip-list";
import {prepareGiveawayAffiliates,giveawayAffiliateLists,giveawayAffiliateStatus} from '@/lib/giveaway-affiliate';
import {giveawayLuckSelect} from "@/lib/giveaway-luck";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/review-client";
import { retryLuckRead } from "@/lib/giveaway-luck-retry";

export const runtime = "nodejs";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.SUPABASE_SERVICE_ROLE_KEY || ""
);

type GiveawayType = "regular" | "vip";

function getGiveawayType(req: NextRequest): GiveawayType {
  return req.nextUrl.searchParams.get("type") === "vip" ? "vip" : "regular";
}

function normalize(value: unknown) {
  return String(value || "").replace("@", "").trim().toLowerCase();
}

export async function GET(req: NextRequest) {
  const giveawayType = getGiveawayType(req);

  const { data: giveaways, error: giveawayError } = await supabase
    .from("chat_giveaways")
    .select("*")
    .eq("giveaway_type", giveawayType)
    .order("created_at", { ascending: false })
    .limit(1);

  if (giveawayError) {
    return NextResponse.json(
      { ok: false, error: giveawayError.message },
      { status: 500 }
    );
  }

  const giveaway = giveaways?.[0] || null;
  let entries: any[] = [];

  if (giveaway?.id) {
    const { data: entryData, error: entryError } = await supabase
      .from("chat_giveaway_entries")
      .select("*")
      .eq("giveaway_id", giveaway.id)
      .order("created_at", { ascending: true });

    if (entryError) {
      return NextResponse.json(
        { ok: false, error: entryError.message },
        { status: 500 }
      );
    }

    let rawEntries = entryData || [];
    if(giveawayType === "vip" && giveaway.status === "live") {
      try {
        const previousVips = giveawayVipNames(giveaway.vip_eligibility);
        rawEntries = rawEntries.filter((entry:any)=>previousVips.has(normalize(entry.roulo_username)));
      } catch {
        return NextResponse.json({ok:false,error:"Could not verify previous-leaderboard VIP eligibility. Please retry."},{status:503});
      }
    }
    try { rawEntries=uniqueGiveawayLuck(await linkedGiveawayLuck(supabase,rawEntries)); } catch { return NextResponse.json({ok:false,error:"Could not verify linked giveaway luck. Please retry."},{status:503}); }
    const usernames = Array.from(
      new Set(rawEntries.map((entry: any) => entry.luck_username).filter(Boolean))
    );

    let luckRows: any[] = [];

    if (usernames.length > 0) {
      const { data, error } = await retryLuckRead(() => supabase
        .from("giveaway_luck")
        .select(giveawayLuckSelect(giveawayType))
        .in("twitch_username", usernames));

      if (error) {
        return NextResponse.json({ ok: false, error: "Could not load entrant luck. Please retry; displayed odds have not been recalculated." }, { status: 503 });
      } else {
        luckRows = data || [];
      }
    }

    const luckMap = new Map(
      luckRows.map((row: any) => [normalize(row.twitch_username), row])
    );

    const affiliateLists=giveawayType==='regular' ? await giveawayAffiliateLists().catch(()=>({currentNames:null,previousNames:null})) : null;
    entries = rawEntries.map((entry: any) => {
      const username = entry.luck_username;
      const luckRow = luckMap.get(username);
      const baseOdds = Number(entry.weight || 1);
      const luckOdds = Number(luckRow?.luck || 0);

      return {
        ...entry,
        affiliate_qualification:affiliateLists?giveawayAffiliateStatus(entry.roulo_username,affiliateLists):null,
        base_odds: baseOdds,
        luck_odds: luckOdds,
        total_odds: Number((baseOdds + luckOdds).toFixed(2)),
        loss_count: Number(luckRow?.loss_count || 0),
        win_count: Number(luckRow?.win_count || 0),
      };
    });
  }

  const { data: winnerRows, error: winnerError } = await supabase
    .from("chat_giveaways")
    .select("id, winner_username, finished_at, giveaway_type")
    .eq("giveaway_type", giveawayType)
    .not("winner_username", "is", null)
    .order("finished_at", { ascending: false })
    .limit(20);

  if (winnerError) {
    return NextResponse.json(
      { ok: false, error: winnerError.message },
      { status: 500 }
    );
  }

  const winnerCounts: Record<string, number> = {};

  (winnerRows || []).forEach((row: any) => {
    const username = normalize(row.winner_username);
    if (!username) return;
    winnerCounts[username] = (winnerCounts[username] || 0) + 1;
  });

  return NextResponse.json({
    ok: true,
    giveawayType,
    giveaway,
    entries,
    recentWinners: winnerRows || [],
    winnerCounts,
  });
}

export async function POST(req: NextRequest) {
  if(req.nextUrl.searchParams.get('type')==='vip')return NextResponse.json({ok:false,error:'VIP giveaways have been retired. Use the affiliate giveaway.'},{status:410});
  const giveawayType=getGiveawayType(req);
  try {
    await prepareGiveawayAffiliates();
    // Resolve and validate the fresh/fallback list before touching the existing giveaway.
    const eligibility=giveawayType==='vip' ? await prepareGiveawayVipList() : null;
    const {data,error}=await supabase.rpc('start_chat_giveaway',{
      p_type:giveawayType,p_vip_eligibility:eligibility,
    });
    if(error)throw Error(error.message);
    return NextResponse.json({ok:true,giveawayType,giveaway:data});
  } catch(error) {
    return NextResponse.json({ok:false,error:error instanceof Error?error.message:'Could not prepare the giveaway.'},{status:503});
  }
}
