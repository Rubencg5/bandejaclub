ALTER TABLE public.conversation_members
ADD COLUMN IF NOT EXISTS request_status text NOT NULL DEFAULT 'accepted';

ALTER TABLE public.conversation_members
DROP CONSTRAINT IF EXISTS conversation_members_request_status_check;

ALTER TABLE public.conversation_members
ADD CONSTRAINT conversation_members_request_status_check
CHECK (request_status IN ('accepted', 'pending', 'declined'));

GRANT SELECT (request_status), UPDATE (request_status) ON public.conversation_members TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.can_message_user(_a uuid, _b uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT _a IS NOT NULL
    AND _b IS NOT NULL
    AND _a <> _b
    AND public.social_pair_allowed(_a, _b)
$function$;

CREATE OR REPLACE FUNCTION public.can_send_in_conversation(_conv_id uuid, _sender_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT public.is_conversation_member(_conv_id, _sender_id)
    AND EXISTS (
      SELECT 1 FROM public.conversation_members cm
      WHERE cm.conversation_id = _conv_id
        AND cm.user_id <> _sender_id
        AND cm.request_status <> 'declined'
        AND public.can_message_user(_sender_id, cm.user_id)
    )
$function$;

CREATE OR REPLACE FUNCTION public.get_or_create_dm_conversation(_other_user_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _uid UUID := auth.uid();
  _conv_id UUID;
  _is_mutual BOOLEAN;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión';
  END IF;
  IF NOT public.can_message_user(_uid, _other_user_id) THEN
    RAISE EXCEPTION 'No puedes escribir a este usuario';
  END IF;

  SELECT cm1.conversation_id INTO _conv_id
  FROM public.conversation_members cm1
  JOIN public.conversation_members cm2 ON cm1.conversation_id = cm2.conversation_id
  WHERE cm1.user_id = _uid AND cm2.user_id = _other_user_id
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
$function$;

CREATE OR REPLACE FUNCTION public.respond_dm_request(_conv_id uuid, _decision text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _uid UUID := auth.uid();
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión';
  END IF;
  IF _decision NOT IN ('accepted', 'declined') THEN
    RAISE EXCEPTION 'Decisión no válida';
  END IF;

  UPDATE public.conversation_members
  SET request_status = _decision
  WHERE conversation_id = _conv_id
    AND user_id = _uid;

  RETURN FOUND;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.respond_dm_request(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.respond_dm_request(uuid, text) TO authenticated, service_role;