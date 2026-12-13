-- 1. Tighten public.follows SELECT policy
DROP POLICY IF EXISTS "Follows are readable by everyone" ON public.follows;
REVOKE SELECT ON public.follows FROM anon;

CREATE POLICY "Authenticated users can read non-blocked follows"
  ON public.follows
  FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) = follower_id
    OR (select auth.uid()) = following_id
    OR NOT EXISTS (
      SELECT 1
      FROM public.blocks b
      WHERE (b.blocker_id = (select auth.uid()) AND b.blocked_id IN (follows.follower_id, follows.following_id))
         OR (b.blocked_id = (select auth.uid()) AND b.blocker_id IN (follows.follower_id, follows.following_id))
    )
  );

-- 2. Tighten public.profiles SELECT policy
DROP POLICY IF EXISTS "Profiles are readable by everyone" ON public.profiles;

CREATE POLICY "Authenticated users can read non-blocked profiles"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) = id
    OR NOT EXISTS (
      SELECT 1
      FROM public.blocks b
      WHERE (b.blocker_id = (select auth.uid()) AND b.blocked_id = profiles.id)
         OR (b.blocked_id = (select auth.uid()) AND b.blocker_id = profiles.id)
    )
  );

CREATE POLICY "Anon can read profiles with public matches"
  ON public.profiles
  FOR SELECT
  TO anon
  USING (
    EXISTS (
      SELECT 1
      FROM public.matches m
      WHERE m.visibility = 'public'
        AND (
          m.creator_id = profiles.id
          OR EXISTS (
            SELECT 1
            FROM public.match_players mp
            WHERE mp.match_id = m.id
              AND mp.user_id = profiles.id
          )
        )
    )
  );

-- 3. Tighten public.clubs INSERT and SELECT policies
DROP POLICY IF EXISTS "Authenticated users can create clubs" ON public.clubs;
DROP POLICY IF EXISTS "Clubs are readable by everyone" ON public.clubs;

CREATE POLICY "Authenticated users can create valid clubs"
  ON public.clubs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select auth.uid()) IS NOT NULL
    AND length(trim(name)) BETWEEN 2 AND 80
    AND (city IS NULL OR length(trim(city)) <= 80)
  );

CREATE POLICY "Readable clubs"
  ON public.clubs
  FOR SELECT
  TO anon, authenticated
  USING (length(trim(name)) >= 2);

-- 4. Tighten storage.objects SELECT policy for avatars and match-photos
DROP POLICY IF EXISTS "Read accessible photos" ON storage.objects;

CREATE POLICY "Read accessible photos"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    (
      bucket_id = 'avatars'
      AND (
        owner_id = (select auth.uid())::text
        OR (storage.foldername(name))[1] = (select auth.uid())::text
        OR EXISTS (
          SELECT 1
          FROM public.profiles p
          WHERE p.avatar_url = objects.name
            AND NOT EXISTS (
              SELECT 1
              FROM public.blocks b
              WHERE (b.blocker_id = (select auth.uid()) AND b.blocked_id = p.id)
                 OR (b.blocked_id = (select auth.uid()) AND b.blocker_id = p.id)
            )
        )
      )
    )
    OR (
      bucket_id = 'match-photos'
      AND (
        owner_id = (select auth.uid())::text
        OR (storage.foldername(name))[1] = (select auth.uid())::text
        OR EXISTS (
          SELECT 1
          FROM public.matches m
          WHERE m.photo_url = objects.name
            AND public.can_read_match(m.id)
        )
      )
    )
  );