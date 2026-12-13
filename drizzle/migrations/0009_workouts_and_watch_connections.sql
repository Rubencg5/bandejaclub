CREATE INDEX IF NOT EXISTS user_rackets_racket_id_idx
  ON public.user_rackets (racket_id);

CREATE TABLE IF NOT EXISTS public.watch_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('strava', 'garmin', 'apple_health', 'health_connect')),
  external_athlete_id text,
  access_token text NOT NULL,
  refresh_token text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, source)
);

CREATE INDEX IF NOT EXISTS watch_connections_external_athlete_idx
  ON public.watch_connections (source, external_athlete_id)
  WHERE external_athlete_id IS NOT NULL;

GRANT ALL ON public.watch_connections TO service_role;
ALTER TABLE public.watch_connections ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.workouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('strava', 'garmin', 'apple_health', 'health_connect')),
  external_id text NOT NULL,
  started_at timestamptz NOT NULL,
  duration_minutes integer NOT NULL,
  calories integer,
  avg_hr integer,
  max_hr integer,
  raw_sport_type text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, external_id)
);

CREATE INDEX IF NOT EXISTS workouts_user_started_idx
  ON public.workouts (user_id, started_at DESC);

GRANT SELECT, DELETE ON public.workouts TO authenticated;
GRANT ALL ON public.workouts TO service_role;

ALTER TABLE public.workouts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS workout_id uuid REFERENCES public.workouts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS matches_workout_id_idx
  ON public.matches (workout_id)
  WHERE workout_id IS NOT NULL;

CREATE POLICY "Users read own workouts or workouts in visible matches"
  ON public.workouts
  FOR SELECT
  TO authenticated
  USING (
    (select auth.uid()) = user_id
    OR EXISTS (
      SELECT 1
      FROM public.matches m
      WHERE m.workout_id = workouts.id
        AND public.can_read_match(m.id)
    )
  );

CREATE POLICY "Users delete own workouts"
  ON public.workouts
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);