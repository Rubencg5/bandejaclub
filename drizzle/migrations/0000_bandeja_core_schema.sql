-- 1. PROFILES
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  home_club TEXT,
  level NUMERIC(2,1) NOT NULL DEFAULT 3.5 CHECK (level >= 1.0 AND level <= 7.0),
  preferred_side TEXT NOT NULL DEFAULT 'drive' CHECK (preferred_side IN ('drive', 'reves')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT SELECT ON public.profiles TO anon;
GRANT ALL ON public.profiles TO service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Profiles are readable by everyone"
  ON public.profiles FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = id);

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK ((select auth.uid()) = id);

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  base_username TEXT;
  final_username TEXT;
  display_val TEXT;
BEGIN
  base_username := lower(regexp_replace(
    coalesce(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1), 'jugador'),
    '[^a-z0-9_]', '', 'g'
  ));
  IF length(base_username) < 3 THEN
    base_username := 'jugador';
  END IF;
  final_username := base_username;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE username = final_username) THEN
    final_username := base_username || '_' || substr(md5(NEW.id::text), 1, 4);
  END IF;
  display_val := coalesce(nullif(trim(NEW.raw_user_meta_data->>'display_name'), ''), initcap(base_username));

  INSERT INTO public.profiles (id, username, display_name)
  VALUES (NEW.id, final_username, display_val)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. CLUBS
CREATE TABLE public.clubs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  city TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.clubs TO authenticated;
GRANT SELECT ON public.clubs TO anon;
GRANT ALL ON public.clubs TO service_role;

ALTER TABLE public.clubs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Clubs are readable by everyone"
  ON public.clubs FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "Authenticated users can create clubs"
  ON public.clubs FOR INSERT TO authenticated
  WITH CHECK (true);

-- 3. FOLLOWS
CREATE TABLE public.follows (
  follower_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  following_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);

CREATE INDEX follows_following_id_idx ON public.follows (following_id);

GRANT SELECT, INSERT, DELETE ON public.follows TO authenticated;
GRANT SELECT ON public.follows TO anon;
GRANT ALL ON public.follows TO service_role;

ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Follows are readable by everyone"
  ON public.follows FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "Users can follow others"
  ON public.follows FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = follower_id);

CREATE POLICY "Users can unfollow"
  ON public.follows FOR DELETE TO authenticated
  USING ((select auth.uid()) = follower_id);

-- 4. BLOCKS
CREATE TABLE public.blocks (
  blocker_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

CREATE INDEX blocks_blocked_id_idx ON public.blocks (blocked_id);

GRANT SELECT, INSERT, DELETE ON public.blocks TO authenticated;
GRANT ALL ON public.blocks TO service_role;

ALTER TABLE public.blocks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own blocks"
  ON public.blocks FOR SELECT TO authenticated
  USING ((select auth.uid()) = blocker_id);

CREATE POLICY "Users can block others"
  ON public.blocks FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = blocker_id);

CREATE POLICY "Users can unblock others"
  ON public.blocks FOR DELETE TO authenticated
  USING ((select auth.uid()) = blocker_id);

-- 5. MATCHES
CREATE TABLE public.matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  club_id UUID REFERENCES public.clubs(id) ON DELETE SET NULL,
  club_name TEXT,
  played_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  duration_minutes INTEGER NOT NULL DEFAULT 90 CHECK (duration_minutes > 0 AND duration_minutes <= 600),
  sets JSONB NOT NULL DEFAULT '[]'::jsonb,
  winner_team TEXT CHECK (winner_team IN ('A', 'B', 'draw')),
  photo_url TEXT,
  note TEXT,
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'followers', 'private')),
  confirmation_status TEXT NOT NULL DEFAULT 'pending' CHECK (confirmation_status IN ('pending', 'confirmed', 'rejected')),
  confirmed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  invite_token TEXT UNIQUE NOT NULL DEFAULT encode(gen_random_bytes(8), 'hex'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX matches_creator_played_idx ON public.matches (creator_id, played_at DESC);
CREATE INDEX matches_club_id_idx ON public.matches (club_id);
CREATE INDEX matches_played_at_idx ON public.matches (played_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.matches TO authenticated;
GRANT SELECT ON public.matches TO anon;
GRANT ALL ON public.matches TO service_role;

ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;

-- 6. MATCH_PLAYERS
CREATE TABLE public.match_players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  guest_name TEXT,
  team TEXT NOT NULL CHECK (team IN ('A', 'B')),
  side TEXT CHECK (side IN ('drive', 'reves')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX match_players_match_id_idx ON public.match_players (match_id);
CREATE INDEX match_players_user_id_idx ON public.match_players (user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_players TO authenticated;
GRANT SELECT ON public.match_players TO anon;
GRANT ALL ON public.match_players TO service_role;

ALTER TABLE public.match_players ENABLE ROW LEVEL SECURITY;

-- Matches RLS (after match_players exists)
CREATE POLICY "Public matches are readable by anon"
  ON public.matches FOR SELECT TO anon
  USING (visibility = 'public');

CREATE POLICY "Visible matches are readable by authenticated"
  ON public.matches FOR SELECT TO authenticated
  USING (
    creator_id = (select auth.uid())
    OR id IN (SELECT match_id FROM public.match_players WHERE user_id = (select auth.uid()))
    OR (
      NOT EXISTS (
        SELECT 1 FROM public.blocks
        WHERE blocker_id = (select auth.uid()) AND blocked_id = matches.creator_id
      )
      AND (
        visibility = 'public'
        OR (
          visibility = 'followers'
          AND EXISTS (
            SELECT 1 FROM public.follows
            WHERE follower_id = (select auth.uid()) AND following_id = matches.creator_id
          )
        )
      )
    )
  );

CREATE POLICY "Users can insert own matches"
  ON public.matches FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = creator_id);

CREATE POLICY "Creators or rival players can update matches"
  ON public.matches FOR UPDATE TO authenticated
  USING (
    (select auth.uid()) = creator_id
    OR id IN (
      SELECT match_id FROM public.match_players
      WHERE user_id = (select auth.uid()) AND team = 'B'
    )
  )
  WITH CHECK (
    (select auth.uid()) = creator_id
    OR id IN (
      SELECT match_id FROM public.match_players
      WHERE user_id = (select auth.uid()) AND team = 'B'
    )
  );

CREATE POLICY "Creators can delete own matches"
  ON public.matches FOR DELETE TO authenticated
  USING ((select auth.uid()) = creator_id);

-- Match players RLS
CREATE POLICY "Match players readable when match is readable"
  ON public.match_players FOR SELECT TO anon, authenticated
  USING (
    EXISTS (SELECT 1 FROM public.matches m WHERE m.id = match_players.match_id)
  );

CREATE POLICY "Match creator can manage match players"
  ON public.match_players FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.matches m WHERE m.id = match_players.match_id AND m.creator_id = (select auth.uid()))
  );

CREATE POLICY "Match creator can update match players"
  ON public.match_players FOR UPDATE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.matches m WHERE m.id = match_players.match_id AND m.creator_id = (select auth.uid()))
  );

CREATE POLICY "Match creator can delete match players"
  ON public.match_players FOR DELETE TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.matches m WHERE m.id = match_players.match_id AND m.creator_id = (select auth.uid()))
  );

-- 7. LIKES
CREATE TABLE public.likes (
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (match_id, user_id)
);

CREATE INDEX likes_user_id_idx ON public.likes (user_id);

GRANT SELECT, INSERT, DELETE ON public.likes TO authenticated;
GRANT SELECT ON public.likes TO anon;
GRANT ALL ON public.likes TO service_role;

ALTER TABLE public.likes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Likes are readable"
  ON public.likes FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "Users can like matches"
  ON public.likes FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users can unlike matches"
  ON public.likes FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- 8. COMMENTS
CREATE TABLE public.comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (length(trim(body)) > 0 AND length(body) <= 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX comments_match_id_idx ON public.comments (match_id, created_at ASC);
CREATE INDEX comments_user_id_idx ON public.comments (user_id);

GRANT SELECT, INSERT, DELETE ON public.comments TO authenticated;
GRANT SELECT ON public.comments TO anon;
GRANT ALL ON public.comments TO service_role;

ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Comments are readable"
  ON public.comments FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "Users can post comments"
  ON public.comments FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users can delete own comments"
  ON public.comments FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- 9. REPORTS
CREATE TABLE public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_comment_id UUID REFERENCES public.comments(id) ON DELETE CASCADE,
  target_match_id UUID REFERENCES public.matches(id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX reports_reporter_id_idx ON public.reports (reporter_id);

GRANT SELECT, INSERT ON public.reports TO authenticated;
GRANT ALL ON public.reports TO service_role;

ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own reports"
  ON public.reports FOR SELECT TO authenticated
  USING ((select auth.uid()) = reporter_id);

CREATE POLICY "Users can create reports"
  ON public.reports FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = reporter_id);

-- 10. NOTIFICATIONS
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('like', 'comment', 'follow', 'match_confirmed', 'match_rejected', 'match_claimed')),
  match_id UUID REFERENCES public.matches(id) ON DELETE CASCADE,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX notifications_user_created_idx ON public.notifications (user_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own notifications"
  ON public.notifications FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE POLICY "Authenticated users can send notifications"
  ON public.notifications FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = actor_id);

CREATE POLICY "Users can mark own notifications read"
  ON public.notifications FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

-- 11. CLAIM MATCH BY INVITE TOKEN
CREATE OR REPLACE FUNCTION public.claim_match_slot(_token TEXT, _slot_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_match_id UUID;
  v_creator_id UUID;
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT id, creator_id INTO v_match_id, v_creator_id
  FROM public.matches
  WHERE invite_token = _token;

  IF v_match_id IS NULL THEN
    RETURN FALSE;
  END IF;

  IF EXISTS (SELECT 1 FROM public.match_players WHERE match_id = v_match_id AND user_id = v_uid) THEN
    RETURN TRUE;
  END IF;

  UPDATE public.match_players
  SET user_id = v_uid, guest_name = NULL
  WHERE id = _slot_id AND match_id = v_match_id AND user_id IS NULL;

  IF FOUND AND v_creator_id <> v_uid THEN
    INSERT INTO public.notifications (user_id, actor_id, type, match_id)
    VALUES (v_creator_id, v_uid, 'match_claimed', v_match_id);
  END IF;

  RETURN FOUND;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.claim_match_slot(TEXT, UUID) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.claim_match_slot(TEXT, UUID) TO authenticated, service_role;

-- 12. STORAGE POLICIES
CREATE POLICY "Public read avatars and match photos"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id IN ('avatars', 'match-photos'));

CREATE POLICY "Authenticated upload avatars and match photos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id IN ('avatars', 'match-photos') AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY "Users update own storage objects"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id IN ('avatars', 'match-photos') AND (storage.foldername(name))[1] = (select auth.uid())::text);

CREATE POLICY "Users delete own storage objects"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id IN ('avatars', 'match-photos') AND (storage.foldername(name))[1] = (select auth.uid())::text);
