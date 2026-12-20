"use client";
import { startPolling } from "@/lib/polling";


import { siteFetch } from "@/lib/site-fetch";
import { giveawayWinnerSnapshot } from "@/lib/giveaway-winner-snapshot";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

type GiveawayType = "regular" | "vip";

type GiveawayViewState = {
  giveaway: any | null;

  entries: any[];

  recentWinners: any[];

  winnerCounts: Record<string, number>;

  message: string;

  winnerUsername: string;

  winnerMessages: string[];

  prizeAmount: string;

  drawTime: number | null;

  respondedTime: number | null;

  followAge: string;

  loading: boolean;
};

const emptyState = (): GiveawayViewState => ({
  giveaway: null,

  entries: [],

  recentWinners: [],

  winnerCounts: {},

  message: "",

  winnerUsername: "",

  winnerMessages: [],

  prizeAmount: "",

  drawTime: null,

  respondedTime: null,

  followAge: "",

  loading: false,
});

function normalize(value: unknown) {
  return String(value || "")
    .replace("@", "")

    .trim()

    .toLowerCase();
}

function AffiliateMarker({entry}:{entry:any}) {
  const status=entry?.affiliate_qualification;
  if(!status||status==='qualified')return null;
  return <span className="rounded-md border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold leading-snug text-amber-100 sm:text-xs" title="$50+ weighted wager on either the previous or current weekly leaderboard">
    {status==='below'?'⚠ Under $50 in both weekly leaderboards':status==='unlinked'?'⚠ Roulo account not linked':'⚠ Wager check unavailable'}
  </span>;
}

function SmallButton({
  children,

  onClick,

  disabled = false,

  variant = "purple",

  className = "",
}: {
  children: React.ReactNode;

  onClick: () => void;

  disabled?: boolean;

  variant?: "purple" | "brightPurple" | "dark";

  className?: string;
}) {
  const variants = {
    purple:
      "border-purple-300/35 bg-purple-500/15 text-purple-100 shadow-[0_0_14px_rgba(168,85,247,0.08)] hover:border-purple-200/60 hover:bg-purple-500/20 hover:shadow-[0_0_18px_rgba(168,85,247,0.16)]",

    brightPurple:
      "border-fuchsia-300/35 bg-fuchsia-500/15 text-fuchsia-100 shadow-[0_0_14px_rgba(217,70,239,0.08)] hover:border-fuchsia-200/60 hover:bg-fuchsia-500/20 hover:shadow-[0_0_18px_rgba(217,70,239,0.16)]",

    dark: "border-purple-300/10 bg-white/[0.04] text-white/70 hover:border-purple-300/25 hover:bg-purple-500/[0.06] hover:text-white",
  };

  return (
    <button
      type="button"

      onClick={onClick}

      disabled={disabled}

      className={`min-h-[42px] min-w-0 max-w-full rounded-xl border px-2 py-2 text-[10px] font-black uppercase tracking-[0.08em] transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 sm:px-3 sm:text-[11px] ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export default function GiveawayAdmin({ isAdmin }: { isAdmin: boolean }) {
  const [activeType, setActiveType] = useState<GiveawayType>("regular");

  const [tick, setTick] = useState(Date.now());

  const [states, setStates] = useState<Record<GiveawayType, GiveawayViewState>>(
    {
      regular: emptyState(),

      vip: emptyState(),
    },
  );

  const statesRef = useRef(states);

  statesRef.current = states;

  const updateState = useCallback(
    (
      type: GiveawayType,

      patch:
        | Partial<GiveawayViewState>
        | ((current: GiveawayViewState) => Partial<GiveawayViewState>),
    ) => {
      setStates((current) => {
        const currentType = current[type];

        const nextPatch =
          typeof patch === "function" ? patch(currentType) : patch;

        return {
          ...current,

          [type]: {
            ...currentType,

            ...nextPatch,
          },
        };
      });
    },

    [],
  );

  const loadGiveaway = useCallback(
    async (type: GiveawayType) => {
      try {
        const res = await siteFetch(
          `/api/chat-giveaway?type=${type}`,

          {
            cache: "no-store",
          },
        );

        const data = await res.json();

        if (!res.ok || !data?.ok) {
          updateState(type, {
            message: data?.error || `Could not load ${type} giveaway.`,
          });

          return false;
        }

        const winnerUsername = normalize(data?.giveaway?.winner_username);

        updateState(type, (current) => ({
          giveaway: data.giveaway || null,

          entries: Array.isArray(data.entries) ? data.entries : [],

          recentWinners: Array.isArray(data.recentWinners)
            ? data.recentWinners
            : [],

          winnerCounts: data.winnerCounts || {},

          winnerUsername,

          drawTime:
            winnerUsername && data.giveaway?.finished_at
              ? new Date(data.giveaway.finished_at).getTime()
              : null,

          ...(current.giveaway?.id !== data.giveaway?.id ||
          current.winnerUsername !== winnerUsername ||
          current.giveaway?.finished_at !== data.giveaway?.finished_at
            ? {
                winnerMessages: [],
                respondedTime: null,
                followAge: "",
                prizeAmount: "",
              }
            : {}),
        }));
      } catch (error) {
        console.error(
          `${type} giveaway failed to load`,

          error,
        );
        return false;
      }
    },

    [updateState],
  );

  const loadWinnerMessages = useCallback(
    async (type: GiveawayType) => {
      const current = statesRef.current[type];

      if (!current.winnerUsername) return;

      try {
        const res = await siteFetch(
          `/api/chat-giveaway/winner-message?type=${type}&giveawayId=${encodeURIComponent(current.giveaway.id)}`,

          {
            cache: "no-store",
          },
        );

        const data = await res.json();

        if (
          !res.ok ||
          !data?.ok ||
          data.giveawayId !== current.giveaway?.id ||
          normalize(data.winnerUsername) !== current.winnerUsername
        ) {
          return;
        }

        const messages = (
          Array.isArray(data.messages) ? data.messages : []
        ).filter(
          (item: any) =>
            normalize(item.username) === current.winnerUsername &&
            new Date(item.created_at).getTime() >=
              (current.drawTime || Infinity),
        );

        if (
          statesRef.current[type].giveaway?.id !== current.giveaway?.id ||
          statesRef.current[type].drawTime !== current.drawTime
        )
          return;

        updateState(type, (old) => ({
          winnerMessages: messages.map(
            (item: any) =>
              `${item.display_name || item.username}: ${item.message}`,
          ),

          respondedTime:
            old.respondedTime ||
            (messages.length
              ? new Date(messages[messages.length - 1].created_at).getTime()
              : null),
        }));
      } catch (error) {
        console.error(
          `${type} winner messages failed to load`,

          error,
        );
      }
    },

    [updateState],
  );

  useEffect(() => {
    const giveawayTimer = startPolling(async () => {
      const results = await Promise.all([loadGiveaway("regular")]);
      return results.every(result => result !== false);
    }, 2000);

    const clockTimer = window.setInterval(
      () => setTick(Date.now()),

      1000,
    );

    return () => {
      giveawayTimer();

      window.clearInterval(clockTimer);
    };
  }, [loadGiveaway]);

  useEffect(() => {
    return startPolling(() => loadWinnerMessages(activeType), 1500);
  }, [activeType, loadWinnerMessages]);

  const state = states[activeType];

  const responseTimer = useMemo(() => {
    if (!state.drawTime) return "0m 00s";

    const end = state.respondedTime || tick;

    const total = Math.max(
      0,

      Math.floor((end - state.drawTime) / 1000),
    );

    return `${Math.floor(total / 60)}m ${String(total % 60).padStart(2, "0")}s`;
  }, [state.drawTime, state.respondedTime, tick]);

  const winnerEntry = useMemo(
    () =>
      state.entries.find(
        (entry) =>
          normalize(entry.username || entry.display_name) ===
          state.winnerUsername,
      ),

    [state.entries, state.winnerUsername],
  );

  const handleStart = async () => {
    updateState(activeType, {
      loading: true,

      message: `Starting ${activeType} giveaway...`,
    });

    try {
      const res = await siteFetch(
        `/api/chat-giveaway?type=${activeType}`,

        {
          method: "POST",
        },
      );

      const data = await res.json();

      if (!res.ok || !data?.ok) {
        updateState(activeType, {
          loading: false,

          message: data?.error || "Failed to start giveaway.",
        });

        return;
      }

      updateState(activeType, {
        giveaway: data.giveaway,

        entries: [],

        winnerUsername: "",

        winnerMessages: [],

        prizeAmount: "",

        drawTime: null,

        respondedTime: null,

        followAge: "",

        message: `${
          activeType === "vip" ? "VIP" : "Regular"
        } giveaway started.`,

        loading: false,
      });

      await loadGiveaway(activeType);
    } catch {
      updateState(activeType, {
        loading: false,

        message: "Failed to start giveaway.",
      });
    }
  };

  const handleDraw = async () => {
    updateState(activeType, {
      loading: true,

      message: "Drawing winner...",
    });

    try {
      const res = await siteFetch(
        `/api/chat-giveaway/draw?type=${activeType}&amount=0`,

        {
          method: "POST",
        },
      );

      const data = await res.json();

      if (!res.ok || !data?.ok || !data?.winner?.username) {
        updateState(activeType, {
          loading: false,

          message: data?.error || "Failed to draw winner.",
        });

        return;
      }

      const winnerUsername = normalize(data.winner.username);

      const platform = data.winner.platform === "kick" ? "kick" : "twitch";

      updateState(activeType, {
        winnerUsername,
        giveaway: { ...statesRef.current[activeType].giveaway, winner_snapshot: giveawayWinnerSnapshot(data.winner) },

        winnerMessages: [],

        message: winnerUsername,

        drawTime: Date.now(),

        respondedTime: null,

        followAge: platform === "kick" ? "Kick viewer" : "",

        loading: false,
      });

      if (platform === "twitch") {
        try {
          const followRes = await siteFetch(
            `/api/twitch/follow-age?user=${encodeURIComponent(winnerUsername)}`,
          );

          const followData = await followRes.json();

          updateState(activeType, {
            followAge: followData?.ok
              ? followData.followAge || ""
              : followData?.error || "Unknown",
          });
        } catch {
          updateState(activeType, {
            followAge: "Unknown",
          });
        }
      }

      await loadGiveaway(activeType);
    } catch {
      updateState(activeType, {
        loading: false,

        message: "Failed to draw winner.",
      });
    }
  };

  const handleAward = async () => {
    const amount = Number(state.prizeAmount);

    if (!state.winnerUsername || !Number.isFinite(amount) || amount <= 0) {
      updateState(activeType, {
        message: "Draw a winner and enter a prize amount greater than zero.",
      });

      return;
    }

    updateState(activeType, { loading: true, message: "Saving prize…" });

    try {
      const rewardsRes = await siteFetch("/api/rewards", { cache: "no-store" });

      const rewardsData = await rewardsRes.json();

      if (!rewardsRes.ok || !rewardsData.ok)
        throw new Error(rewardsData.error || "Could not load rewards.");

      const platform = winnerEntry?.platform === "kick" ? "kick" : "twitch";

      const matches = (
        Array.isArray(rewardsData.rewards) ? rewardsData.rewards : []
      ).filter(
        (item: any) =>
          String(item.giveaway_id) === String(state.giveaway?.id) &&
          normalize(
            platform === "kick" ? item.kick_username : item.twitch_username,
          ) === state.winnerUsername,
      );

      if (matches.length !== 1)
        throw new Error(
          "Cannot safely identify this winner’s reward. Check the rewards page before awarding.",
        );

      const res = await siteFetch(
        `/api/admin/rewards?id=${encodeURIComponent(matches[0].id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },

          body: JSON.stringify({ amount }),
        },
      );

      const data = await res.json();

      if (!res.ok || !data.ok) throw new Error(data.error || "Award failed.");

      updateState(activeType, {
        prizeAmount: "",
        message: `Awarded $${amount.toFixed(2)} to ${state.winnerUsername}.`,
      });
    } catch (error) {
      updateState(activeType, {
        message:
          error instanceof Error
            ? error.message
            : "Could not save the prize. Try again.",
      });
    } finally {
      updateState(activeType, { loading: false });
    }
  };

  const winnerWeight = Number(
    state.giveaway?.winner_snapshot?.total_odds,
  );

  const winnerRole = String(winnerEntry?.role || "viewer").toLowerCase();

  const isWinnerVip = false;

  const isWinnerOnCode = Boolean(
    winnerEntry?.roulo_username || winnerEntry?.is_roulo_affiliate,
  );

  const isWinnerDiscord = Boolean(
    winnerEntry?.is_in_discord || winnerEntry?.discord_username,
  );

  return (
    <div className="w-full min-w-0 max-w-full overflow-x-hidden">
      <p className="mb-3 text-sm leading-relaxed text-white/75">
        Start a session, collect chat entries, then draw a winner. Prize amounts
        are entered after the draw. Entry weights affect the chance of winning;
        they are not percentages.
      </p>

      {state.message && (
        <p
          role="status"
          aria-live="polite"
          className="mb-3 rounded-xl border border-purple-300/25 bg-purple-500/10 p-3 text-sm text-purple-100"
        >
          {state.message}
        </p>
      )}

      {/* GIVEAWAY TYPE */}

      <div className="grid w-full min-w-0 grid-cols-1 gap-1.5 rounded-xl border border-purple-300/15 bg-black/55 p-1 shadow-[inset_0_0_18px_rgba(168,85,247,0.04)] sm:gap-2 sm:p-1.5">
        {(["regular"] as GiveawayType[]).map((type) => {
          const active = activeType === type;

          const live = states[type].giveaway?.status === "live";

          return (
            <button
              key={type}

              type="button"

              onClick={() => setActiveType(type)}

              className={`min-w-0 rounded-lg border px-1 py-2 text-[9px] font-black uppercase leading-tight tracking-[0.03em] transition sm:px-2 sm:text-xs sm:tracking-[0.07em] ${
                active
                  ? "border-purple-300/45 bg-purple-500/20 text-purple-100 shadow-[0_0_16px_rgba(168,85,247,0.14)]"
                  : "border-purple-300/10 bg-white/[0.025] text-white/55 hover:border-purple-300/20 hover:bg-purple-500/[0.05] hover:text-white/75"
              }`}
            >
              <span className="block truncate">
                {type === "vip" ? "VIP Giveaway" : "Affiliate Giveaway"}
              </span>

              <span
                className={`mt-0.5 block text-[8px] ${
                  live ? "text-green-300" : "text-white/30"
                }`}
              >
                {live ? "LIVE" : "NOT LIVE"}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-2 grid w-full min-w-0 max-w-full gap-2.5 sm:mt-3 sm:gap-3">
        {/* ACTIONS */}

        <div className="grid w-full min-w-0 grid-cols-2 gap-1.5 sm:gap-2">
          <SmallButton
            onClick={handleStart}

            disabled={!isAdmin || state.loading}
          >
            Start Giveaway
          </SmallButton>

          <SmallButton
            onClick={handleDraw}

            disabled={
              !isAdmin ||
              state.loading ||
              state.giveaway?.status !== "live" ||
              !state.entries.length
            }

            variant="brightPurple"
          >
            Draw Winner
          </SmallButton>
        </div>

        {activeType === "vip" && state.giveaway?.vip_eligibility?.pulledAt && (
          <p className="text-[9px] text-purple-200/65 sm:text-[10px]">
            VIP list saved {new Date(state.giveaway.vip_eligibility.pulledAt).toLocaleString()}
            {state.giveaway.vip_eligibility.usedFallback ? " · Using last successful pull" : ""}
          </p>
        )}

        {/* CURRENT WINNER */}

        <div className="relative w-full min-w-0 max-w-full overflow-hidden rounded-xl border border-purple-300/30 bg-[radial-gradient(circle_at_top,rgba(168,85,247,0.16),rgba(88,28,135,0.08)_35%,rgba(0,0,0,0.94)_75%)] p-2.5 shadow-[0_0_28px_rgba(168,85,247,0.10),inset_0_0_30px_rgba(168,85,247,0.035)] sm:p-4">
          <div className="pointer-events-none absolute inset-x-[18%] -top-16 h-28 rounded-full bg-purple-500/10 blur-3xl" />

          <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-black uppercase tracking-[0.18em] text-purple-300/75">
                Current Winner
              </div>

              <div className="mt-2 break-words text-xl font-black text-purple-100 drop-shadow-[0_0_12px_rgba(168,85,247,0.35)] sm:text-3xl">
                {state.winnerUsername || "No winner drawn yet"}
              </div>

              {state.winnerUsername && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="rounded-full border border-purple-300/15 bg-purple-400/[0.07] px-2 py-1 text-[9px] font-black text-purple-100">
                    {isWinnerVip
                      ? "👑 VIP"
                      : isWinnerOnCode
                        ? "💎 Affiliate"
                        : "👤 Viewer"}
                  </span>

                  {isWinnerDiscord && (
                    <span className="rounded-full border border-indigo-300/20 bg-indigo-400/10 px-2 py-1 text-[9px] font-black text-indigo-200">
                      💬 Discord
                    </span>
                  )}

                  {Number.isFinite(winnerWeight) && winnerWeight > 0 && (
                    <span className="rounded-full border border-green-300/20 bg-green-400/10 px-2 py-1 text-[9px] font-black text-green-200">
                      {winnerWeight.toFixed(1)}x Weight at draw
                    </span>
                  )}
                  {activeType==='regular' && <AffiliateMarker entry={state.giveaway?.winner_snapshot?.affiliate_qualification ? state.giveaway.winner_snapshot : winnerEntry} />}

                  {state.followAge && (
                    <span className="rounded-full border border-purple-300/20 bg-purple-400/10 px-2 py-1 text-[9px] font-black text-purple-200">
                      {state.followAge}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* TIMER */}

            <div className="w-full rounded-xl border border-green-300/20 bg-green-400/10 px-3 py-2 text-center shadow-[0_0_14px_rgba(74,222,128,0.06)] sm:w-auto sm:min-w-[100px]">
              <div className="text-[9px] uppercase tracking-[0.14em] text-green-200/70">
                Timer
              </div>

              <div className="mt-1 text-sm font-black text-green-200 sm:text-lg">
                {responseTimer}
              </div>
            </div>
          </div>

          {/* WINNER CHAT */}

          <div className="relative z-10 mt-3 rounded-xl border border-purple-300/12 bg-black/45 p-3">
            <div className="text-[10px] uppercase tracking-[0.18em] text-purple-200/45">
              Winner Chat
            </div>

            <div className="mt-2 max-h-[160px] min-h-[88px] space-y-2 overflow-y-auto">
              {!state.winnerUsername ? (
                <div className="text-xs text-white/35">
                  Draw a winner to track their chat.
                </div>
              ) : state.winnerMessages.length === 0 ? (
                <div className="text-xs text-white/35">
                  Waiting for @{state.winnerUsername} to type...
                </div>
              ) : (
                state.winnerMessages.map((message, index) => (
                  <div
                    key={`${message}-${index}`}

                    className="break-words rounded-lg border border-purple-300/10 bg-purple-400/[0.05] px-3 py-2 text-xs font-semibold text-white"
                  >
                    {message}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* AWARD PRIZE */}

          <div className="relative z-10 mt-3 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
            <label className="block min-w-0">
              <span className="text-[10px] uppercase tracking-[0.18em] text-purple-200/50">
                Award Prize $
              </span>

              <input
                value={state.prizeAmount}

                onChange={(event) =>
                  updateState(activeType, {
                    prizeAmount: event.target.value.replace(
                      /[^0-9.]/g,

                      "",
                    ),
                  })
                }

                inputMode="decimal"

                placeholder="e.g. 50"

                className="mt-2 w-full min-w-0 rounded-lg border border-purple-300/15 bg-black/55 px-3 py-2 text-sm font-black text-white outline-none transition placeholder:text-white/25 focus:border-purple-300/45 focus:shadow-[0_0_14px_rgba(168,85,247,0.08)]"
              />
            </label>

            <SmallButton
              onClick={handleAward}

              disabled={!isAdmin || state.loading || !state.winnerUsername}

              variant="brightPurple"

              className="w-full sm:w-auto"
            >
              Award Prize
            </SmallButton>
          </div>
        </div>

        {/* LIVE ENTRIES */}

        <div className="min-w-0 overflow-hidden rounded-xl border border-purple-300/15 bg-black/45 shadow-[0_0_18px_rgba(168,85,247,0.04)]">
          <div className="flex items-center justify-between border-b border-purple-300/10 px-3 py-2">
            <div className="text-[10px] font-black uppercase tracking-[0.16em] text-purple-100/65">
              Live Entries
            </div>

            <div className="rounded-full border border-purple-300/25 bg-purple-400/10 px-2 py-0.5 text-[9px] font-black text-purple-200">
              {state.entries.length}
            </div>
          </div>

          {state.entries.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-white/40">
              No entries yet.
            </div>
          ) : (
            <div
              className={
                state.entries.length > 10
                  ? "max-h-[340px] divide-y divide-purple-300/[0.06] overflow-y-auto"
                  : "divide-y divide-purple-300/[0.06]"
              }
            >
              {state.entries.map((entry, index) => {
                const isVip = false;

                const isOnCode = Boolean(
                  entry.roulo_username || entry.is_roulo_affiliate,
                );

                const isInDiscord = Boolean(
                  entry.is_in_discord || entry.discord_username,
                );

                const baseOdds = Number(
                  entry.base_odds ?? entry.base_weight ?? entry.weight ?? 1,
                );

                const luckOdds = Number(entry.luck_odds || 0);

                const totalOdds = Number(
                  entry.total_odds ?? entry.weight ?? baseOdds + luckOdds,
                );

                return (
                  <div
                    key={
                      entry.id || `${entry.platform}-${entry.username}-${index}`
                    }

                    className="grid min-w-0 gap-2 px-3 py-2 transition hover:bg-purple-400/[0.025] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="truncate text-sm font-black text-white">
                        {entry.display_name || entry.username}
                      </div>

                      <div className="flex shrink-0 gap-1 text-[11px]">
                        {isVip && <span>👑</span>}

                        {isOnCode && <span>💎</span>}

                        {isInDiscord && <span>💬</span>}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-1 text-center text-[9px] font-black sm:flex sm:items-center sm:gap-2 sm:text-[10px]">
                      <span className="rounded-md border border-purple-300/[0.06] bg-purple-400/[0.04] px-1.5 py-1 text-purple-100/65">
                        Base {baseOdds.toFixed(1)}x
                      </span>

                      <span className="rounded-md bg-green-400/5 px-1.5 py-1 text-green-300">
                        Luck +{luckOdds.toFixed(1)}x
                      </span>

                      <span className="rounded-md border border-red-300/25 bg-red-400/10 px-1.5 py-1 text-red-200">
                        Total {totalOdds.toFixed(1)}x
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
