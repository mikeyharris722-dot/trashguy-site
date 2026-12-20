-- Resolve one anchored, non-overlapping week for both the application and claims.
CREATE OR REPLACE FUNCTION public.resolve_leaderboard_settings(p_settings jsonb,p_at timestamptz DEFAULT now())
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public AS $$
DECLARE anchor date; first_day date; cycle_day date; cycle_end date; week_index integer;
BEGIN
 IF p_settings->'leaderboardSchedule'->>'cadence' IS DISTINCT FROM 'weekly' THEN RETURN p_settings; END IF;
 anchor:=(p_settings->'leaderboardSchedule'->>'anchor')::date;
 IF anchor IS NULL OR extract(day FROM anchor)<>5 THEN RAISE EXCEPTION 'Monthly anchor must be the 4th at 7pm EST'; END IF;
 cycle_day:=date_trunc('month',p_at AT TIME ZONE 'UTC')::date+4;
 IF (p_at AT TIME ZONE 'UTC')::date<cycle_day THEN cycle_day:=(date_trunc('month',cycle_day)-interval '1 month')::date+4; END IF;
 cycle_day:=greatest(anchor,cycle_day);
 cycle_end:=(date_trunc('month',cycle_day)+interval '1 month')::date+4;
 week_index:=least(3,greatest(0,floor(((p_at AT TIME ZONE 'UTC')::date-cycle_day)::numeric/7))::integer);
 first_day:=cycle_day+week_index*7;
 RETURN p_settings||jsonb_build_object('leaderboardStart',first_day::text,'leaderboardEnd',(CASE WHEN week_index=3 THEN cycle_end ELSE first_day+7 END)::text);
END;$$;
REVOKE ALL ON FUNCTION public.resolve_leaderboard_settings(jsonb,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_leaderboard_settings(jsonb,timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.claim_monthly_wager(p_username text,p_tier text,p_start date,p_end date,p_target numeric,p_amount numeric,p_weighted numeric) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE settings jsonb; config jsonb; tier jsonb; old_claim uuid; reward uuid; claim uuid; name text:=lower(trim(p_username));
BEGIN
 SELECT payload->'prizeSettings' INTO settings FROM community_documents WHERE id='hunts' FOR SHARE;
 settings:=public.resolve_leaderboard_settings(settings);
 config:=settings->'weeklyWager';
 IF config->>'periodMode' IS DISTINCT FROM 'leaderboard' THEN RAISE EXCEPTION 'Save weekly reward settings before enabling claims'; END IF;
 config:=config || jsonb_build_object('start',settings->>'leaderboardStart','end',((settings->>'leaderboardEnd')::date-1)::text);
 IF COALESCE((config->>'enabled')::boolean,false) IS NOT TRUE THEN RAISE EXCEPTION 'Weekly wager rewards are deactivated'; END IF;
 IF p_start < DATE '2026-11-05' OR now() < TIMESTAMPTZ '2026-11-05 00:00:00+00' THEN RAISE EXCEPTION 'Weekly rewards start with the 5 November 2026 leaderboard; earlier periods are excluded'; END IF;
 SELECT item INTO tier FROM jsonb_array_elements(config->'targets') AS item WHERE item->>'id'=p_tier;
 IF tier IS NULL OR (config->>'start')::date IS DISTINCT FROM p_start OR (config->>'end')::date IS DISTINCT FROM p_end OR (tier->>'target')::numeric IS DISTINCT FROM p_target OR (tier->>'reward')::numeric IS DISTINCT FROM p_amount THEN RAISE EXCEPTION 'Weekly settings changed. Refresh and retry'; END IF;
 IF name='' OR p_start>=p_end OR now()<(p_start::timestamp AT TIME ZONE 'UTC') OR now()>=((p_end+1)::timestamp AT TIME ZONE 'UTC') OR p_target<=0 OR p_amount<=0 OR p_weighted IS NULL OR round(p_weighted*100)<round(p_target*100) THEN RAISE EXCEPTION 'Weekly reward is not eligible'; END IF;
 SELECT id,reward_id INTO old_claim,reward FROM weekly_wager_claims WHERE username=name AND period_start=p_start AND tier_id=p_tier;
 IF FOUND THEN RETURN COALESCE(reward,old_claim); END IF;
 INSERT INTO weekly_wager_claims(username,tier_id,period_start,period_end,target,amount,weighted_wager) VALUES(name,p_tier,p_start,p_end,p_target,p_amount,p_weighted) ON CONFLICT(username,period_start,tier_id) DO NOTHING RETURNING id INTO claim;
 IF claim IS NULL THEN SELECT COALESCE(reward_id,id) INTO reward FROM weekly_wager_claims WHERE username=name AND period_start=p_start AND tier_id=p_tier;RETURN reward;END IF;
 INSERT INTO rewards(twitch_username,display_name,platform,amount,type,title,status,claimed,paid,claimed_at) VALUES(name,name,'twitch',p_amount,'weekly_wager','Weekly Wager Rewards · '||p_start||' to '||p_end,'claimed',true,false,now()) RETURNING id INTO reward;
 UPDATE weekly_wager_claims SET reward_id=reward WHERE id=claim;RETURN reward;
END;$$;
REVOKE ALL ON FUNCTION public.claim_monthly_wager(text,text,date,date,numeric,numeric,numeric) FROM PUBLIC,anon,authenticated;GRANT EXECUTE ON FUNCTION public.claim_monthly_wager(text,text,date,date,numeric,numeric,numeric) TO service_role;

CREATE OR REPLACE FUNCTION public.claim_trash_boss(p_username text,p_boss integer,p_start date,p_end date,p_target numeric,p_amount numeric)
RETURNS uuid LANGUAGE plpgsql SET search_path=public AS $$
DECLARE v_total numeric; v_claim uuid; v_reward uuid; v_name text:=lower(trim(p_username)); v_settings jsonb;
BEGIN
 SELECT payload->'prizeSettings' INTO v_settings FROM community_documents WHERE id='hunts' FOR SHARE;
 v_settings:=public.resolve_leaderboard_settings(v_settings);
 IF now()<(p_start::timestamp AT TIME ZONE 'UTC') OR now()>=(p_end::timestamp AT TIME ZONE 'UTC') THEN RAISE EXCEPTION 'This reward period is not active'; END IF;
 IF COALESCE((v_settings->>'trashBossesEnabled')::boolean,false) IS NOT TRUE THEN RAISE EXCEPTION 'Trash Bosses is deactivated. Reward claims are disabled.'; END IF;
 IF (v_settings->>'leaderboardStart')::date IS DISTINCT FROM p_start OR (v_settings->>'leaderboardEnd')::date IS DISTINCT FROM p_end
 OR (v_settings->'trashBosses'->p_boss->>'target')::numeric IS DISTINCT FROM p_target OR (v_settings->'trashBosses'->p_boss->>'reward')::numeric IS DISTINCT FROM p_amount THEN RAISE EXCEPTION 'Boss settings changed. Refresh and retry.'; END IF;
 IF p_boss NOT BETWEEN 0 AND 2 OR p_start>=p_end OR p_target<=0 OR p_amount<=0 OR v_name='' THEN RAISE EXCEPTION 'Invalid reward request'; END IF;
 SELECT id,reward_id INTO v_claim,v_reward FROM trash_boss_claims WHERE username=v_name AND boss=p_boss AND period_start=p_start;
 IF FOUND THEN RETURN COALESCE(v_reward,v_claim); END IF;
 SELECT COALESCE(sum(round(coalesce(e.payout_usd,CASE WHEN h.currency='USD' THEN e.payout ELSE NULL END)*100)),0)/100 INTO v_total FROM site_tracker_entries e JOIN site_tracker_hunts h ON h.hunt_id=e.hunt_id
 WHERE e.deleted_at IS NULL AND h.deleted_at IS NULL AND lower(trim(e.username))=v_name AND e.status='collected' AND e.payout IS NOT NULL
 AND e.call_id IS NOT NULL AND (e.call_id NOT LIKE 'manual:%' OR e.call_id ~ '^manual:viewer:[0-9a-fA-F-]{36}$') AND COALESCE(e.payout_recorded_at,e.updated_at)>=(p_start::timestamp AT TIME ZONE 'UTC') AND COALESCE(e.payout_recorded_at,e.updated_at)<(p_end::timestamp AT TIME ZONE 'UTC');
 IF v_total<p_target THEN RAISE EXCEPTION 'Your called-slot winnings have not reached this target'; END IF;
 INSERT INTO trash_boss_claims(username,boss,period_start,period_end,target,amount) VALUES(v_name,p_boss,p_start,p_end,p_target,p_amount)
 ON CONFLICT(username,boss,period_start) DO NOTHING RETURNING id INTO v_claim;
 IF v_claim IS NULL THEN SELECT COALESCE(reward_id,id) INTO v_reward FROM trash_boss_claims WHERE username=v_name AND boss=p_boss AND period_start=p_start; RETURN v_reward; END IF;
 INSERT INTO rewards(twitch_username,display_name,platform,amount,type,title,status,claimed,paid,claimed_at)
 VALUES(v_name,v_name,'twitch',p_amount,'trash_boss','Trash Boss '||(p_boss+1)||' · '||p_start||' to '||p_end,'claimed',true,false,now()) RETURNING id INTO v_reward;
 UPDATE trash_boss_claims SET reward_id=v_reward WHERE id=v_claim;
 RETURN v_reward;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_trash_boss(text,integer,date,date,numeric,numeric) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_trash_boss(text,integer,date,date,numeric,numeric) TO service_role;



-- Convert settings atomically; preserve historic prizes, claims, rewards and all luck.
UPDATE public.community_documents
SET payload=jsonb_set(payload,'{prizeSettings}',
 (payload->'prizeSettings')||jsonb_build_object(
  'leaderboardSchedule',jsonb_build_object('cadence','weekly','anchor',payload->'prizeSettings'->>'leaderboardStart'),
  'leaderboardEnd',((payload->'prizeSettings'->>'leaderboardStart')::date+7)::text,
  'leaderboard','[350,175,75,0,0,0,0,0,0,0]'::jsonb,
  'weeklyWager',jsonb_build_object('enabled',true,'periodMode','leaderboard','start',payload->'prizeSettings'->>'leaderboardStart','end',((payload->'prizeSettings'->>'leaderboardStart')::date+6)::text,
   'targets','[{"id":"weekly-1k","target":1000,"reward":5},{"id":"weekly-2500","target":2500,"reward":10},{"id":"weekly-5k","target":5000,"reward":20},{"id":"weekly-10k","target":10000,"reward":35}]'::jsonb),
  'trashBossesEnabled',true,'trashBosses','[{"target":500,"reward":5},{"target":1000,"reward":10},{"target":2500,"reward":20}]'::jsonb,
  'navigation',coalesce(payload->'prizeSettings'->'navigation','{}'::jsonb)||'{"community":false}'::jsonb
 )),version=version+1
WHERE id='hunts' AND payload->'prizeSettings'->'leaderboardSchedule' IS NULL;
