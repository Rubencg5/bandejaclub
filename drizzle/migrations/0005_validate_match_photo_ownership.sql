CREATE OR REPLACE FUNCTION public.guard_match_photo() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND NEW.photo_url IS NOT NULL AND (TG_OP='INSERT' OR NEW.photo_url IS DISTINCT FROM OLD.photo_url) AND split_part(NEW.photo_url,'/',1)<>auth.uid()::text THEN RAISE EXCEPTION 'Only your own uploaded photos can be attached'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validate_match_photo_owner BEFORE INSERT OR UPDATE ON public.matches FOR EACH ROW EXECUTE FUNCTION public.guard_match_photo();