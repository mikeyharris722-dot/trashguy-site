"use client";
import SlotCaller from "./slot-caller";
import { useRef, useState } from "react";
import SlotSearch, { type SlotOption } from "./slot-search";
export type WheelCall = {
  id: string;
  username: string;
  platform?: string;
  avatarUrl?: string;
  slotName: string;
  createdAt: number;
  needsReview?: boolean;
  originalRequest?: string;
  suggestions?: SlotOption[];
};
export default function WheelEntry({
  currency="USD",
  call,
  bet,
  onBet,
  busy,
  huntId,
  onClose,
  onResolve,
  onRecord,
}: {
  currency?:string;
  call: WheelCall;
  bet: string;
  onBet: (s: string) => void;
  busy: boolean;
  huntId: string;
  onClose: () => void;
  onResolve: (game: SlotOption) => Promise<void>;
  onRecord: (status: "collected" | "failed", tier: string, payout?:string) => void | Promise<void>;
}) {
  const [selected, setSelected] = useState<SlotOption | null>(null),
    [error, setError] = useState(""),
    [tier, setTier] = useState("standard"),
    [bonusBuy, setBonusBuy] = useState(false),
    [payout, setPayout] = useState(""),
    [saving, setSaving] = useState(false);
  const pending=useRef(false),isBusy=busy||saving;
  const validBet=/^\d+(?:\.\d{1,6})?$/.test(bet)&&Number.isFinite(Number(bet))&&Number(bet)>0;
  const validPayout=/^\d+(?:\.\d{1,6})?$/.test(payout)&&Number.isFinite(Number(payout))&&Number(payout)>=0;
  const record=async(status:"collected"|"failed",paid?:string)=>{
    if(isBusy||pending.current||!huntId||!validBet||(paid!==undefined&&!validPayout))return;
    pending.current=true;setSaving(true);setError("");
    try{await onRecord(status,tier,paid);}catch(e){setError(e instanceof Error?e.message:"Could not save result");}
    finally{pending.current=false;setSaving(false);}
  };
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="slot-entry-title"
        className="max-h-[90vh] w-full max-w-lg overflow-auto rounded-2xl border border-purple-300/30 bg-[#100817] p-6 shadow-[0_0_70px_rgba(168,85,247,0.2)]"
        onKeyDown={(e) => {
          if (e.key === "Escape" && !isBusy) onClose();
          if (e.key === "Tab") {
            const items = Array.from(
              e.currentTarget.querySelectorAll<HTMLElement>(
                "button:not(:disabled),input:not(:disabled),select:not(:disabled)",
              ),
            );
            if (e.shiftKey && document.activeElement === items[0]) {
              e.preventDefault();
              items.at(-1)?.focus();
            } else if (!e.shiftKey && document.activeElement === items.at(-1)) {
              e.preventDefault();
              items[0]?.focus();
            }
          }
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-purple-300">
              Slot call winner
            </p>
            <h2
              id="slot-entry-title"
              className="mt-2 text-2xl font-black text-white"
            >
              {call.slotName}
            </h2>
            <p className="mt-1 text-sm text-white/50"><SlotCaller name={call.username} avatar={call.avatarUrl} large /></p>
          </div>
          <button
            autoFocus
            aria-label="Close result entry"
            disabled={isBusy}
            onClick={onClose}
            className="rounded-lg border border-white/15 px-3 py-2 text-white"
          >
            ✕
          </button>
        </div>
        {call.needsReview ? (
          <div className="mt-5 space-y-3">
            <p className="text-sm text-amber-200">
              Confirm the slot before recording the result. Original call: “
              {call.originalRequest || call.slotName}”
            </p>
            <SlotSearch
              label="Find correct slot"
              initialQuery={call.originalRequest || call.slotName}
              suggestions={call.suggestions}
              selected={selected}
              onSelect={setSelected}
            />
            <button
              disabled={isBusy || !selected}
              className="w-full rounded-xl bg-purple-500/30 px-4 py-3 font-bold text-purple-100 disabled:opacity-40"
              onClick={async () => {
                if (!selected) return;
                try {
                  await onResolve(selected);
                  setError("");
                } catch (e) {
                  setError(
                    e instanceof Error ? e.message : "Could not confirm slot",
                  );
                }
              }}
            >
              Confirm slot
            </button>
          </div>
        ) : (
          <>
            <label className="mt-6 block text-sm text-white/70">
              Bet size ({currency})
              <input
                aria-label="Selected call bet size"
                className="mt-2 w-full rounded-xl border border-purple-300/20 bg-black p-3 text-xl text-white"
                value={bet}
                disabled={isBusy}
                onChange={(e) => onBet(e.target.value)}
                inputMode="decimal"
                placeholder="0.00"
              />
            </label>
            <label className="mt-4 block text-sm text-white/70">
              Bonus type
              <select aria-label="Selected call bonus type" value={tier} disabled={isBusy} onChange={(e) => setTier(e.target.value)} className="mt-2 w-full rounded-xl border border-purple-300/20 bg-black p-3 text-sm text-white disabled:opacity-40">
                <option value="standard">Normal</option>
                <option value="super">Super</option>
                <option value="super_super">Super Super</option>
              </select>
            </label>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                disabled={
                  isBusy || bonusBuy || !huntId || !validBet
                }
                className="rounded-xl bg-emerald-500/20 p-3 text-sm font-black text-emerald-200 disabled:opacity-40"
                onClick={() => record("collected")}
              >
                GOT IN
              </button>
              <button
                disabled={
                  isBusy || bonusBuy || !huntId || !validBet
                }
                className="rounded-xl bg-red-500/20 p-3 text-sm font-black text-red-200 disabled:opacity-40"
                onClick={() => record("failed")}
              >
                DIDN’T GET IN
              </button>
            </div>
            {!bonusBuy?<button type="button" disabled={isBusy||!huntId||!validBet} onClick={()=>{setBonusBuy(true);setError("");}}
              className="mt-3 w-full rounded-xl border border-purple-300/30 bg-purple-500/25 p-3 text-sm font-black text-purple-100 disabled:opacity-40">BONUS BUY</button>:
              <form className="mt-3 space-y-3 rounded-xl border border-purple-300/25 bg-purple-500/10 p-3" onSubmit={e=>{e.preventDefault();void record("collected",payout);}}>
                <label className="block text-sm text-white/70">Bonus buy payout ({currency})
                  <input autoFocus aria-label={`Bonus buy payout (${currency})`} inputMode="decimal" placeholder="0.00" value={payout} disabled={isBusy}
                    onChange={e=>setPayout(e.target.value)} className="mt-2 w-full rounded-xl border border-purple-300/20 bg-black p-3 text-xl text-white disabled:opacity-40" />
                </label>
                <p className="text-xs leading-relaxed text-white/50">Enter the total returned, not profit. Saves to this hunt and the caller’s Slot Monsters progress.</p>
                <div className="grid grid-cols-[1fr_auto] gap-2">
                  <button type="submit" disabled={isBusy||!huntId||!validBet||!validPayout} className="rounded-xl bg-purple-500/40 px-3 py-3 text-sm font-black text-purple-100 disabled:opacity-40">{isBusy?'SAVING…':'SAVE BONUS BUY'}</button>
                  <button type="button" disabled={isBusy} onClick={()=>{setBonusBuy(false);setError("");}} className="rounded-xl border border-white/15 px-3 py-3 text-sm text-white/70 disabled:opacity-40">Cancel</button>
                </div>
              </form>}
            <p className="mt-3 text-xs text-white/45">
              {huntId
                ? "Saves the result and removes this call from the wheel."
                : "Choose a hunt in the controls below the wheel first."}
            </p>
          </>
        )}
        {error && (
          <p role="status" className="mt-2 text-sm text-red-300">
            {error}
          </p>
        )}
      </section>
    </div>
  );
}
