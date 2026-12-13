CREATE TABLE IF NOT EXISTS public.rackets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand text NOT NULL,
  model text NOT NULL,
  year integer,
  shape text NOT NULL CHECK (shape IN ('redonda', 'lagrima', 'diamante')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (brand, model, year)
);

GRANT SELECT ON public.rackets TO anon, authenticated;
GRANT ALL ON public.rackets TO service_role;

ALTER TABLE public.rackets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Readable racket catalog"
  ON public.rackets
  FOR SELECT
  TO anon, authenticated
  USING (length(trim(brand)) >= 2);

INSERT INTO public.rackets (brand, model, year, shape) VALUES
  ('Bullpadel', 'Vertex 04', 2024, 'diamante'),
  ('Bullpadel', 'Hack 03', 2024, 'diamante'),
  ('Bullpadel', 'Neuron', 2024, 'lagrima'),
  ('Bullpadel', 'Flow Woman', 2024, 'diamante'),
  ('Bullpadel', 'Ionic Control', 2024, 'redonda'),
  ('Nox', 'AT10 Luxury Genius 18K', 2024, 'lagrima'),
  ('Nox', 'AT10 Luxury Genius 12K', 2024, 'lagrima'),
  ('Nox', 'ML10 Pro Cup', 2024, 'redonda'),
  ('Nox', 'TL10 Future', 2024, 'lagrima'),
  ('Adidas', 'Metalbone 3.3', 2024, 'diamante'),
  ('Adidas', 'Metalbone CTRL 3.3', 2024, 'redonda'),
  ('Adidas', 'Adipower Multiweight CTRL 3.3', 2024, 'redonda'),
  ('Adidas', 'Cross It Light', 2024, 'redonda'),
  ('Head', 'Extreme Pro', 2024, 'diamante'),
  ('Head', 'Speed Pro', 2024, 'lagrima'),
  ('Head', 'Gravity Pro', 2024, 'redonda'),
  ('Head', 'Radical Motion', 2024, 'lagrima'),
  ('Babolat', 'Technical Viper', 2024, 'diamante'),
  ('Babolat', 'Air Viper', 2024, 'lagrima'),
  ('Babolat', 'Counter Viper', 2024, 'redonda'),
  ('Babolat', 'Technical Veron', 2024, 'diamante'),
  ('Siux', 'Electra ST3 Stupa Pro', 2024, 'lagrima'),
  ('Siux', 'Diablo Revolution Pro 3', 2024, 'lagrima'),
  ('Siux', 'Fenix Pro 4', 2024, 'diamante'),
  ('StarVie', 'Triton Pro', 2024, 'lagrima'),
  ('StarVie', 'Metheora Dual', 2024, 'redonda'),
  ('StarVie', 'Astrum', 2024, 'redonda'),
  ('Vibor-A', 'King Cobra', 2024, 'diamante'),
  ('Vibor-A', 'Yarara', 2024, 'lagrima'),
  ('Vibor-A', 'Black Mamba', 2024, 'lagrima'),
  ('Black Crown', 'Piton', 2024, 'redonda'),
  ('Black Crown', 'Piton 12', 2024, 'redonda'),
  ('Black Crown', 'Hurricane Pro', 2024, 'redonda'),
  ('Wilson', 'Bela Pro V2.5', 2024, 'diamante'),
  ('Wilson', 'Blade Pro V2', 2024, 'lagrima'),
  ('Wilson', 'Ultra Pro V2', 2024, 'diamante')
ON CONFLICT (brand, model, year) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.user_rackets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  racket_id uuid REFERENCES public.rackets(id) ON DELETE SET NULL,
  custom_brand text,
  custom_model text,
  custom_shape text CHECK (custom_shape IS NULL OR custom_shape IN ('redonda', 'lagrima', 'diamante')),
  nickname text,
  is_current boolean NOT NULL DEFAULT false,
  retired_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS user_rackets_user_id_idx
  ON public.user_rackets (user_id, is_current DESC, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_rackets TO authenticated;
GRANT ALL ON public.user_rackets TO service_role;

ALTER TABLE public.user_rackets ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS user_racket_id uuid REFERENCES public.user_rackets(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS racket_label text;

CREATE INDEX IF NOT EXISTS matches_user_racket_id_idx
  ON public.matches (user_racket_id)
  WHERE user_racket_id IS NOT NULL;

CREATE POLICY "Users read own rackets or rackets in visible matches"
  ON public.user_rackets
  FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) = user_id
    OR EXISTS (
      SELECT 1
      FROM public.matches m
      WHERE m.user_racket_id = user_rackets.id
        AND public.can_read_match(m.id)
    )
  );

CREATE POLICY "Users insert own rackets"
  ON public.user_rackets
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users update own rackets"
  ON public.user_rackets
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Users delete own rackets"
  ON public.user_rackets
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.save_match(_id uuid, _details jsonb, _players jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  mid uuid;
  uid uuid := auth.uid();
  wins_a int := 0;
  wins_b int := 0;
  s jsonb;
  p jsonb;
  a int;
  b int;
  wt text;
  v_racket_id uuid := nullif(_details->>'user_racket_id', '')::uuid;
  v_racket_label text := nullif(trim(_details->>'racket_label'), '');
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF v_racket_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.user_rackets ur WHERE ur.id = v_racket_id AND ur.user_id = uid
  ) THEN
    RAISE EXCEPTION 'Invalid racket selection';
  END IF;
  IF jsonb_array_length(_details->'sets') NOT BETWEEN 1 AND 3 THEN RAISE EXCEPTION 'Supply 1 to 3 sets'; END IF;
  FOR s IN SELECT * FROM jsonb_array_elements(_details->'sets') LOOP
    a := (s->>'a')::int;
    b := (s->>'b')::int;
    IF NOT ((a = 6 AND b BETWEEN 0 AND 4) OR (b = 6 AND a BETWEEN 0 AND 4) OR (a = 7 AND b IN (5, 6)) OR (b = 7 AND a IN (5, 6))) THEN
      RAISE EXCEPTION 'Invalid completed set';
    END IF;
    IF a > b THEN wins_a := wins_a + 1; ELSE wins_b := wins_b + 1; END IF;
  END LOOP;
  wt := CASE WHEN wins_a > wins_b THEN 'A' WHEN wins_b > wins_a THEN 'B' ELSE 'draw' END;
  IF jsonb_array_length(_players) <> 4
    OR (SELECT count(*) FROM jsonb_array_elements(_players) x WHERE x->>'team' = 'A') <> 2
    OR (SELECT count(*) FROM jsonb_array_elements(_players) x WHERE x->>'team' = 'B') <> 2 THEN
    RAISE EXCEPTION 'Four players required';
  END IF;
  IF (SELECT count(*) FROM jsonb_array_elements(_players) x WHERE x->>'user_id' = uid::text AND x->>'team' = 'A') <> 1 THEN
    RAISE EXCEPTION 'Creator must be in team A';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(_players) x WHERE nullif(x->>'user_id', '') IS NULL AND nullif(trim(x->>'guest_name'), '') IS NULL) THEN
    RAISE EXCEPTION 'Players need a name';
  END IF;
  IF (SELECT count(*) FROM jsonb_array_elements(_players) x WHERE nullif(x->>'user_id', '') IS NOT NULL)
    <> (SELECT count(DISTINCT x->>'user_id') FROM jsonb_array_elements(_players) x WHERE nullif(x->>'user_id', '') IS NOT NULL) THEN
    RAISE EXCEPTION 'Duplicate player';
  END IF;
  IF _id IS NOT NULL THEN
    IF NOT public.owns_match(_id) THEN RAISE EXCEPTION 'Only the creator can edit'; END IF;
    UPDATE public.matches
    SET club_id = nullif(_details->>'club_id', '')::uuid,
        club_name = nullif(trim(_details->>'club_name'), ''),
        played_at = (_details->>'played_at')::timestamptz,
        duration_minutes = (_details->>'duration_minutes')::int,
        sets = _details->'sets',
        winner_team = wt,
        visibility = _details->>'visibility',
        note = nullif(trim(_details->>'note'), ''),
        photo_url = coalesce(nullif(_details->>'photo_url', ''), photo_url),
        user_racket_id = v_racket_id,
        racket_label = v_racket_label,
        confirmation_status = 'pending',
        confirmed_by = NULL,
        updated_at = now()
    WHERE id = _id
    RETURNING id INTO mid;
    DELETE FROM public.match_players WHERE match_id = mid;
  ELSE
    INSERT INTO public.matches(
      creator_id, club_id, club_name, played_at, duration_minutes, sets, winner_team,
      visibility, note, photo_url, user_racket_id, racket_label
    )
    VALUES (
      uid,
      nullif(_details->>'club_id', '')::uuid,
      nullif(trim(_details->>'club_name'), ''),
      (_details->>'played_at')::timestamptz,
      (_details->>'duration_minutes')::int,
      _details->'sets',
      wt,
      _details->>'visibility',
      nullif(trim(_details->>'note'), ''),
      nullif(_details->>'photo_url', ''),
      v_racket_id,
      v_racket_label
    )
    RETURNING id INTO mid;
  END IF;
  FOR p IN SELECT * FROM jsonb_array_elements(_players) LOOP
    INSERT INTO public.match_players(match_id, user_id, guest_name, team, side)
    VALUES (mid, nullif(p->>'user_id', '')::uuid, nullif(trim(p->>'guest_name'), ''), p->>'team', nullif(p->>'side', ''));
  END LOOP;
  RETURN mid;
END $function$;