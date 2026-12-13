ALTER TABLE public.stories
  ADD COLUMN media_type text NOT NULL DEFAULT 'image',
  ADD COLUMN reshared_from uuid REFERENCES public.stories(id) ON DELETE CASCADE,
  ADD COLUMN original_author_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.stories ADD CONSTRAINT stories_media_type_check CHECK (media_type IN ('image','video'));
CREATE INDEX stories_reshared_from_idx ON public.stories(reshared_from);
CREATE INDEX stories_original_author_idx ON public.stories(original_author_id);
CREATE UNIQUE INDEX stories_one_reshare_per_user_idx ON public.stories(user_id, reshared_from) WHERE reshared_from IS NOT NULL;

CREATE TABLE public.story_mentions (
  story_id uuid NOT NULL REFERENCES public.stories(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (story_id, user_id)
);
CREATE INDEX story_mentions_user_idx ON public.story_mentions(user_id);
GRANT SELECT, INSERT, DELETE ON public.story_mentions TO authenticated;
GRANT ALL ON public.story_mentions TO service_role;
ALTER TABLE public.story_mentions ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.owns_story(_story_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.stories s WHERE s.id = _story_id AND s.user_id = auth.uid())
$$;
CREATE FUNCTION public.is_story_mentioned(_story_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.story_mentions m WHERE m.story_id = _story_id AND m.user_id = auth.uid())
$$;
REVOKE EXECUTE ON FUNCTION public.owns_story(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_story_mentioned(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owns_story(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_story_mentioned(uuid) TO authenticated, service_role;

ALTER POLICY "Active followed stories" ON public.stories USING (
  user_id = (select auth.uid())
  OR (
    expires_at > now()
    AND public.social_pair_allowed(user_id, (select auth.uid()))
    AND (
      user_id IN (select following_id from public.follows where follower_id = (select auth.uid()))
      OR public.is_story_mentioned(id)
    )
  )
);
ALTER POLICY "Publish own stories" ON public.stories WITH CHECK (
  user_id = (select auth.uid())
  AND split_part(image_path, '/', 1) = (select auth.uid())::text
  AND reshared_from IS NULL
  AND original_author_id IS NULL
);

CREATE POLICY "Read mentions of visible stories" ON public.story_mentions FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR EXISTS (select 1 from public.stories s where s.id = story_mentions.story_id));
CREATE POLICY "Authors mention players" ON public.story_mentions FOR INSERT TO authenticated
  WITH CHECK (
    public.owns_story(story_id)
    AND user_id <> (select auth.uid())
    AND public.social_pair_allowed((select auth.uid()), user_id)
  );
CREATE POLICY "Authors remove mentions" ON public.story_mentions FOR DELETE TO authenticated
  USING (public.owns_story(story_id));

CREATE FUNCTION public.guard_story_mention() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF (SELECT count(*) FROM public.story_mentions WHERE story_id = NEW.story_id) >= 10 THEN
    RAISE EXCEPTION 'Puedes mencionar como máximo a 10 jugadores por historia';
  END IF;
  NEW.created_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER enforce_story_mention_limit BEFORE INSERT ON public.story_mentions
  FOR EACH ROW EXECUTE FUNCTION public.guard_story_mention();

ALTER TABLE public.notifications DROP CONSTRAINT notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check CHECK (type IN (
  'follow','like','comment','match_tag','match_confirm','challenge','chat','workout_imported','workout_match_link','dm','story_mention'));

CREATE FUNCTION public.notify_story_mention() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE author uuid;
BEGIN
  SELECT user_id INTO author FROM public.stories WHERE id = NEW.story_id;
  IF author IS NOT NULL AND author <> NEW.user_id THEN
    INSERT INTO public.notifications(user_id, actor_id, type) VALUES (NEW.user_id, author, 'story_mention');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER notify_story_mention AFTER INSERT ON public.story_mentions
  FOR EACH ROW EXECUTE FUNCTION public.notify_story_mention();

CREATE FUNCTION public.reshare_story(_story_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); s public.stories; new_id uuid;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Inicia sesión'; END IF;
  SELECT * INTO s FROM public.stories WHERE id = _story_id AND expires_at > now();
  IF NOT FOUND THEN RAISE EXCEPTION 'Esta historia ya no está disponible'; END IF;
  IF s.user_id = me
     OR NOT EXISTS (SELECT 1 FROM public.story_mentions m WHERE m.story_id = _story_id AND m.user_id = me)
     OR NOT public.social_pair_allowed(s.user_id, me) THEN
    RAISE EXCEPTION 'Solo puedes resubir historias en las que te han mencionado';
  END IF;
  IF EXISTS (SELECT 1 FROM public.stories WHERE user_id = me AND reshared_from = _story_id) THEN
    RAISE EXCEPTION 'Ya has resubido esta historia';
  END IF;
  INSERT INTO public.stories(user_id, image_path, media_type, reshared_from, original_author_id)
  VALUES (me, s.image_path, s.media_type, s.id, coalesce(s.original_author_id, s.user_id))
  RETURNING id INTO new_id;
  RETURN new_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.reshare_story(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reshare_story(uuid) TO authenticated, service_role;