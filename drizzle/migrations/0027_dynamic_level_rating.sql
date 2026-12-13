alter table public.profiles add column rating numeric(4,2) not null default 3.50;
alter table public.profiles add column rated_matches integer not null default 0;
update public.profiles set rating = level;

create table public.level_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  match_id uuid references public.matches(id) on delete set null,
  level_after numeric(4,2) not null,
  delta numeric(4,2) not null,
  created_at timestamptz not null default now(),
  unique (user_id, match_id)
);
create index level_history_user_created_idx on public.level_history (user_id, created_at desc);
create index level_history_match_idx on public.level_history (match_id);
grant select (id, user_id, level_after, delta, created_at) on public.level_history to authenticated;
grant all on public.level_history to service_role;
alter table public.level_history enable row level security;
create policy "Signed-in players can read level history" on public.level_history
  for select to authenticated using (true);

create or replace function public.rating_delta(_own numeric, _rival numeric, _won boolean, _games_for integer, _games_against integer, _rated integer)
returns numeric language sql immutable set search_path = public as $$
  select round(
    (case when _rated < 10 then 0.30 else 0.15 end)
    * (1 + least(0.5, abs(_games_for - _games_against)::numeric / greatest(_games_for + _games_against, 1)))
    * ((case when _won then 1 else 0 end) - 1 / (1 + power(10::numeric, _rival - _own))),
    2)
$$;

create or replace function public.apply_match_rating(_match_id uuid, _at timestamptz default now())
returns void language plpgsql security definer set search_path = public as $$
declare m record; ra numeric; rb numeric; ga integer; gb integer; p record; own numeric; rival numeric; d numeric; nr numeric;
begin
  select id, winner_team, sets, confirmation_status into m from public.matches where id = _match_id;
  if m.id is null or m.confirmation_status <> 'confirmed' or m.winner_team not in ('A','B') then return; end if;
  if exists (select 1 from public.level_history where match_id = _match_id) then return; end if;
  select avg(pr.rating) filter (where mp.team = 'A'), avg(pr.rating) filter (where mp.team = 'B') into ra, rb
    from public.match_players mp join public.profiles pr on pr.id = mp.user_id where mp.match_id = _match_id;
  if ra is null and rb is null then return; end if;
  ra := coalesce(ra, rb); rb := coalesce(rb, ra);
  select coalesce(sum((s->>'a')::int), 0), coalesce(sum((s->>'b')::int), 0) into ga, gb from jsonb_array_elements(m.sets) s;
  for p in select mp.user_id, mp.team, pr.rating, pr.rated_matches from public.match_players mp
           join public.profiles pr on pr.id = mp.user_id where mp.match_id = _match_id and mp.user_id is not null
           order by mp.user_id for update of pr loop
    if p.team = 'A' then own := ra; rival := rb; else own := rb; rival := ra; end if;
    d := public.rating_delta(own, rival, m.winner_team = p.team,
                             case when p.team = 'A' then ga else gb end, case when p.team = 'A' then gb else ga end, p.rated_matches);
    nr := least(7.00, greatest(1.00, p.rating + d));
    update public.profiles set rating = nr, level = round(nr, 1), rated_matches = rated_matches + 1 where id = p.user_id;
    insert into public.level_history (user_id, match_id, level_after, delta, created_at) values (p.user_id, _match_id, nr, nr - p.rating, _at)
      on conflict (user_id, match_id) do nothing;
  end loop;
end $$;
revoke execute on function public.apply_match_rating(uuid, timestamptz) from public, anon, authenticated;

create or replace function public.rate_confirmed_match()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if NEW.confirmation_status = 'confirmed' and OLD.confirmation_status is distinct from 'confirmed' then
    perform public.apply_match_rating(NEW.id);
  end if;
  return NEW;
end $$;
revoke execute on function public.rate_confirmed_match() from public, anon, authenticated;
create trigger rate_confirmed_match after update of confirmation_status on public.matches
  for each row execute function public.rate_confirmed_match();

create or replace function public.guard_profile_level()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') then
    if TG_OP = 'INSERT' then
      NEW.is_demo := false; NEW.rating := NEW.level; NEW.rated_matches := 0;
    else
      NEW.is_demo := OLD.is_demo; NEW.rated_matches := OLD.rated_matches;
      if OLD.rated_matches = 0 then NEW.rating := NEW.level;
      else NEW.level := OLD.level; NEW.rating := OLD.rating; end if;
    end if;
  end if;
  return NEW;
end $$;
create trigger guard_profile_level before insert or update on public.profiles
  for each row execute function public.guard_profile_level();

do $$
declare r record;
begin
  for r in select id, played_at from public.matches where confirmation_status = 'confirmed' order by played_at, id loop
    perform public.apply_match_rating(r.id, r.played_at);
  end loop;
end $$;