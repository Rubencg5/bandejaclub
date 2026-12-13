create or replace function public.guard_match_played_at()
returns trigger language plpgsql set search_path = public as $$
begin
  if NEW.played_at > now() + interval '10 minutes' then
    raise exception 'Un partido jugado no puede tener fecha futura';
  end if;
  return NEW;
end $$;
create trigger guard_match_played_at before insert or update of played_at on public.matches
  for each row execute function public.guard_match_played_at();