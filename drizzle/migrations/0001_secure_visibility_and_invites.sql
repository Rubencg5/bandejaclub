CREATE OR REPLACE FUNCTION public.can_read_match(_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (
 SELECT 1 FROM public.matches m WHERE m.id=_id AND (
 m.creator_id=auth.uid()
 OR EXISTS (SELECT 1 FROM public.match_players p WHERE p.match_id=m.id AND p.user_id=auth.uid())
 OR ((m.visibility='public' OR (m.visibility='followers' AND EXISTS (SELECT 1 FROM public.follows f WHERE f.follower_id=auth.uid() AND f.following_id=m.creator_id)))
 AND NOT EXISTS (SELECT 1 FROM public.blocks b WHERE (b.blocker_id=auth.uid() AND b.blocked_id=m.creator_id) OR (b.blocker_id=m.creator_id AND b.blocked_id=auth.uid())))
 ))
$$;
REVOKE EXECUTE ON FUNCTION public.can_read_match(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_read_match(uuid) TO anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.owns_match(_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.matches WHERE id=_id AND creator_id=auth.uid()) $$;
REVOKE EXECUTE ON FUNCTION public.owns_match(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.owns_match(uuid) TO authenticated,service_role;
DROP POLICY "Visible matches are readable by authenticated" ON public.matches;
CREATE POLICY "Visible matches are readable by authenticated" ON public.matches FOR SELECT TO authenticated USING(public.can_read_match(id));
DROP POLICY "Creators or rival players can update matches" ON public.matches;
CREATE POLICY "Creators can update matches" ON public.matches FOR UPDATE TO authenticated USING(creator_id=(select auth.uid())) WITH CHECK(creator_id=(select auth.uid()));
DROP POLICY "Match players readable when match is readable" ON public.match_players;
CREATE POLICY "Visible match players" ON public.match_players FOR SELECT TO anon,authenticated USING(public.can_read_match(match_id));
DROP POLICY "Match creator can manage match players" ON public.match_players;
DROP POLICY "Match creator can update match players" ON public.match_players;
DROP POLICY "Match creator can delete match players" ON public.match_players;
CREATE POLICY "Owner inserts players" ON public.match_players FOR INSERT TO authenticated WITH CHECK(public.owns_match(match_id));
CREATE POLICY "Owner updates players" ON public.match_players FOR UPDATE TO authenticated USING(public.owns_match(match_id)) WITH CHECK(public.owns_match(match_id));
CREATE POLICY "Owner deletes players" ON public.match_players FOR DELETE TO authenticated USING(public.owns_match(match_id));
DROP POLICY "Likes are readable" ON public.likes;
DROP POLICY "Users can like matches" ON public.likes;
CREATE POLICY "Visible likes" ON public.likes FOR SELECT TO anon,authenticated USING(public.can_read_match(match_id));
CREATE POLICY "Like visible matches" ON public.likes FOR INSERT TO authenticated WITH CHECK(user_id=(select auth.uid()) AND public.can_read_match(match_id));
DROP POLICY "Comments are readable" ON public.comments;
DROP POLICY "Users can post comments" ON public.comments;
CREATE POLICY "Visible comments" ON public.comments FOR SELECT TO anon,authenticated USING(public.can_read_match(match_id));
CREATE POLICY "Comment visible matches" ON public.comments FOR INSERT TO authenticated WITH CHECK(user_id=(select auth.uid()) AND public.can_read_match(match_id));
REVOKE SELECT ON public.matches FROM anon,authenticated;
GRANT SELECT(id,creator_id,club_id,club_name,played_at,duration_minutes,sets,winner_team,photo_url,note,visibility,confirmation_status,confirmed_by,created_at,updated_at) ON public.matches TO anon,authenticated;
CREATE OR REPLACE FUNCTION public.get_match_invite(_id uuid) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN IF NOT public.owns_match(_id) THEN RAISE EXCEPTION 'Only the match creator can invite'; END IF; RETURN (SELECT invite_token FROM public.matches WHERE id=_id); END $$;
REVOKE EXECUTE ON FUNCTION public.get_match_invite(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_match_invite(uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.invite_preview(_token text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT jsonb_build_object('id',m.id,'club_name',m.club_name,'slots',(SELECT jsonb_agg(jsonb_build_object('id',p.id,'guest_name',p.guest_name,'team',p.team)) FROM public.match_players p WHERE p.match_id=m.id AND p.user_id IS NULL)) FROM public.matches m WHERE invite_token=_token
$$;
REVOKE EXECUTE ON FUNCTION public.invite_preview(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.invite_preview(text) TO anon,authenticated,service_role;
DROP POLICY "Public read avatars and match photos" ON storage.objects;
CREATE POLICY "Read accessible photos" ON storage.objects FOR SELECT TO anon,authenticated USING(bucket_id='avatars' OR (bucket_id='match-photos' AND ((storage.foldername(name))[1]=(select auth.uid())::text OR EXISTS(SELECT 1 FROM public.matches m WHERE m.photo_url=storage.objects.name AND public.can_read_match(m.id)))));
CREATE INDEX matches_confirmed_by_idx ON public.matches(confirmed_by);
CREATE INDEX notifications_actor_idx ON public.notifications(actor_id);
CREATE INDEX notifications_match_idx ON public.notifications(match_id);
CREATE INDEX reports_target_comment_idx ON public.reports(target_comment_id);
CREATE INDEX reports_target_match_idx ON public.reports(target_match_id);
CREATE INDEX reports_target_user_idx ON public.reports(target_user_id);