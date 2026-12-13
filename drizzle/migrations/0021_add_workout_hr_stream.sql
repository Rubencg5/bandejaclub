ALTER TABLE public.workouts
ADD COLUMN IF NOT EXISTS hr_stream jsonb;

GRANT SELECT (hr_stream) ON public.workouts TO authenticated, service_role;