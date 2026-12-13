create type public.app_role as enum ('admin', 'user');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "Users can read own roles" on public.user_roles
  for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

insert into public.user_roles (user_id, role) values
  ('70a716af-5193-4021-ad19-3a355f04b625', 'admin'),
  ('46a480ee-e571-4c60-8f0b-048cf892f26d', 'admin'),
  ('1b536630-ee75-45eb-a5ce-cfa5c7e261b4', 'admin');

alter table public.profiles add column is_demo boolean not null default false;

create or replace function public.admin_metrics()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare result jsonb;
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin') then
    raise exception 'Solo para administradores' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'players', (select count(*) from profiles where not is_demo),
    'players_7d', (select count(*) from profiles where not is_demo and created_at > now() - interval '7 days'),
    'demo_players', (select count(*) from profiles where is_demo),
    'active_players_7d', (select count(distinct mp.user_id) from match_players mp join matches m on m.id = mp.match_id join profiles p on p.id = mp.user_id where not p.is_demo and m.created_at > now() - interval '7 days'),
    'matches', (select count(*) from matches m join profiles p on p.id = m.creator_id where not p.is_demo),
    'matches_7d', (select count(*) from matches m join profiles p on p.id = m.creator_id where not p.is_demo and m.created_at > now() - interval '7 days'),
    'matches_confirmed', (select count(*) from matches m join profiles p on p.id = m.creator_id where not p.is_demo and m.confirmation_status = 'confirmed'),
    'matches_pending', (select count(*) from matches m join profiles p on p.id = m.creator_id where not p.is_demo and m.confirmation_status = 'pending'),
    'demo_matches', (select count(*) from matches m join profiles p on p.id = m.creator_id where p.is_demo),
    'waitlist', (select count(*) from lista_espera),
    'waitlist_7d', (select count(*) from lista_espera where creado_en > now() - interval '7 days'),
    'messages', (select count(*) from messages),
    'challenges', (select count(*) from challenges),
    'stories_active', (select count(*) from stories where expires_at > now()),
    'groups', (select count(*) from groups),
    'watches', (select count(*) from watch_connections),
    'workouts', (select count(*) from workouts),
    'signups_by_day', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'count', (select count(*) from profiles p where not p.is_demo and p.created_at::date = d::date)) order by d), '[]'::jsonb) from generate_series(current_date - 13, current_date, interval '1 day') d),
    'recent_players', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select username, display_name, created_at from profiles where not is_demo order by created_at desc limit 8) x),
    'top_players', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select p.username, p.display_name, count(*) as matches from match_players mp join profiles p on p.id = mp.user_id where not p.is_demo group by p.username, p.display_name order by count(*) desc, p.username limit 5) x)
  ) into result;
  return result;
end $$;
revoke execute on function public.admin_metrics() from public, anon;
grant execute on function public.admin_metrics() to authenticated, service_role;