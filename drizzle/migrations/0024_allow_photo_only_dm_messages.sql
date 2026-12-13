ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_body_check;
ALTER TABLE public.messages
  ADD CONSTRAINT messages_body_check CHECK (
    deleted_at IS NOT NULL
    OR image_path IS NOT NULL
    OR story_image_path IS NOT NULL
    OR (char_length(trim(both from body)) >= 1 AND char_length(trim(both from body)) <= 2000)
  );