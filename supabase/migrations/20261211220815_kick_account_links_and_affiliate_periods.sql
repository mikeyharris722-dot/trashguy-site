begin;
alter table public.roulo_links add column if not exists kick_user_id text;
alter table public.roulo_links add column if not exists primary_profile_id uuid references public.profiles(id);
create unique index if not exists roulo_links_verified_kick_id on public.roulo_links(kick_user_id) where kick_user_id is not null;
create table public.affiliate_period_cache (
 period_start date not null,period_end date not null check(period_end>period_start),
 names jsonb not null check(jsonb_typeof(names)='array'),complete boolean not null default false,
 pulled_at timestamptz not null default now(),primary key(period_start,period_end)
);
alter table public.affiliate_period_cache enable row level security;
revoke all on public.affiliate_period_cache from public,anon,authenticated;
grant select,insert,update on public.affiliate_period_cache to service_role;
create table public.kick_chat_config (
 id boolean primary key default true check(id),broadcaster_id text not null default '2883812',
 subscription_id text,enabled boolean not null default false,updated_at timestamptz not null default now()
);
insert into public.kick_chat_config(id) values(true);
alter table public.kick_chat_config enable row level security;
revoke all on public.kick_chat_config from public,anon,authenticated;
grant select,update on public.kick_chat_config to service_role;
create table public.kick_chat_receipts (
 id text primary key,sender_id text not null,username text not null,giveaway_ids uuid[] not null,
 processed boolean not null default false,received_at timestamptz not null default now()
);
alter table public.kick_chat_receipts enable row level security;
revoke all on public.kick_chat_receipts from public,anon,authenticated;
grant select,insert,update on public.kick_chat_receipts to service_role;
create or replace function public.link_verified_kick(p_twitch text,p_profile uuid,p_kick_id text,p_kick_username text,p_display text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare target public.roulo_links;
begin
 if p_profile is null or p_twitch is null or p_twitch !~ '^[a-z0-9_]{1,25}$' or p_kick_id is null or p_kick_id !~ '^[0-9]+$' or p_kick_username is null or length(p_kick_username) not between 1 and 80 then raise exception 'Invalid verified identity';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('trash-kick-link:'||p_kick_id,0));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('trash-twitch-link:'||p_twitch,0));
 select * into target from public.roulo_links where twitch_username=p_twitch for update;
 if exists(select 1 from public.roulo_links where (kick_user_id=p_kick_id or lower(kick_username)=lower(p_kick_username)) and (target.id is null or id<>target.id)) then raise exception 'This Kick account is already linked to another website account. Contact an admin to combine existing accounts safely.';end if;
 if target.primary_profile_id is not null and target.primary_profile_id<>p_profile then raise exception 'Website account ownership could not be verified';end if;
 if target.kick_user_id is not null and target.kick_user_id<>p_kick_id then raise exception 'A different Kick account is already connected';end if;
 if target.id is null then
  insert into public.roulo_links(twitch_username,twitch_display_name,role,weight,wagered,kick_user_id,kick_username,kick_display_name,primary_profile_id)
  values(p_twitch,p_twitch,'viewer',1,0,p_kick_id,p_kick_username,p_display,p_profile) returning * into target;
 else
  update public.roulo_links set kick_user_id=p_kick_id,kick_username=p_kick_username,kick_display_name=p_display,primary_profile_id=p_profile,updated_at=now()
  where id=target.id returning * into target;
 end if;
 return jsonb_build_object('id',target.id,'twitch_username',target.twitch_username,'kick_username',target.kick_username,'primary_profile_id',target.primary_profile_id);
end;$$;
revoke all on function public.link_verified_kick(text,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.link_verified_kick(text,uuid,text,text,text) to service_role;
-- Serialize entries from both connected chats. Keep the first entry and its source.
create or replace function public.save_linked_chat_entry(p_aliases text[],p_entry jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare saved public.chat_giveaway_entries; giveaway uuid := (p_entry->>'giveaway_id')::uuid;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('trash-entry:'||giveaway::text,0));
 if not exists(select 1 from public.chat_giveaways where id=giveaway and status='live' for share) then raise exception 'Giveaway has ended';end if;
 select * into saved from public.chat_giveaway_entries where giveaway_id=giveaway and username=any(p_aliases) order by created_at limit 1;
 if saved.id is null then
  insert into public.chat_giveaway_entries(giveaway_id,username,display_name,twitch_id,avatar_url,platform,weight,role,is_roulo_affiliate,roulo_wagered,roulo_username,is_in_discord,discord_username)
  values(giveaway,p_entry->>'username',p_entry->>'display_name',p_entry->>'twitch_id',p_entry->>'avatar_url',p_entry->>'platform',(p_entry->>'weight')::numeric,p_entry->>'role',(p_entry->>'is_roulo_affiliate')::boolean,(p_entry->>'roulo_wagered')::numeric,p_entry->>'roulo_username',(p_entry->>'is_in_discord')::boolean,p_entry->>'discord_username') returning * into saved;
 end if;
 return to_jsonb(saved);
end;$$;
revoke all on function public.save_linked_chat_entry(text[],jsonb) from public,anon,authenticated;
grant execute on function public.save_linked_chat_entry(text[],jsonb) to service_role;
commit;
