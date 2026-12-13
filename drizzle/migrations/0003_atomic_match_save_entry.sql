CREATE OR REPLACE FUNCTION public.save_match_data(_details jsonb,_players jsonb) RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path=public AS $$ SELECT public.save_match(nullif(_details->>'id','')::uuid,_details,_players) $$;
REVOKE EXECUTE ON FUNCTION public.save_match_data(jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_match_data(jsonb,jsonb) TO authenticated,service_role;
REVOKE INSERT,UPDATE ON public.matches FROM authenticated;
REVOKE INSERT,UPDATE,DELETE ON public.match_players FROM authenticated;