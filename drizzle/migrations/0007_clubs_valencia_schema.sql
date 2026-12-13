ALTER TABLE public.clubs
  ADD COLUMN IF NOT EXISTS municipality text,
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS lat double precision,
  ADD COLUMN IF NOT EXISTS lng double precision,
  ADD COLUMN IF NOT EXISTS source text,
  ADD COLUMN IF NOT EXISTS source_id text,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending')),
  ADD COLUMN IF NOT EXISTS proposed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS clubs_source_source_id_uidx
  ON public.clubs (source, source_id)
  WHERE source_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS clubs_municipality_idx
  ON public.clubs (municipality);

-- Keep imported clubs read-only; authenticated users can only propose pending clubs
DROP POLICY IF EXISTS "Authenticated users can create valid clubs" ON public.clubs;
CREATE POLICY "Authenticated users can propose pending clubs"
  ON public.clubs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (select auth.uid()) IS NOT NULL
    AND proposed_by = (select auth.uid())
    AND status = 'pending'
    AND (source IS NULL OR source = 'user')
    AND source_id IS NULL
    AND length(trim(name)) BETWEEN 2 AND 80
    AND (municipality IS NULL OR length(trim(municipality)) <= 80)
  );

DROP POLICY IF EXISTS "Readable clubs" ON public.clubs;
CREATE POLICY "Readable clubs"
  ON public.clubs
  FOR SELECT
  TO anon, authenticated
  USING (
    length(trim(name)) >= 2
    AND (
      status = 'approved'
      OR proposed_by = (select auth.uid())
    )
  );

CREATE OR REPLACE FUNCTION public.club_rankings_with_municipality()
RETURNS TABLE(club text, municipality text, username text, display_name text, wins bigint, played bigint, rank_position bigint)
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $function$
  WITH totals AS (
    SELECT
      m.club_name AS club,
      coalesce(c.municipality, c.city) AS municipality,
      p.username,
      p.display_name,
      count(*) FILTER (WHERE m.winner_team = mp.team) AS wins,
      count(*) AS played
    FROM public.matches m
    JOIN public.match_players mp ON mp.match_id = m.id
    JOIN public.profiles p ON p.id = mp.user_id
    LEFT JOIN public.clubs c ON c.id = m.club_id
    WHERE m.confirmation_status = 'confirmed'
      AND m.visibility = 'public'
      AND m.club_name IS NOT NULL
    GROUP BY m.club_name, coalesce(c.municipality, c.city), p.username, p.display_name
  ),
  ranked AS (
    SELECT *, row_number() OVER (PARTITION BY club ORDER BY wins DESC, played DESC, username) AS rank_position
    FROM totals
  )
  SELECT * FROM ranked WHERE rank_position <= 5 ORDER BY club, rank_position LIMIT 250
$function$;