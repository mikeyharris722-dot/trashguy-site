CREATE OR REPLACE FUNCTION public.refresh_discord_leaderboard()
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE webhook text; source extensions.http_response; reply extensions.http_response;
 board jsonb; boards jsonb; message text; position integer:=0; pending boolean; obsolete record;
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtext('discord-leaderboard-refresh')) THEN RETURN; END IF;
 SELECT decrypted_secret INTO STRICT webhook FROM vault.decrypted_secrets WHERE name='discord_leaderboard_webhook';
 IF webhook !~ '^https://discord[.]com/api/webhooks/[0-9]+/[A-Za-z0-9_-]+$' THEN RAISE EXCEPTION 'Invalid Discord leaderboard webhook'; END IF;
 PERFORM set_config('http.curlopt_timeout_msec','60000',true);
 PERFORM set_config('http.curlopt_connecttimeout_msec','3000',true);
 SELECT * INTO source FROM extensions.http_get('https://trashguy.me/api/leaderboard?format=discord-current');
 IF source.status<>200 THEN RAISE EXCEPTION 'Weekly leaderboard API returned HTTP %',source.status; END IF;
 boards:=source.content::jsonb->'boards';
 IF jsonb_typeof(boards) IS DISTINCT FROM 'array' OR jsonb_array_length(boards)<>1 THEN RAISE EXCEPTION 'Invalid weekly leaderboard response'; END IF;
 -- Require the actual current week before updating any Discord message.
 board:=boards->0;
 IF jsonb_typeof(board->'payload'->'embeds') IS DISTINCT FROM 'array'
  OR (board->>'weekNumber')::integer NOT BETWEEN 1 AND 4
  OR extract(day FROM (board->>'cycleStart')::date)<>5
  OR (board->>'start')::date IS DISTINCT FROM (board->>'cycleStart')::date+((board->>'weekNumber')::integer-1)*7
  OR (board->>'end')::date IS DISTINCT FROM (CASE WHEN (board->>'weekNumber')::integer=4 THEN (date_trunc('month',(board->>'cycleStart')::date)+interval '1 month')::date+4 ELSE (board->>'start')::date+7 END)
  OR now()<((board->>'start')::date::timestamp AT TIME ZONE 'UTC')
  OR now()>=((board->>'end')::date::timestamp AT TIME ZONE 'UTC')
 THEN RAISE EXCEPTION 'The Discord leaderboard must be the active week'; END IF;
 FOR board IN SELECT value FROM jsonb_array_elements(boards) LOOP
  position:=position+1;
  INSERT INTO public.discord_leaderboard_messages(slot) VALUES(position) ON CONFLICT DO NOTHING;
  SELECT message_id,creation_pending INTO message,pending FROM public.discord_leaderboard_messages WHERE slot=position FOR UPDATE;
  IF pending THEN
   UPDATE public.discord_leaderboard_messages SET last_error='Message creation had an uncertain result. Check Discord before retrying.',updated_at=now() WHERE slot=position;
   RETURN;
  END IF;
  IF message IS NULL AND EXISTS(SELECT 1 FROM public.discord_leaderboard_messages WHERE slot>position AND message_id IS NOT NULL) THEN
   UPDATE public.discord_leaderboard_messages SET last_error='Missing middle post. Review message order before repair.',updated_at=now() WHERE slot=position;
   RETURN;
  END IF;
  IF message IS NULL THEN UPDATE public.discord_leaderboard_messages SET creation_pending=true WHERE slot=position; END IF;
  BEGIN
   SELECT * INTO reply FROM extensions.http(ROW(
    CASE WHEN message IS NULL THEN 'POST' ELSE 'PATCH' END,
    CASE WHEN message IS NULL THEN webhook||'?wait=true' ELSE webhook||'/messages/'||message END,
    NULL,'application/json',(board->'payload')::text)::extensions.http_request);
  EXCEPTION WHEN OTHERS THEN
   -- Return normally so IDs saved for earlier posts commit. An uncertain POST
   -- stays blocked, preventing an automatic retry from posting duplicates.
   UPDATE public.discord_leaderboard_messages SET last_error='Discord request failed; review an uncertain new post before retrying.',updated_at=now() WHERE slot=position;
   RETURN;
  END;
  IF reply.status NOT IN(200,201) THEN
   UPDATE public.discord_leaderboard_messages SET last_error='Discord returned HTTP '||reply.status,
    creation_pending=message IS NULL AND reply.status>=500,updated_at=now() WHERE slot=position;
   RETURN;
  END IF;
  IF message IS NULL THEN
   BEGIN message:=reply.content::jsonb->>'id'; EXCEPTION WHEN OTHERS THEN message:=NULL; END;
   IF message IS NULL OR message !~ '^[0-9]{10,25}$' THEN
    UPDATE public.discord_leaderboard_messages SET last_error='Discord did not return a message ID. Review before retrying.',updated_at=now() WHERE slot=position;
    RETURN;
   END IF;
  END IF;
  UPDATE public.discord_leaderboard_messages SET message_id=message,period_start=(board->>'start')::date,
   period_end=(board->>'end')::date,creation_pending=false,last_error=NULL,updated_at=now() WHERE slot=position;
 END LOOP;
 -- Remove only obsolete posts recorded by this updater after the current post succeeds.
 FOR obsolete IN SELECT slot,message_id FROM public.discord_leaderboard_messages WHERE slot>1 ORDER BY slot LOOP
  IF obsolete.message_id IS NOT NULL THEN
   BEGIN
    SELECT * INTO reply FROM extensions.http(ROW('DELETE',webhook||'/messages/'||obsolete.message_id,NULL,NULL,NULL)::extensions.http_request);
   EXCEPTION WHEN OTHERS THEN
    UPDATE public.discord_leaderboard_messages SET last_error='Obsolete post removal failed; retry next refresh',updated_at=now() WHERE slot=obsolete.slot;
    RETURN;
   END;
   IF reply.status NOT IN(200,204,404) THEN
    UPDATE public.discord_leaderboard_messages SET last_error='Obsolete post removal returned HTTP '||reply.status,updated_at=now() WHERE slot=obsolete.slot;
    RETURN;
   END IF;
  END IF;
  DELETE FROM public.discord_leaderboard_messages WHERE slot=obsolete.slot;
 END LOOP;
END;$$;
REVOKE ALL ON FUNCTION public.refresh_discord_leaderboard() FROM PUBLIC,anon,authenticated;
-- The existing five-minute cron calls this same function. No messages are sent
-- by this migration itself; applying it is part of the separately approved release.
