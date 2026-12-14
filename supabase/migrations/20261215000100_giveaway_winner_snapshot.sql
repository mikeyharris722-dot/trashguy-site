-- Preserve draw-time weight after the winner's luck resets.
alter table public.chat_giveaways add column if not exists winner_snapshot jsonb;
