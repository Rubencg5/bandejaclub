CREATE TABLE public.stories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 image_path text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL DEFAULT (now()+interval '24 hours')
);
GRANT SELECT,INSERT,DELETE ON public.stories TO authenticated;
GRANT ALL ON public.stories TO service_role;
ALTER TABLE public.stories ENABLE ROW LEVEL SECURITY;
CREATE INDEX stories_user_expiry_idx ON public.stories(user_id,expires_at DESC);
CREATE POLICY "Active followed stories" ON public.stories FOR SELECT TO authenticated USING (user_id=(select auth.uid()) OR (expires_at>now() AND user_id IN (select following_id from public.follows where follower_id=(select auth.uid())) AND NOT EXISTS(select 1 from public.blocks b where (b.blocker_id=(select auth.uid()) AND b.blocked_id=user_id) OR (b.blocked_id=(select auth.uid()) AND b.blocker_id=user_id))));
CREATE POLICY "Publish own stories" ON public.stories FOR INSERT TO authenticated WITH CHECK(user_id=(select auth.uid()) AND split_part(image_path,'/',1)=(select auth.uid())::text);
CREATE POLICY "Delete own stories" ON public.stories FOR DELETE TO authenticated USING(user_id=(select auth.uid()));
CREATE FUNCTION public.guard_story_expiry() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN NEW.created_at:=now(); NEW.expires_at:=NEW.created_at+interval '24 hours'; RETURN NEW; END $$;
CREATE TRIGGER enforce_story_expiry BEFORE INSERT ON public.stories FOR EACH ROW EXECUTE FUNCTION public.guard_story_expiry();
CREATE TABLE public.challenges (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), challenger_id uuid NOT NULL REFERENCES public.profiles(id), opponent_id uuid NOT NULL REFERENCES public.profiles(id),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined','cancelled')),
 club_id uuid REFERENCES public.clubs(id), scheduled_at timestamptz, duration_minutes integer NOT NULL DEFAULT 90 CHECK(duration_minutes BETWEEN 15 AND 300), booking_confirmed boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(), CHECK(challenger_id<>opponent_id)
);
GRANT SELECT,INSERT ON public.challenges TO authenticated;
GRANT ALL ON public.challenges TO service_role;
ALTER TABLE public.challenges ENABLE ROW LEVEL SECURITY;
CREATE INDEX challenges_challenger_date_idx ON public.challenges(challenger_id,scheduled_at);
CREATE INDEX challenges_opponent_date_idx ON public.challenges(opponent_id,scheduled_at);
CREATE INDEX challenges_club_idx ON public.challenges(club_id);
CREATE FUNCTION public.can_chat_challenge(_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(select 1 from public.challenges c where c.id=_id AND auth.uid() IN(c.challenger_id,c.opponent_id) AND NOT EXISTS(select 1 from public.blocks b where (b.blocker_id=c.challenger_id AND b.blocked_id=c.opponent_id) OR (b.blocker_id=c.opponent_id AND b.blocked_id=c.challenger_id))) $$;
REVOKE EXECUTE ON FUNCTION public.can_chat_challenge(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_chat_challenge(uuid) TO authenticated,service_role;
CREATE POLICY "Participants read challenges" ON public.challenges FOR SELECT TO authenticated USING(public.can_chat_challenge(id));
CREATE POLICY "Players create challenges" ON public.challenges FOR INSERT TO authenticated WITH CHECK(challenger_id=(select auth.uid()) AND status='pending' AND club_id IS NULL AND scheduled_at IS NULL AND NOT booking_confirmed AND NOT EXISTS(select 1 from public.blocks b where (b.blocker_id=(select auth.uid()) AND b.blocked_id=opponent_id) OR (b.blocked_id=(select auth.uid()) AND b.blocker_id=opponent_id)));
CREATE TABLE public.challenge_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), challenge_id uuid NOT NULL REFERENCES public.challenges(id) ON DELETE CASCADE,
 sender_id uuid NOT NULL REFERENCES public.profiles(id), body text NOT NULL CHECK(length(trim(body)) BETWEEN 1 AND 2000), created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT,INSERT ON public.challenge_messages TO authenticated;
GRANT ALL ON public.challenge_messages TO service_role;
ALTER TABLE public.challenge_messages ENABLE ROW LEVEL SECURITY;
CREATE INDEX challenge_messages_thread_date_idx ON public.challenge_messages(challenge_id,created_at DESC);
CREATE INDEX challenge_messages_sender_idx ON public.challenge_messages(sender_id);
CREATE POLICY "Participants read messages" ON public.challenge_messages FOR SELECT TO authenticated USING(public.can_chat_challenge(challenge_id));
CREATE POLICY "Participants send messages" ON public.challenge_messages FOR INSERT TO authenticated WITH CHECK(sender_id=(select auth.uid()) AND public.can_chat_challenge(challenge_id));
CREATE FUNCTION public.respond_challenge(_id uuid,_status text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE c public.challenges; BEGIN SELECT * INTO c FROM public.challenges WHERE id=_id FOR UPDATE; IF NOT public.can_chat_challenge(_id) THEN RAISE EXCEPTION 'No tienes acceso al reto'; END IF; IF _status IN ('accepted','declined') AND c.opponent_id=auth.uid() AND c.status='pending' THEN UPDATE public.challenges SET status=_status WHERE id=_id; ELSIF _status='cancelled' AND c.status IN('pending','accepted') THEN UPDATE public.challenges SET status='cancelled',booking_confirmed=false WHERE id=_id; ELSE RAISE EXCEPTION 'No puedes cambiar este reto'; END IF; RETURN true; END $$;
REVOKE EXECUTE ON FUNCTION public.respond_challenge(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.respond_challenge(uuid,text) TO authenticated,service_role;
CREATE FUNCTION public.schedule_challenge(_id uuid,_club_id uuid,_scheduled_at timestamptz,_duration integer,_booked boolean) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF NOT public.can_chat_challenge(_id) OR NOT EXISTS(select 1 from public.challenges where id=_id AND status='accepted') THEN RAISE EXCEPTION 'Acepta el reto antes de organizarlo'; END IF; IF _scheduled_at<=now() OR _duration NOT BETWEEN 15 AND 300 OR NOT EXISTS(select 1 from public.clubs where id=_club_id AND status='approved') THEN RAISE EXCEPTION 'Selecciona un club y una fecha futura'; END IF; UPDATE public.challenges SET club_id=_club_id,scheduled_at=_scheduled_at,duration_minutes=_duration,booking_confirmed=_booked WHERE id=_id; RETURN true; END $$;
REVOKE EXECUTE ON FUNCTION public.schedule_challenge(uuid,uuid,timestamptz,integer,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.schedule_challenge(uuid,uuid,timestamptz,integer,boolean) TO authenticated,service_role;
CREATE FUNCTION public.notify_challenge_activity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE recipient uuid; actor uuid; BEGIN IF TG_TABLE_NAME='challenges' THEN recipient:=NEW.opponent_id; actor:=NEW.challenger_id; ELSE SELECT CASE WHEN challenger_id=NEW.sender_id THEN opponent_id ELSE challenger_id END INTO recipient FROM public.challenges WHERE id=NEW.challenge_id; actor:=NEW.sender_id; END IF; INSERT INTO public.notifications(user_id,actor_id,type) VALUES(recipient,actor,CASE WHEN TG_TABLE_NAME='challenges' THEN 'challenge' ELSE 'chat' END); RETURN NEW; END $$;
CREATE TRIGGER notify_new_challenge AFTER INSERT ON public.challenges FOR EACH ROW EXECUTE FUNCTION public.notify_challenge_activity();
CREATE TRIGGER notify_new_message AFTER INSERT ON public.challenge_messages FOR EACH ROW EXECUTE FUNCTION public.notify_challenge_activity();
CREATE FUNCTION public.guard_workout_link() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN IF NEW.workout_id IS NOT NULL AND (TG_OP='INSERT' OR NEW.workout_id IS DISTINCT FROM OLD.workout_id) THEN IF NOT EXISTS(select 1 from public.workouts w where w.id=NEW.workout_id AND w.user_id=NEW.creator_id) THEN RAISE EXCEPTION 'El entreno debe ser del creador del partido'; END IF; IF EXISTS(select 1 from public.matches m where m.workout_id=NEW.workout_id AND m.id<>NEW.id) THEN RAISE EXCEPTION 'Este entreno ya tiene partido'; END IF; END IF; RETURN NEW; END $$;
CREATE TRIGGER validate_workout_link BEFORE INSERT OR UPDATE ON public.matches FOR EACH ROW EXECUTE FUNCTION public.guard_workout_link();
ALTER POLICY "Read accessible photos" ON storage.objects USING (
 ((bucket_id='avatars') AND (owner_id=(select auth.uid())::text OR (storage.foldername(name))[1]=(select auth.uid())::text OR EXISTS(select 1 from public.profiles p where p.avatar_url=objects.name AND NOT EXISTS(select 1 from public.blocks b where (b.blocker_id=(select auth.uid()) AND b.blocked_id=p.id) OR (b.blocked_id=(select auth.uid()) AND b.blocker_id=p.id)))))
 OR ((bucket_id='match-photos') AND (owner_id=(select auth.uid())::text OR (storage.foldername(name))[1]=(select auth.uid())::text OR EXISTS(select 1 from public.matches m where m.photo_url=objects.name AND public.can_read_match(m.id)) OR EXISTS(select 1 from public.stories s where s.image_path=objects.name AND s.expires_at>now())))
);