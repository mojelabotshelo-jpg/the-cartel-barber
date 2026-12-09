alter table public.appointments
  drop constraint if exists appointments_status_check;

alter table public.appointments
  add constraint appointments_status_check
  check (status in ('pending', 'confirmed', 'completed', 'rejected', 'cancelled'));

grant select, update on table public.appointments to authenticated;
grant select, insert, update on table public.services to authenticated;
