CREATE TABLE public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.conversation_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  muted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (conversation_id, user_id)
);

CREATE TABLE public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 2000),
  story_id UUID REFERENCES public.stories(id) ON DELETE SET NULL,
  story_image_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.message_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL CHECK (char_length(emoji) BETWEEN 1 AND 16),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (message_id, user_id, emoji)
);

CREATE INDEX conversation_members_user_idx ON public.conversation_members (user_id);
CREATE INDEX conversation_members_conv_idx ON public.conversation_members (conversation_id);
CREATE INDEX messages_conv_created_idx ON public.messages (conversation_id, created_at DESC);
CREATE INDEX message_reactions_msg_idx ON public.message_reactions (message_id);

GRANT SELECT ON public.conversations TO authenticated;
GRANT ALL ON public.conversations TO service_role;
GRANT SELECT, UPDATE ON public.conversation_members TO authenticated;
GRANT ALL ON public.conversation_members TO service_role;
GRANT SELECT, INSERT, DELETE ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
GRANT SELECT, INSERT, DELETE ON public.message_reactions TO authenticated;
GRANT ALL ON public.message_reactions TO service_role;

ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS message_id UUID REFERENCES public.messages(id) ON DELETE SET NULL;

ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN (
    'follow', 'like', 'comment', 'match_tag', 'match_confirm',
    'challenge', 'chat', 'workout_imported', 'workout_match_link', 'dm'
  ));

CREATE OR REPLACE FUNCTION public.can_message_user(_a UUID, _b UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _a IS NOT NULL
    AND _b IS NOT NULL
    AND _a <> _b
    AND public.social_pair_allowed(_a, _b)
    AND EXISTS (
      SELECT 1 FROM public.follows f
      WHERE (f.follower_id = _a AND f.following_id = _b)
         OR (f.follower_id = _b AND f.following_id = _a)
    )
$$;

CREATE OR REPLACE FUNCTION public.is_conversation_member(_conv_id UUID, _user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversation_members
    WHERE conversation_id = _conv_id AND user_id = _user_id
  )
$$;

CREATE OR REPLACE FUNCTION public.can_send_in_conversation(_conv_id UUID, _sender_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_conversation_member(_conv_id, _sender_id)
    AND EXISTS (
      SELECT 1 FROM public.conversation_members cm
      WHERE cm.conversation_id = _conv_id
        AND cm.user_id <> _sender_id
        AND public.can_message_user(_sender_id, cm.user_id)
    )
$$;

REVOKE EXECUTE ON FUNCTION public.can_message_user(UUID, UUID) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_message_user(UUID, UUID) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.is_conversation_member(UUID, UUID) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_conversation_member(UUID, UUID) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.can_send_in_conversation(UUID, UUID) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.can_send_in_conversation(UUID, UUID) TO authenticated, service_role;

ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_reactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members read own conversations"
  ON public.conversations FOR SELECT TO authenticated
  USING ((SELECT public.is_conversation_member(id, (SELECT auth.uid()))));

CREATE POLICY "Members read conversation members"
  ON public.conversation_members FOR SELECT TO authenticated
  USING ((SELECT public.is_conversation_member(conversation_id, (SELECT auth.uid()))));

CREATE POLICY "Users update own membership state"
  ON public.conversation_members FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Members read conversation messages"
  ON public.messages FOR SELECT TO authenticated
  USING ((SELECT public.is_conversation_member(conversation_id, (SELECT auth.uid()))));

CREATE POLICY "Allowed members send messages"
  ON public.messages FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = sender_id
    AND (SELECT public.can_send_in_conversation(conversation_id, (SELECT auth.uid())))
  );

CREATE POLICY "Senders delete own messages"
  ON public.messages FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = sender_id);

CREATE POLICY "Members read message reactions"
  ON public.message_reactions FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.id = message_id AND public.is_conversation_member(m.conversation_id, (SELECT auth.uid()))
    )
  );

CREATE POLICY "Members add message reactions"
  ON public.message_reactions FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.id = message_id AND public.can_send_in_conversation(m.conversation_id, (SELECT auth.uid()))
    )
  );

CREATE POLICY "Users remove own reactions"
  ON public.message_reactions FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.get_or_create_dm_conversation(_other_user_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid UUID := auth.uid();
  _conv_id UUID;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión';
  END IF;
  IF NOT public.can_message_user(_uid, _other_user_id) THEN
    RAISE EXCEPTION 'Solo puedes escribir a quien te sigue o a quien sigues, y sin bloqueos';
  END IF;

  SELECT cm1.conversation_id INTO _conv_id
  FROM public.conversation_members cm1
  JOIN public.conversation_members cm2 ON cm1.conversation_id = cm2.conversation_id
  WHERE cm1.user_id = _uid AND cm2.user_id = _other_user_id
  LIMIT 1;

  IF _conv_id IS NULL THEN
    INSERT INTO public.conversations DEFAULT VALUES RETURNING id INTO _conv_id;
    INSERT INTO public.conversation_members (conversation_id, user_id) VALUES (_conv_id, _uid), (_conv_id, _other_user_id);
  END IF;

  RETURN _conv_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_or_create_dm_conversation(UUID) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_or_create_dm_conversation(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.on_new_dm_message()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.conversations SET updated_at = now() WHERE id = NEW.conversation_id;

  INSERT INTO public.notifications (user_id, actor_id, type)
  SELECT cm.user_id, NEW.sender_id, 'dm'
  FROM public.conversation_members cm
  WHERE cm.conversation_id = NEW.conversation_id
    AND cm.user_id <> NEW.sender_id
    AND cm.muted = false;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_messages_after_insert
  AFTER INSERT ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.on_new_dm_message();
