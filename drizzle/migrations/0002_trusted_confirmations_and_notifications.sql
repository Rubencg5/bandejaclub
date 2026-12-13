REVOKE INSERT,UPDATE ON public.notifications FROM authenticated;
GRANT UPDATE(read) ON public.notifications TO authenticated;
DROP POLICY "Authenticated users can send notifications" ON public.notifications;
CREATE OR REPLACE FUNCTION public.notify_action() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE recipient uuid; actor uuid; kind text; mid uuid;
BEGIN
 IF TG_TABLE_NAME='follows' THEN recipient:=NEW.following_id; actor:=NEW.follower_id; kind:='follow';
 ELSE SELECT creator_id INTO recipient FROM public.matches WHERE id=NEW.match_id; mid:=NEW.match_id; actor:=NEW.user_id; kind:=CASE WHEN TG_TABLE_NAME='likes' THEN 'like' ELSE 'comment' END; END IF;
 IF recipient<>actor THEN INSERT INTO public.notifications(user_id,actor_id,type,match_id) VALUES(recipient,actor,kind,mid); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER notify_like AFTER INSERT ON public.likes FOR EACH ROW EXECUTE FUNCTION public.notify_action();
CREATE TRIGGER notify_comment AFTER INSERT ON public.comments FOR EACH ROW EXECUTE FUNCTION public.notify_action();
CREATE TRIGGER notify_follow AFTER INSERT ON public.follows FOR EACH ROW EXECUTE FUNCTION public.notify_action();
CREATE OR REPLACE FUNCTION public.confirm_match(_id uuid,_status text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE owner uuid;
BEGIN
 IF auth.uid() IS NULL OR _status NOT IN ('confirmed','rejected') THEN RAISE EXCEPTION 'Invalid confirmation'; END IF;
 SELECT creator_id INTO owner FROM public.matches WHERE id=_id AND confirmation_status='pending';
 IF owner IS NULL OR owner=auth.uid() OR NOT EXISTS(SELECT 1 FROM public.match_players WHERE match_id=_id AND user_id=auth.uid() AND team='B') THEN RAISE EXCEPTION 'Only a rival can confirm a pending match'; END IF;
 UPDATE public.matches SET confirmation_status=_status,confirmed_by=auth.uid() WHERE id=_id;
 INSERT INTO public.notifications(user_id,actor_id,type,match_id) VALUES(owner,auth.uid(),CASE WHEN _status='confirmed' THEN 'match_confirmed' ELSE 'match_rejected' END,_id);
 RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION public.confirm_match(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.confirm_match(uuid,text) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.guard_confirmation() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF current_user IN ('anon','authenticated') THEN
 IF TG_OP='INSERT' AND (NEW.confirmation_status<>'pending' OR NEW.confirmed_by IS NOT NULL) THEN RAISE EXCEPTION 'Confirmation must come from a rival'; END IF;
 IF TG_OP='UPDATE' THEN
 IF NEW.confirmation_status IS DISTINCT FROM OLD.confirmation_status OR NEW.confirmed_by IS DISTINCT FROM OLD.confirmed_by THEN RAISE EXCEPTION 'Use rival confirmation'; END IF;
 IF NEW.sets IS DISTINCT FROM OLD.sets OR NEW.winner_team IS DISTINCT FROM OLD.winner_team THEN NEW.confirmation_status:='pending'; NEW.confirmed_by:=NULL; END IF;
 END IF; END IF; RETURN NEW;
END $$;
CREATE TRIGGER guard_match_confirmation BEFORE INSERT OR UPDATE ON public.matches FOR EACH ROW EXECUTE FUNCTION public.guard_confirmation();
CREATE OR REPLACE FUNCTION public.save_match(_id uuid,_details jsonb,_players jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE mid uuid; uid uuid:=auth.uid(); wins_a int:=0; wins_b int:=0; s jsonb; p jsonb; a int; b int; wt text;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 IF jsonb_array_length(_details->'sets') NOT BETWEEN 1 AND 3 THEN RAISE EXCEPTION 'Supply 1 to 3 sets'; END IF;
 FOR s IN SELECT * FROM jsonb_array_elements(_details->'sets') LOOP
 a:=(s->>'a')::int; b:=(s->>'b')::int;
 IF NOT ((a=6 AND b BETWEEN 0 AND 4) OR (b=6 AND a BETWEEN 0 AND 4) OR (a=7 AND b IN (5,6)) OR (b=7 AND a IN (5,6))) THEN RAISE EXCEPTION 'Invalid completed set'; END IF;
 IF a>b THEN wins_a:=wins_a+1; ELSE wins_b:=wins_b+1; END IF;
 END LOOP;
 wt:=CASE WHEN wins_a>wins_b THEN 'A' WHEN wins_b>wins_a THEN 'B' ELSE 'draw' END;
 IF jsonb_array_length(_players)<>4 OR (SELECT count(*) FROM jsonb_array_elements(_players) x WHERE x->>'team'='A')<>2 OR (SELECT count(*) FROM jsonb_array_elements(_players) x WHERE x->>'team'='B')<>2 THEN RAISE EXCEPTION 'Four players required'; END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(_players) x WHERE x->>'user_id'=uid::text AND x->>'team'='A')<>1 THEN RAISE EXCEPTION 'Creator must be in team A'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(_players) x WHERE nullif(x->>'user_id','') IS NULL AND nullif(trim(x->>'guest_name'),'') IS NULL) THEN RAISE EXCEPTION 'Players need a name'; END IF;
 IF (SELECT count(*) FROM jsonb_array_elements(_players) x WHERE nullif(x->>'user_id','') IS NOT NULL)<>(SELECT count(DISTINCT x->>'user_id') FROM jsonb_array_elements(_players) x WHERE nullif(x->>'user_id','') IS NOT NULL) THEN RAISE EXCEPTION 'Duplicate player'; END IF;
 IF _id IS NOT NULL THEN
 IF NOT public.owns_match(_id) THEN RAISE EXCEPTION 'Only the creator can edit'; END IF;
 UPDATE public.matches SET club_id=nullif(_details->>'club_id','')::uuid,club_name=nullif(trim(_details->>'club_name'),''),played_at=(_details->>'played_at')::timestamptz,duration_minutes=(_details->>'duration_minutes')::int,sets=_details->'sets',winner_team=wt,visibility=_details->>'visibility',note=nullif(trim(_details->>'note'),''),photo_url=coalesce(nullif(_details->>'photo_url',''),photo_url),confirmation_status='pending',confirmed_by=NULL,updated_at=now() WHERE id=_id RETURNING id INTO mid;
 DELETE FROM public.match_players WHERE match_id=mid;
 ELSE
 INSERT INTO public.matches(creator_id,club_id,club_name,played_at,duration_minutes,sets,winner_team,visibility,note,photo_url) VALUES(uid,nullif(_details->>'club_id','')::uuid,nullif(trim(_details->>'club_name'),''),(_details->>'played_at')::timestamptz,(_details->>'duration_minutes')::int,_details->'sets',wt,_details->>'visibility',nullif(trim(_details->>'note'),''),nullif(_details->>'photo_url','')) RETURNING id INTO mid;
 END IF;
 FOR p IN SELECT * FROM jsonb_array_elements(_players) LOOP
 INSERT INTO public.match_players(match_id,user_id,guest_name,team,side) VALUES(mid,nullif(p->>'user_id','')::uuid,nullif(trim(p->>'guest_name'),''),p->>'team',nullif(p->>'side',''));
 END LOOP;
 RETURN mid;
END $$;
REVOKE EXECUTE ON FUNCTION public.save_match(uuid,jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_match(uuid,jsonb,jsonb) TO authenticated,service_role;