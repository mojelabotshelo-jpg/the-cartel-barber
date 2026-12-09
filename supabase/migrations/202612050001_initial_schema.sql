create extension if not exists pgcrypto;

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text not null default '',
  price numeric(8, 2) not null check (price >= 0),
  duration integer check (duration between 10 and 240),
  image text not null default '',
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.services alter column duration drop not null;
alter table public.services alter column duration drop default;

create table if not exists public.barber_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_barber_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.barber_admins
    where user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_barber_admin() from public;
grant execute on function public.is_barber_admin() to authenticated;

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(full_name) between 2 and 100),
  phone text not null check (length(phone) between 8 and 24),
  email text not null check (length(email) <= 254),
  service_id uuid not null references public.services(id),
  appointment_date date not null,
  appointment_time time not null,
  notes text not null default '' check (length(notes) <= 500),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (extract(dow from appointment_date) <> 1),
  check (appointment_time >= time '09:00' and appointment_time <= time '17:00'),
  check (extract(minute from appointment_time) = 0)
);

create unique index if not exists appointments_active_slot_unique
  on public.appointments (appointment_date, appointment_time)
  where status in ('pending', 'confirmed');

create index if not exists appointments_date_idx on public.appointments (appointment_date, appointment_time);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists appointments_set_updated_at on public.appointments;
create trigger appointments_set_updated_at
  before update on public.appointments
  for each row execute function public.set_updated_at();

alter table public.services enable row level security;
alter table public.barber_admins enable row level security;
alter table public.appointments enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'services'
      and policyname = 'Anyone can view active services'
  ) then
    execute 'create policy "Anyone can view active services" on public.services for select to anon, authenticated using (active)';
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'services'
      and policyname = 'Admins can manage services'
  ) then
    execute 'create policy "Admins can manage services" on public.services for all to authenticated using ((select public.is_barber_admin())) with check ((select public.is_barber_admin()))';
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'appointments'
      and policyname = 'Admins can view appointments'
  ) then
    execute 'create policy "Admins can view appointments" on public.appointments for select to authenticated using ((select public.is_barber_admin()))';
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'appointments'
      and policyname = 'Admins can update appointments'
  ) then
    execute 'create policy "Admins can update appointments" on public.appointments for update to authenticated using ((select public.is_barber_admin())) with check ((select public.is_barber_admin()))';
  end if;
end;
$$;

insert into public.services (name, description, price, duration, image, sort_order)
values
  ('Plain Cut - Bald', '', 25, null, 'WhatsApp Image 2026-12-05 at 11.32.30.jpeg', 1),
  ('Plain Cut - Brush', '', 35, null, 'WhatsApp Image 2026-12-05 at 11.32.31.jpeg', 2),
  ('Plain Cut - Brush Cut', '', 50, null, 'WhatsApp Image 2026-12-05 at 11.32.30 (1).jpeg', 3),
  ('Plain Cut - Classic Cut', '', 70, null, 'WhatsApp Image 2026-12-05 at 11.32.31 (1).jpeg', 4),
  ('Cut & Enhancements - Brush', '', 45, null, 'WhatsApp Image 2026-12-05 at 11.32.31.jpeg', 5),
  ('Cut & Enhancements - Brush Cut', '', 60, null, 'WhatsApp Image 2026-12-05 at 11.32.31 (2).jpeg', 6),
  ('Cut & Enhancements - Classic Cut', '', 80, null, 'WhatsApp Image 2026-12-05 at 11.39.21 (1).jpeg', 7),
  ('Cut & Dye Set - Brush', '', 60, null, 'WhatsApp Image 2026-12-05 at 11.32.31 (1).jpeg', 8),
  ('Cut & Dye Set - Brush Cut', '', 80, null, 'WhatsApp Image 2026-12-05 at 11.32.30 (1).jpeg', 9),
  ('Cut & Dye Set - Classic Cut', '', 100, null, 'WhatsApp Image 2026-12-05 at 11.39.21 (1).jpeg', 10),
  ('Colors & Designs - Plain Color', '', 150, null, 'WhatsApp Image 2026-12-05 at 11.32.31 (2).jpeg', 11),
  ('Colors & Designs - Bleach', '', 250, null, 'WhatsApp Image 2026-12-05 at 11.32.31 (1).jpeg', 12),
  ('Colors & Designs - Bleach & Color', '', 350, null, 'WhatsApp Image 2026-12-05 at 11.39.21 (1).jpeg', 13),
  ('Colors & Designs - Line Design or Trim', '', 15, null, 'WhatsApp Image 2026-12-05 at 11.39.21 (1).jpeg', 14),
  ('Colors & Designs - Graphic Design', '', 25, null, 'WhatsApp Image 2026-12-05 at 11.32.31.jpeg', 15)
on conflict (name) do nothing;