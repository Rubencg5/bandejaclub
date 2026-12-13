CREATE TABLE public.ai_background_generations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  style TEXT NOT NULL DEFAULT 'atardecer',
  image_path TEXT,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX ai_background_generations_user_day_idx
  ON public.ai_background_generations (user_id, created_at DESC);

GRANT SELECT, UPDATE ON public.ai_background_generations TO authenticated;
GRANT ALL ON public.ai_background_generations TO service_role;

ALTER TABLE public.ai_background_generations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own ai backgrounds"
  ON public.ai_background_generations
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id AND deleted_at IS NULL);

CREATE POLICY "Users soft-delete own ai backgrounds"
  ON public.ai_background_generations
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
