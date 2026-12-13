ALTER TABLE public.workouts
  ADD COLUMN IF NOT EXISTS distance_meters integer,
  ADD COLUMN IF NOT EXISTS avg_speed_mps double precision,
  ADD COLUMN IF NOT EXISTS max_speed_mps double precision;

ALTER TABLE public.workouts
  ADD CONSTRAINT workouts_distance_nonnegative CHECK (distance_meters IS NULL OR distance_meters >= 0),
  ADD CONSTRAINT workouts_avg_speed_nonnegative CHECK (avg_speed_mps IS NULL OR avg_speed_mps >= 0),
  ADD CONSTRAINT workouts_max_speed_nonnegative CHECK (max_speed_mps IS NULL OR max_speed_mps >= 0);