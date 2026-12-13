CREATE OR REPLACE FUNCTION public.notify_tagged_match_player()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE owner_id uuid;
BEGIN
  IF NEW.user_id IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.user_id IS NOT DISTINCT FROM OLD.user_id THEN RETURN NEW; END IF;
  END IF;
  SELECT creator_id INTO owner_id FROM public.matches WHERE id = NEW.match_id;
  IF owner_id IS NULL OR owner_id = NEW.user_id THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM public.blocks WHERE (blocker_id = owner_id AND blocked_id = NEW.user_id) OR (blocker_id = NEW.user_id AND blocked_id = owner_id)) THEN RETURN NEW; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.notifications WHERE user_id = NEW.user_id AND match_id = NEW.match_id AND type = 'match_tag') THEN
    INSERT INTO public.notifications(user_id, actor_id, type, match_id)
    VALUES (NEW.user_id, owner_id, 'match_tag', NEW.match_id);
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.notify_tagged_match_player() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_tagged_match_player() TO service_role;
CREATE TRIGGER notify_tagged_match_player AFTER INSERT OR UPDATE OF user_id ON public.match_players FOR EACH ROW EXECUTE FUNCTION public.notify_tagged_match_player();
CREATE INDEX IF NOT EXISTS notifications_match_tag_lookup_idx ON public.notifications(user_id, match_id) WHERE type = 'match_tag';