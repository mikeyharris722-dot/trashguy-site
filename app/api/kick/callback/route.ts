import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/review-client";
import { createKickSessionToken, KICK_SESSION_COOKIE, KICK_LINK_COOKIE, verifyKickLinkIntent } from "@/lib/kick-session";

export const runtime = "nodejs";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  { auth: { persistSession: false, autoRefreshToken: false } }
);

function normalizeUsername(value: unknown) {
  return String(value || "").replace(/^@/, "").trim().toLowerCase();
}

async function findOrCreateKickProfile(kickId: string, username: string) {
  const syntheticEmail = `kick_${kickId}@kick.trashguy.local`;

  const { data: users, error: listError } = await supabaseAdmin.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (listError) throw listError;

  let authUserId = users.users.find((user) => user.email === syntheticEmail)?.id || "";

  if (!authUserId) {
    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email: syntheticEmail,
      email_confirm: true,
      user_metadata: {
        provider: "kick",
        kick_user_id: kickId,
        preferred_username: username,
        user_name: username,
        name: username,
      },
    });

    if (createError || !created.user?.id) {
      throw createError || new Error("Unable to create the Kick site account.");
    }
    authUserId = created.user.id;
  }

  const { data: existingProfile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("id", authUserId)
    .maybeSingle();
  if (profileError) throw profileError;

  if (!existingProfile?.id) {
    const { error: insertError } = await supabaseAdmin
      .from("profiles")
      .insert({ id: authUserId, username });
    if (insertError) throw insertError;
  } else {
    const { error: updateError } = await supabaseAdmin
      .from("profiles")
      .update({ username })
      .eq("id", authUserId);
    if (updateError) throw updateError;
  }

  return authUserId;
}

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const returnedState = req.nextUrl.searchParams.get("state");
  const expectedState = req.cookies.get("kick_state")?.value;
  const codeVerifier = req.cookies.get("kick_code_verifier")?.value;

  if (!code || !returnedState || !expectedState || returnedState !== expectedState || !codeVerifier) {
    return NextResponse.redirect(new URL("/?kick_error=invalid_oauth_state", req.url));
  }

  try {
    const tokenRes = await fetch("https://id.kick.com/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: process.env.KICK_CLIENT_ID || "",
        client_secret: process.env.KICK_CLIENT_SECRET || "",
        redirect_uri: process.env.KICK_REDIRECT_URI || "",
        code,
        code_verifier: codeVerifier,
      }),
      cache: "no-store",
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData?.access_token) {
      console.error("Kick token exchange failed", tokenRes.status);
      return NextResponse.redirect(new URL("/?kick_error=token_failed", req.url));
    }

    const userRes = await fetch("https://api.kick.com/public/v1/users", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
      cache: "no-store",
    });
    const userData = await userRes.json();
    if (!userRes.ok) {
      console.error("Kick user lookup failed", userRes.status);
      return NextResponse.redirect(new URL("/?kick_error=user_failed", req.url));
    }

    const user = Array.isArray(userData?.data) ? userData.data[0] : userData?.data;
    const username = normalizeUsername(user?.name || user?.username);
    const kickId = String(user?.user_id || user?.id || "").trim();
    const displayName = String(user?.name || user?.username || username).trim();
    const avatarUrl = String(user?.profile_picture || user?.profile_pic || user?.avatar || "").trim();

    if (!username || !/^\d+$/.test(kickId)) {
      return NextResponse.redirect(new URL("/?kick_error=missing_user", req.url));
    }

    const intentCookie=req.cookies.get(KICK_LINK_COOKIE)?.value;
    let profileId:string;
    if(intentCookie){
      const intent=verifyKickLinkIntent(intentCookie,returnedState);
      if(!intent)throw Error('The account connection expired. Please start linking Kick again.');
      const {error}=await supabaseAdmin.rpc('link_verified_kick',{p_twitch:intent.twitchUsername,p_profile:intent.profileId,p_kick_id:kickId,p_kick_username:username,p_display:displayName});
      if(error)return NextResponse.redirect(new URL('/?kick_error=account_already_linked#profile',req.url));
      profileId=intent.profileId;
    }else{
      const linked=await supabaseAdmin.from('roulo_links').select('id,primary_profile_id').eq('kick_user_id',kickId).maybeSingle();
      if(linked.error)throw Error('Could not verify linked Kick account.');
      profileId=linked.data?.primary_profile_id||await findOrCreateKickProfile(kickId,username);
      if(linked.data){const update=await supabaseAdmin.from('roulo_links').update({kick_username:username,kick_display_name:displayName}).eq('id',linked.data.id);if(update.error)throw Error('Could not refresh connected Kick identity.');}
    }
    const sessionToken = createKickSessionToken({ profileId, kickId, username, displayName, avatarUrl });

    const response = NextResponse.redirect(new URL(intentCookie?"/?kick_linked=1#profile":"/?platform=kick", req.url));
    response.cookies.set(KICK_SESSION_COOKIE, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    response.cookies.set("kick_code_verifier", "", { path: "/", maxAge: 0 });
    response.cookies.set("kick_state", "", { path: "/", maxAge: 0 });
    response.cookies.set(KICK_LINK_COOKIE,"",{path:"/",maxAge:0});
    return response;
  } catch (error) {
    console.error("Kick callback failed:", error);
    return NextResponse.redirect(new URL("/?kick_error=callback_failed", req.url));
  }
}
