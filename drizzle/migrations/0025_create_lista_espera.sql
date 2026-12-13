create table if not exists public.lista_espera (
  id bigint generated always as identity primary key,
  nombre text not null check (char_length(nombre) between 1 and 80),
  email text not null check (char_length(email) <= 160 and email ~* '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  nivel text check (nivel in ('Iniciación','Básico','Intermedio','Intermedio-alto','Avanzado')),
  ciudad text check (char_length(ciudad) <= 80),
  creado_en timestamptz not null default now()
);
create unique index if not exists lista_espera_email_key on public.lista_espera (lower(email));

revoke all on public.lista_espera from anon, authenticated;
grant insert (nombre, email, nivel, ciudad) on public.lista_espera to anon, authenticated;
grant all on public.lista_espera to service_role;

alter table public.lista_espera enable row level security;

-- Cualquiera puede apuntarse; nadie puede leer, editar ni borrar desde la web.
create policy "apuntarse a la lista" on public.lista_espera
  for insert to anon, authenticated
  with check (
    char_length(btrim(nombre)) between 1 and 80
    and email = lower(btrim(email))
  );