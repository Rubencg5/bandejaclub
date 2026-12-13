CREATE TABLE public.tournaments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 3 AND 80),
  club_name text CHECK (club_name IS NULL OR char_length(club_name) <= 80),
  starts_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','finished')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tournaments_host_idx ON public.tournaments (host_id);
CREATE INDEX tournaments_starts_idx ON public.tournaments (starts_at DESC);
GRANT SELECT, INSERT, UPDATE ON public.tournaments TO authenticated;
GRANT ALL ON public.tournaments TO service_role;
ALTER TABLE public.tournaments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read tournaments" ON public.tournaments FOR SELECT TO authenticated USING (true);
CREATE POLICY "Host creates tournament" ON public.tournaments FOR INSERT TO authenticated
  WITH CHECK (host_id = (select auth.uid()) AND status = 'open');
CREATE POLICY "Host updates tournament" ON public.tournaments FOR UPDATE TO authenticated
  USING (host_id = (select auth.uid())) WITH CHECK (host_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.is_tournament_host(_tournament_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.tournaments t WHERE t.id = _tournament_id AND t.host_id = auth.uid());
$$;
REVOKE EXECUTE ON FUNCTION public.is_tournament_host(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_tournament_host(uuid) TO authenticated, service_role;

CREATE TABLE public.tournament_players (
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tournament_id, user_id)
);
CREATE INDEX tournament_players_user_idx ON public.tournament_players (user_id);
GRANT SELECT, INSERT, DELETE ON public.tournament_players TO authenticated;
GRANT ALL ON public.tournament_players TO service_role;
ALTER TABLE public.tournament_players ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read tournament players" ON public.tournament_players FOR SELECT TO authenticated USING (true);
CREATE POLICY "Host adds players" ON public.tournament_players FOR INSERT TO authenticated
  WITH CHECK ((select public.is_tournament_host(tournament_id)) AND user_id <> (select auth.uid()));
CREATE POLICY "Host removes players" ON public.tournament_players FOR DELETE TO authenticated
  USING (tournament_id IN (SELECT id FROM public.tournaments WHERE host_id = (select auth.uid())));

CREATE TABLE public.tournament_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  round_label text CHECK (round_label IS NULL OR char_length(round_label) <= 40),
  a1 uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  a2 uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  b1 uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  b2 uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  scheduled_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','finished','cancelled')),
  winner_team text CHECK (winner_team IN ('A','B')),
  score text CHECK (score IS NULL OR char_length(score) <= 40),
  certified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tournament_matches_tournament_idx ON public.tournament_matches (tournament_id, scheduled_at);
CREATE INDEX tournament_matches_a1_idx ON public.tournament_matches (a1);
CREATE INDEX tournament_matches_a2_idx ON public.tournament_matches (a2);
CREATE INDEX tournament_matches_b1_idx ON public.tournament_matches (b1);
CREATE INDEX tournament_matches_b2_idx ON public.tournament_matches (b2);
GRANT SELECT ON public.tournament_matches TO authenticated;
GRANT ALL ON public.tournament_matches TO service_role;
ALTER TABLE public.tournament_matches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read tournament matches" ON public.tournament_matches FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.guard_tournament_player_removal()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.tournament_matches m
             WHERE m.tournament_id = OLD.tournament_id
               AND OLD.user_id IN (m.a1, m.a2, m.b1, m.b2)) THEN
    RAISE EXCEPTION 'Ese jugador ya tiene partidos en el torneo';
  END IF;
  RETURN OLD;
END $$;
CREATE TRIGGER tournament_player_removal_guard BEFORE DELETE ON public.tournament_players
  FOR EACH ROW EXECUTE FUNCTION public.guard_tournament_player_removal();

CREATE TABLE public.token_wallets (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  balance integer NOT NULL DEFAULT 1000 CHECK (balance >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.token_wallets TO authenticated;
GRANT ALL ON public.token_wallets TO service_role;
ALTER TABLE public.token_wallets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read own wallet" ON public.token_wallets FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));

INSERT INTO public.token_wallets (user_id) SELECT id FROM public.profiles ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.create_token_wallet()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.token_wallets (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
CREATE TRIGGER profiles_create_token_wallet AFTER INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.create_token_wallet();

CREATE TABLE public.bets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.tournament_matches(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  team text NOT NULL CHECK (team IN ('A','B')),
  amount integer NOT NULL CHECK (amount > 0),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','won','lost','refunded')),
  payout integer NOT NULL DEFAULT 0 CHECK (payout >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz,
  UNIQUE (match_id, user_id)
);
CREATE INDEX bets_user_idx ON public.bets (user_id, created_at DESC);
GRANT SELECT ON public.bets TO authenticated;
GRANT ALL ON public.bets TO service_role;
ALTER TABLE public.bets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Players read own bets" ON public.bets FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.create_tournament_match(
  _tournament_id uuid, _a1 uuid, _a2 uuid, _b1 uuid, _b2 uuid, _scheduled_at timestamptz, _round text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _t public.tournaments; _id uuid;
BEGIN
  SELECT * INTO _t FROM public.tournaments WHERE id = _tournament_id;
  IF _t.id IS NULL OR auth.uid() IS NULL OR _t.host_id <> auth.uid() THEN
    RAISE EXCEPTION 'Solo el anfitrión puede crear partidos';
  END IF;
  IF _t.status <> 'open' THEN RAISE EXCEPTION 'El torneo está cerrado'; END IF;
  IF _scheduled_at IS NULL OR _scheduled_at <= now() THEN
    RAISE EXCEPTION 'El partido tiene que ser en el futuro';
  END IF;
  IF (SELECT count(DISTINCT x) FROM unnest(ARRAY[_a1,_a2,_b1,_b2]) x) <> 4 THEN
    RAISE EXCEPTION 'Hacen falta cuatro jugadores distintos';
  END IF;
  IF (SELECT count(*) FROM public.tournament_players
      WHERE tournament_id = _tournament_id AND user_id IN (_a1,_a2,_b1,_b2)) <> 4 THEN
    RAISE EXCEPTION 'Los cuatro jugadores tienen que estar inscritos en el torneo';
  END IF;
  IF _t.host_id IN (_a1,_a2,_b1,_b2) THEN
    RAISE EXCEPTION 'El anfitrión no puede jugar en su propio torneo';
  END IF;
  INSERT INTO public.tournament_matches (tournament_id, round_label, a1, a2, b1, b2, scheduled_at)
  VALUES (_tournament_id, nullif(btrim(coalesce(_round,'')), ''), _a1, _a2, _b1, _b2, _scheduled_at)
  RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.place_bet(_match_id uuid, _team text, _amount integer)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _m public.tournament_matches; _host uuid; _id uuid;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Inicia sesión para apostar'; END IF;
  IF _team NOT IN ('A','B') THEN RAISE EXCEPTION 'Elige una pareja'; END IF;
  IF _amount IS NULL OR _amount < 1 THEN RAISE EXCEPTION 'Apuesta al menos 1 token'; END IF;
  SELECT * INTO _m FROM public.tournament_matches WHERE id = _match_id FOR UPDATE;
  IF _m.id IS NULL THEN RAISE EXCEPTION 'Partido no encontrado'; END IF;
  IF _m.status <> 'scheduled' OR now() >= _m.scheduled_at THEN
    RAISE EXCEPTION 'Las apuestas de este partido están cerradas';
  END IF;
  SELECT host_id INTO _host FROM public.tournaments WHERE id = _m.tournament_id;
  IF _uid = _host THEN RAISE EXCEPTION 'El anfitrión no puede apostar en su torneo'; END IF;
  IF _uid IN (_m.a1, _m.a2, _m.b1, _m.b2) THEN
    RAISE EXCEPTION 'No puedes apostar en un partido que juegas';
  END IF;
  IF EXISTS (SELECT 1 FROM public.bets WHERE match_id = _match_id AND user_id = _uid) THEN
    RAISE EXCEPTION 'Ya has apostado en este partido';
  END IF;
  INSERT INTO public.token_wallets (user_id) VALUES (_uid) ON CONFLICT DO NOTHING;
  UPDATE public.token_wallets SET balance = balance - _amount, updated_at = now()
   WHERE user_id = _uid AND balance >= _amount;
  IF NOT FOUND THEN RAISE EXCEPTION 'No tienes tokens suficientes'; END IF;
  INSERT INTO public.bets (match_id, user_id, team, amount) VALUES (_match_id, _uid, _team, _amount)
  RETURNING id INTO _id;
  RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.certify_tournament_match(_match_id uuid, _winner text, _score text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _m public.tournament_matches; _total bigint; _win bigint;
BEGIN
  IF _winner NOT IN ('A','B') THEN RAISE EXCEPTION 'Indica la pareja ganadora'; END IF;
  SELECT * INTO _m FROM public.tournament_matches WHERE id = _match_id FOR UPDATE;
  IF _m.id IS NULL OR auth.uid() IS NULL OR NOT public.is_tournament_host(_m.tournament_id) THEN
    RAISE EXCEPTION 'Solo el anfitrión puede certificar el resultado';
  END IF;
  IF _m.status <> 'scheduled' THEN RAISE EXCEPTION 'Este partido ya está cerrado'; END IF;
  IF now() < _m.scheduled_at THEN
    RAISE EXCEPTION 'No se puede certificar antes de la hora del partido';
  END IF;
  SELECT coalesce(sum(amount),0), coalesce(sum(amount) FILTER (WHERE team = _winner),0)
    INTO _total, _win FROM public.bets WHERE match_id = _match_id AND status = 'open';
  IF _win = 0 THEN
    UPDATE public.bets SET status = 'refunded', payout = amount, settled_at = now()
     WHERE match_id = _match_id AND status = 'open';
  ELSE
    UPDATE public.bets SET
      status = CASE WHEN team = _winner THEN 'won' ELSE 'lost' END,
      payout = CASE WHEN team = _winner THEN floor(amount::numeric * _total / _win)::integer ELSE 0 END,
      settled_at = now()
     WHERE match_id = _match_id AND status = 'open';
  END IF;
  UPDATE public.token_wallets w SET balance = w.balance + b.payout, updated_at = now()
    FROM public.bets b WHERE b.match_id = _match_id AND b.user_id = w.user_id AND b.payout > 0;
  UPDATE public.tournament_matches
     SET status = 'finished', winner_team = _winner,
         score = nullif(btrim(coalesce(_score,'')), ''), certified_at = now()
   WHERE id = _match_id;
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.cancel_tournament_match(_match_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _m public.tournament_matches;
BEGIN
  SELECT * INTO _m FROM public.tournament_matches WHERE id = _match_id FOR UPDATE;
  IF _m.id IS NULL OR auth.uid() IS NULL OR NOT public.is_tournament_host(_m.tournament_id) THEN
    RAISE EXCEPTION 'Solo el anfitrión puede anular el partido';
  END IF;
  IF _m.status <> 'scheduled' THEN RAISE EXCEPTION 'Este partido ya está cerrado'; END IF;
  UPDATE public.bets SET status = 'refunded', payout = amount, settled_at = now()
   WHERE match_id = _match_id AND status = 'open';
  UPDATE public.token_wallets w SET balance = w.balance + b.payout, updated_at = now()
    FROM public.bets b WHERE b.match_id = _match_id AND b.user_id = w.user_id AND b.payout > 0;
  UPDATE public.tournament_matches SET status = 'cancelled' WHERE id = _match_id;
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.tournament_pools(_tournament_id uuid)
RETURNS TABLE(match_id uuid, pool_a bigint, pool_b bigint, bets_a bigint, bets_b bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT m.id,
    coalesce(sum(b.amount) FILTER (WHERE b.team = 'A'), 0),
    coalesce(sum(b.amount) FILTER (WHERE b.team = 'B'), 0),
    count(b.id) FILTER (WHERE b.team = 'A'),
    count(b.id) FILTER (WHERE b.team = 'B')
  FROM public.tournament_matches m
  LEFT JOIN public.bets b ON b.match_id = m.id
  WHERE m.tournament_id = _tournament_id AND auth.uid() IS NOT NULL
  GROUP BY m.id;
$$;

CREATE OR REPLACE FUNCTION public.betting_ranking()
RETURNS TABLE(user_id uuid, username text, display_name text, avatar_url text,
              balance integer, profit bigint, bets_count bigint, wins bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.id, p.username, p.display_name, p.avatar_url, w.balance,
    coalesce(sum(b.payout - b.amount) FILTER (WHERE b.status <> 'open'), 0),
    count(b.id),
    count(b.id) FILTER (WHERE b.status = 'won')
  FROM public.bets b
  JOIN public.profiles p ON p.id = b.user_id
  JOIN public.token_wallets w ON w.user_id = p.id
  WHERE auth.uid() IS NOT NULL
  GROUP BY p.id, w.balance
  ORDER BY w.balance DESC, 6 DESC
  LIMIT 50;
$$;

REVOKE EXECUTE ON FUNCTION public.create_tournament_match(uuid,uuid,uuid,uuid,uuid,timestamptz,text) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.place_bet(uuid,text,integer) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.certify_tournament_match(uuid,text,text) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.cancel_tournament_match(uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.tournament_pools(uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.betting_ranking() FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.create_token_wallet() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.guard_tournament_player_removal() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_tournament_match(uuid,uuid,uuid,uuid,uuid,timestamptz,text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.place_bet(uuid,text,integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.certify_tournament_match(uuid,text,text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_tournament_match(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.tournament_pools(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.betting_ranking() TO authenticated, service_role;