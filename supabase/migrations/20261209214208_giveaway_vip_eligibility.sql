begin;
alter table public.chat_giveaways add column if not exists vip_eligibility jsonb;
alter table public.chat_giveaways add constraint chat_giveaways_vip_eligibility_valid
  check (vip_eligibility is null or (
    jsonb_typeof(vip_eligibility) = 'object'
    and octet_length(vip_eligibility::text) <= 262144
    and vip_eligibility->>'version' = '1'
    and vip_eligibility->>'complete' = 'true'
    and jsonb_typeof(vip_eligibility->'names') = 'array'
  ));
comment on column public.chat_giveaways.vip_eligibility is
  'Complete previous-period VIP pull frozen at giveaway creation; entries and draws never refresh it.';

create or replace function public.start_chat_giveaway(p_type text,p_vip_eligibility jsonb default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare created public.chat_giveaways;
begin
  if p_type is null or p_type not in ('regular','vip') then raise exception 'Invalid giveaway type'; end if;
  if p_type='vip' and (p_vip_eligibility is null or p_vip_eligibility->>'complete' is distinct from 'true') then
    raise exception 'A complete saved VIP list is required';
  end if;
  if p_type='regular' and p_vip_eligibility is not null then raise exception 'Regular giveaways do not use a VIP eligibility list'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('trash-chat-giveaway:'||p_type,0));
  update public.chat_giveaways set status='finished',finished_at=now() where giveaway_type=p_type and status='live';
  insert into public.chat_giveaways(title,keyword,status,giveaway_type,vip_eligibility)
    values(case when p_type='vip' then 'VIP Chat Giveaway' else 'Chat Giveaway' end,'trash','live',p_type,p_vip_eligibility)
    returning * into created;
  return to_jsonb(created);
end;
$$;
revoke all on function public.start_chat_giveaway(text,jsonb) from public,anon,authenticated;
grant execute on function public.start_chat_giveaway(text,jsonb) to service_role;
commit;
