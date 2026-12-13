CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE base_username text; final_username text; display_val text;
BEGIN
 base_username:=lower(regexp_replace(lower(coalesce(nullif(NEW.raw_user_meta_data->>'username',''),'jugador_'||substr(NEW.id::text,1,8))),'[^a-z0-9_]','','g'));
 IF length(base_username)<3 THEN base_username:='jugador_'||substr(NEW.id::text,1,8); END IF;
 final_username:=base_username;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE username=final_username) THEN
 IF nullif(NEW.raw_user_meta_data->>'username','') IS NOT NULL THEN RAISE EXCEPTION 'Este nombre de usuario ya está ocupado'; END IF;
 final_username:=base_username||'_'||substr(md5(NEW.id::text),1,8);
 END IF;
 display_val:=coalesce(nullif(trim(NEW.raw_user_meta_data->>'display_name'),''),'Jugador');
 INSERT INTO public.profiles(id,username,display_name) VALUES(NEW.id,final_username,display_val) ON CONFLICT(id) DO NOTHING;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.guard_profile_username() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN NEW.username:=lower(trim(NEW.username)); IF NEW.username !~ '^[a-z0-9_]{3,30}$' THEN RAISE EXCEPTION 'Usa de 3 a 30 letras, números o guiones bajos'; END IF; RETURN NEW; END $$;
CREATE TRIGGER validate_profile_handle BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.guard_profile_username();
CREATE OR REPLACE FUNCTION public.club_rankings() RETURNS TABLE(club text,username text,display_name text,wins bigint,played bigint,rank_position bigint) LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$
 WITH totals AS (SELECT m.club_name AS club,p.username,p.display_name,count(*) FILTER(WHERE m.winner_team=mp.team) AS wins,count(*) AS played FROM public.matches m JOIN public.match_players mp ON mp.match_id=m.id JOIN public.profiles p ON p.id=mp.user_id WHERE m.confirmation_status='confirmed' AND m.visibility='public' AND m.club_name IS NOT NULL GROUP BY m.club_name,p.username,p.display_name), ranked AS (SELECT *,row_number() OVER(PARTITION BY club ORDER BY wins DESC,played DESC,username) AS rank_position FROM totals) SELECT * FROM ranked WHERE rank_position<=5 ORDER BY club,rank_position LIMIT 250
$$;
REVOKE EXECUTE ON FUNCTION public.club_rankings() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.club_rankings() TO anon,authenticated,service_role;