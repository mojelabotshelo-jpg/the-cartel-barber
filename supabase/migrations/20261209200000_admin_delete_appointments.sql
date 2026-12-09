-- Allow authenticated barber administrators to permanently delete appointments.
-- RLS ensures ordinary authenticated customers cannot use this permission.

grant delete on table public.appointments to authenticated;

drop policy if exists "Admins can delete appointments" on public.appointments;

create policy "Admins can delete appointments"
on public.appointments
for delete
to authenticated
using ((select public.is_barber_admin()));
