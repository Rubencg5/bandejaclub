ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS image_path TEXT;

CREATE OR REPLACE FUNCTION public.soft_delete_dm_message(_message_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid UUID := auth.uid();
  _updated INTEGER;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión';
  END IF;

  UPDATE public.messages
  SET deleted_at = now(),
      body = '',
      image_path = NULL,
      story_image_path = NULL
  WHERE id = _message_id
    AND sender_id = _uid
    AND deleted_at IS NULL;

  GET DIAGNOSTICS _updated = ROW_COUNT;
  RETURN _updated > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.soft_delete_dm_message(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.soft_delete_dm_message(UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_or_create_dm_conversation(_other_user_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid UUID := auth.uid();
  _conv_id UUID;
  _is_mutual BOOLEAN;
  _lock_key TEXT;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión';
  END IF;
  IF NOT public.can_message_user(_uid, _other_user_id) THEN
    RAISE EXCEPTION 'No puedes escribir a este usuario';
  END IF;

  _lock_key := LEAST(_uid::text, _other_user_id::text) || ':' || GREATEST(_uid::text, _other_user_id::text);
  PERFORM pg_advisory_xact_lock(hashtext(_lock_key));

  SELECT cm1.conversation_id INTO _conv_id
  FROM public.conversation_members cm1
  JOIN public.conversation_members cm2 ON cm1.conversation_id = cm2.conversation_id
  WHERE cm1.user_id = _uid AND cm2.user_id = _other_user_id
  ORDER BY cm1.created_at ASC
  LIMIT 1;

  IF _conv_id IS NULL THEN
    _is_mutual := EXISTS (
      SELECT 1 FROM public.follows WHERE follower_id = _uid AND following_id = _other_user_id
    ) AND EXISTS (
      SELECT 1 FROM public.follows WHERE follower_id = _other_user_id AND following_id = _uid
    );

    INSERT INTO public.conversations DEFAULT VALUES RETURNING id INTO _conv_id;
    INSERT INTO public.conversation_members (conversation_id, user_id, request_status)
    VALUES
      (_conv_id, _uid, 'accepted'),
      (_conv_id, _other_user_id, CASE WHEN _is_mutual THEN 'accepted' ELSE 'pending' END);
  END IF;

  RETURN _conv_id;
END;
$$;

DROP POLICY IF EXISTS "Read accessible photos" ON storage.objects;
CREATE POLICY "Read accessible photos"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  (
    bucket_id = 'avatars'
    AND (
      owner_id = ((SELECT auth.uid())::text)
      OR (storage.foldername(name))[1] = ((SELECT auth.uid())::text)
      OR EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.avatar_url = objects.name
          AND NOT EXISTS (
            SELECT 1
            FROM public.blocks b
            WHERE (b.blocker_id = (SELECT auth.uid()) AND b.blocked_id = p.id)
               OR (b.blocked_id = (SELECT auth.uid()) AND b.blocker_id = p.id)
          )
      )
    )
  )
  OR (
    bucket_id = 'match-photos'
    AND (
      owner_id = ((SELECT auth.uid())::text)
      OR (storage.foldername(name))[1] = ((SELECT auth.uid())::text)
      OR EXISTS (
        SELECT 1
        FROM public.matches m
        WHERE m.photo_url = objects.name
          AND public.can_read_match(m.id)
      )
      OR EXISTS (
        SELECT 1
        FROM public.stories s
        WHERE s.image_path = objects.name
          AND s.expires_at > now()
      )
      OR EXISTS (
        SELECT 1
        FROM public.messages msg
        WHERE msg.image_path = objects.name
          AND public.is_conversation_member(msg.conversation_id, (SELECT auth.uid()))
      )
    )
  )
);