CREATE TABLE public.groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 80),
  description TEXT CHECK (description IS NULL OR char_length(description) <= 300),
  creator_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  invite_code TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(8), 'hex'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.group_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('creator', 'member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (group_id, user_id)
);

CREATE INDEX group_members_group_id_idx ON public.group_members (group_id);
CREATE INDEX group_members_user_id_idx ON public.group_members (user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.groups TO authenticated;
GRANT ALL ON public.groups TO service_role;
GRANT SELECT, INSERT, DELETE ON public.group_members TO authenticated;
GRANT ALL ON public.group_members TO service_role;

CREATE OR REPLACE FUNCTION public.is_group_member(_group_id UUID, _user_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = _group_id AND user_id = _user_id
  )
$$;

REVOKE EXECUTE ON FUNCTION public.is_group_member(UUID, UUID) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_group_member(UUID, UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.add_creator_to_group_members()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.group_members (group_id, user_id, role)
  VALUES (NEW.id, NEW.creator_id, 'creator')
  ON CONFLICT (group_id, user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_groups_add_creator
  AFTER INSERT ON public.groups
  FOR EACH ROW
  EXECUTE FUNCTION public.add_creator_to_group_members();

ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members read own groups"
  ON public.groups FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = creator_id OR (SELECT public.is_group_member(id, (SELECT auth.uid()))));

CREATE POLICY "Authenticated users create groups"
  ON public.groups FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = creator_id);

CREATE POLICY "Creators update own groups"
  ON public.groups FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = creator_id)
  WITH CHECK ((SELECT auth.uid()) = creator_id);

CREATE POLICY "Creators delete own groups"
  ON public.groups FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = creator_id);

CREATE POLICY "Members read group members"
  ON public.group_members FOR SELECT TO authenticated
  USING ((SELECT public.is_group_member(group_id, (SELECT auth.uid()))));

CREATE POLICY "Creators add group members"
  ON public.group_members FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.groups g
      WHERE g.id = group_id AND g.creator_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Members leave or creators kick"
  ON public.group_members FOR DELETE TO authenticated
  USING (
    (SELECT auth.uid()) = user_id
    OR EXISTS (
      SELECT 1 FROM public.groups g
      WHERE g.id = group_id AND g.creator_id = (SELECT auth.uid())
    )
  );

CREATE OR REPLACE FUNCTION public.join_group_by_invite(_code TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid UUID := auth.uid();
  _gid UUID;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión';
  END IF;
  SELECT id INTO _gid FROM public.groups WHERE invite_code = trim(_code);
  IF _gid IS NULL THEN
    RAISE EXCEPTION 'Enlace de invitación no válido';
  END IF;
  INSERT INTO public.group_members (group_id, user_id, role)
  VALUES (_gid, _uid, 'member')
  ON CONFLICT (group_id, user_id) DO NOTHING;
  RETURN _gid;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.join_group_by_invite(TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.join_group_by_invite(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.add_group_member_by_username(_group_id UUID, _username TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid UUID := auth.uid();
  _target UUID;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.groups WHERE id = _group_id AND creator_id = _uid) THEN
    RAISE EXCEPTION 'Solo el creador puede añadir miembros';
  END IF;
  SELECT id INTO _target FROM public.profiles WHERE lower(username) = lower(trim(leading '@' from trim(_username)));
  IF _target IS NULL THEN
    RAISE EXCEPTION 'No encontramos a ese jugador';
  END IF;
  IF NOT public.social_pair_allowed(_uid, _target) THEN
    RAISE EXCEPTION 'No puedes añadir a este jugador';
  END IF;
  INSERT INTO public.group_members (group_id, user_id, role)
  VALUES (_group_id, _target, 'member')
  ON CONFLICT (group_id, user_id) DO NOTHING;
  RETURN _target;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.add_group_member_by_username(UUID, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.add_group_member_by_username(UUID, TEXT) TO authenticated;
