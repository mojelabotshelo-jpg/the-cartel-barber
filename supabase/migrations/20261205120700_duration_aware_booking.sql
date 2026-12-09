do $$
begin
  if exists (
    select 1
    from public.services
    where active
      and (duration is null or duration not between 10 and 240)
  ) then
    raise exception 'Every active service must have a duration between 10 and 240 minutes before enabling booking.';
  end if;
end;
$$;

alter table public.appointments
  add column if not exists duration_minutes integer;

update public.appointments as appointment
set duration_minutes = service.duration
from public.services as service
where appointment.duration_minutes is null
  and appointment.service_id = service.id
  and service.duration between 10 and 240;

do $$
declare
  first_appointment uuid;
  second_appointment uuid;
begin
  if exists (
    select 1
    from public.appointments
    where duration_minutes is null
       or duration_minutes not between 10 and 240
  ) then
    raise exception 'Could not backfill every appointment duration. No appointments were deleted; review services.duration and existing appointments, then rerun this migration.';
  end if;

  select first_booking.id, second_booking.id
  into first_appointment, second_appointment
  from public.appointments as first_booking
  join public.appointments as second_booking
    on first_booking.id < second_booking.id
   and first_booking.appointment_date = second_booking.appointment_date
   and first_booking.status in ('pending', 'confirmed')
   and second_booking.status in ('pending', 'confirmed')
   and first_booking.appointment_date + first_booking.appointment_time
       < second_booking.appointment_date + second_booking.appointment_time
         + second_booking.duration_minutes * interval '1 minute'
   and first_booking.appointment_date + first_booking.appointment_time
         + first_booking.duration_minutes * interval '1 minute'
       > second_booking.appointment_date + second_booking.appointment_time
  limit 1;

  if first_appointment is not null then
    raise exception 'Existing active appointments % and % overlap. Resolve the existing conflict before adding the database constraint.',
      first_appointment, second_appointment;
  end if;
end;
$$;

alter table public.appointments
  alter column duration_minutes set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.appointments'::regclass
      and conname = 'appointments_duration_minutes_check'
  ) then
    alter table public.appointments
      add constraint appointments_duration_minutes_check
      check (duration_minutes between 10 and 240);
  end if;
end;
$$;

create unique index if not exists appointments_active_slot_unique
  on public.appointments (appointment_date, appointment_time)
  where status in ('pending', 'confirmed');

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.appointments'::regclass
      and conname = 'appointments_active_no_overlap'
  ) then
    alter table public.appointments
      add constraint appointments_active_no_overlap
      exclude using gist (
        tsrange(
          appointment_date + appointment_time,
          appointment_date + appointment_time + duration_minutes * interval '1 minute',
          '[)'
        ) with &&
      )
      where (status in ('pending', 'confirmed'));
  end if;
end;
$$;

create or replace function public.validate_appointment_schedule()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_duration integer;
  schedule_changed boolean;
  reactivated boolean;
  service_changed boolean;
begin
  if tg_op = 'INSERT' then
    schedule_changed := true;
    reactivated := new.status in ('pending', 'confirmed');
    service_changed := true;
  else
    schedule_changed :=
      new.appointment_date is distinct from old.appointment_date
      or new.appointment_time is distinct from old.appointment_time
      or new.service_id is distinct from old.service_id
      or new.duration_minutes is distinct from old.duration_minutes;
    service_changed := new.service_id is distinct from old.service_id;
    reactivated :=
      old.status not in ('pending', 'confirmed')
      and new.status in ('pending', 'confirmed');
  end if;

  if not schedule_changed and not reactivated then
    return new;
  end if;

  if new.status not in ('pending', 'confirmed') then
    return new;
  end if;

  if service_changed then
    select service.duration
    into selected_duration
    from public.services as service
    where service.id = new.service_id
      and service.active
      and service.duration between 10 and 240;

    if not found then
      raise exception using
        errcode = '22023',
        message = 'The selected service is unavailable or has no valid duration.';
    end if;

    new.duration_minutes := selected_duration;
  else
    perform 1
    from public.services as service
    where service.id = new.service_id
      and service.active
      and service.duration between 10 and 240;

    if not found then
      raise exception using
        errcode = '22023',
        message = 'The selected service is unavailable or has no valid duration.';
    end if;

    if new.duration_minutes is null or new.duration_minutes not between 10 and 240 then
      raise exception using
        errcode = '22023',
        message = 'The appointment duration is invalid.';
    end if;
  end if;

  if new.appointment_date is null
     or new.appointment_time is null
     or extract(isodow from new.appointment_date) = 1 then
    raise exception using
      errcode = '22023',
      message = 'Choose a valid date; the studio is closed on Mondays.';
  end if;

  if new.appointment_time < time '09:00'
     or new.appointment_time >= time '17:00'
     or extract(minute from new.appointment_time) <> 0
     or extract(second from new.appointment_time) <> 0 then
    raise exception using
      errcode = '22023',
      message = 'Choose an hourly start time between 09:00 and 16:00.';
  end if;

  if new.appointment_date + new.appointment_time
       <= (now() at time zone 'Africa/Johannesburg') then
    raise exception using
      errcode = '22023',
      message = 'Choose a future appointment time.';
  end if;

  if new.appointment_date + new.appointment_time
       + new.duration_minutes * interval '1 minute'
       > new.appointment_date + time '17:00' then
    raise exception using
      errcode = '22023',
      message = 'The appointment must finish by 17:00.';
  end if;

  return new;
end;
$$;

drop trigger if exists appointments_validate_schedule on public.appointments;
create trigger appointments_validate_schedule
  before insert or update of appointment_date, appointment_time, service_id, duration_minutes, status
  on public.appointments
  for each row execute function public.validate_appointment_schedule();

create or replace function public.get_available_booking_slots(
  p_date date,
  p_service_id uuid
)
returns table (slot time)
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_duration integer;
begin
  if p_date is null or p_service_id is null then
    raise exception using errcode = '22023', message = 'A date and service are required.';
  end if;

  select service.duration
  into selected_duration
  from public.services as service
  where service.id = p_service_id
    and service.active
    and service.duration between 10 and 240;

  if not found then
    raise exception using errcode = 'P0002', message = 'The selected service is unavailable.';
  end if;

  if extract(isodow from p_date) = 1
     or p_date < (now() at time zone 'Africa/Johannesburg')::date then
    return;
  end if;

  return query
  with candidate_slots as (
    select make_time(9 + hour_offset, 0, 0) as candidate
    from generate_series(0, 8) as hours(hour_offset)
  )
  select candidate_slots.candidate
  from candidate_slots
  where p_date + candidate_slots.candidate
          > (now() at time zone 'Africa/Johannesburg')
    and p_date + candidate_slots.candidate
          + selected_duration * interval '1 minute'
        <= p_date + time '17:00'
    and not exists (
      select 1
      from public.appointments as existing
      where existing.appointment_date = p_date
        and existing.status in ('pending', 'confirmed')
        and p_date + existing.appointment_time
              < p_date + candidate_slots.candidate
                + selected_duration * interval '1 minute'
        and p_date + existing.appointment_time
              + existing.duration_minutes * interval '1 minute'
            > p_date + candidate_slots.candidate
    )
  order by candidate_slots.candidate;
end;
$$;

create or replace function public.create_barber_booking(
  p_full_name text,
  p_phone text,
  p_email text,
  p_service_id uuid,
  p_date date,
  p_time time,
  p_notes text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_service public.services%rowtype;
  created_appointment public.appointments%rowtype;
begin
  if coalesce(length(trim(p_full_name)), 0) not between 2 and 100 then
    raise exception using errcode = '22023', message = 'Enter your full name (2 to 100 characters).';
  end if;

  if coalesce(p_phone, '') !~ '^\+?[0-9[:space:]().-]{8,24}$'
     or length(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g')) < 8 then
    raise exception using errcode = '22023', message = 'Enter a valid phone number.';
  end if;

  if coalesce(length(p_email), 0) > 254
     or coalesce(p_email, '') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception using errcode = '22023', message = 'Enter a valid email address.';
  end if;

  if coalesce(length(trim(p_notes)), 0) > 500 then
    raise exception using errcode = '22023', message = 'Notes must be 500 characters or fewer.';
  end if;

  if p_date is null or p_time is null or p_service_id is null then
    raise exception using errcode = '22023', message = 'Choose a service, date and time.';
  end if;

  if extract(isodow from p_date) = 1 then
    raise exception using errcode = '22023', message = 'The studio is closed on Mondays.';
  end if;

  if p_time < time '09:00'
     or p_time >= time '17:00'
     or extract(minute from p_time) <> 0
     or extract(second from p_time) <> 0 then
    raise exception using errcode = '22023', message = 'Choose an hourly start time between 09:00 and 16:00.';
  end if;

  if p_date + p_time <= (now() at time zone 'Africa/Johannesburg') then
    raise exception using errcode = '22023', message = 'Choose a future appointment time.';
  end if;

  select service.*
  into selected_service
  from public.services as service
  where service.id = p_service_id
    and service.active
    and service.duration between 10 and 240;

  if not found then
    raise exception using errcode = 'P0002', message = 'The selected service is unavailable.';
  end if;

  if p_date + p_time + selected_service.duration * interval '1 minute'
       > p_date + time '17:00' then
    raise exception using errcode = '22023', message = 'The appointment must finish by 17:00.';
  end if;

  insert into public.appointments (
    full_name,
    phone,
    email,
    service_id,
    appointment_date,
    appointment_time,
    notes,
    duration_minutes
  )
  values (
    trim(p_full_name),
    trim(p_phone),
    lower(trim(p_email)),
    selected_service.id,
    p_date,
    p_time,
    coalesce(trim(p_notes), ''),
    selected_service.duration
  )
  returning * into created_appointment;

  return jsonb_build_object(
    'id', created_appointment.id,
    'full_name', created_appointment.full_name,
    'phone', created_appointment.phone,
    'email', created_appointment.email,
    'appointment_date', created_appointment.appointment_date,
    'appointment_time', created_appointment.appointment_time,
    'notes', created_appointment.notes,
    'duration_minutes', created_appointment.duration_minutes,
    'service_name', selected_service.name
  );
end;
$$;

create or replace function public.broadcast_booking_availability()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform realtime.send(
      jsonb_build_object('date', old.appointment_date::text),
      'availability_changed',
      'booking-availability',
      true
    );
    return old;
  end if;

  if tg_op = 'UPDATE' and old.appointment_date is distinct from new.appointment_date then
    perform realtime.send(
      jsonb_build_object('date', old.appointment_date::text),
      'availability_changed',
      'booking-availability',
      true
    );
  end if;

  perform realtime.send(
    jsonb_build_object('date', new.appointment_date::text),
    'availability_changed',
    'booking-availability',
    true
  );

  return new;
end;
$$;

drop trigger if exists appointments_broadcast_availability on public.appointments;
create trigger appointments_broadcast_availability
  after insert or update of status, appointment_date, appointment_time, duration_minutes or delete
  on public.appointments
  for each row execute function public.broadcast_booking_availability();

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'realtime'
      and tablename = 'messages'
      and policyname = 'Read barber booking availability events'
  ) then
    execute 'create policy "Read barber booking availability events" on realtime.messages for select to anon, authenticated using (topic = ''booking-availability'')';
  end if;
end;
$$;

grant select on public.services to anon, authenticated;
grant update on public.services to authenticated;
grant select, update on public.appointments to authenticated;

revoke all on function public.get_available_booking_slots(date, uuid) from public, anon, authenticated;
grant execute on function public.get_available_booking_slots(date, uuid) to service_role;

revoke all on function public.create_barber_booking(text, text, text, uuid, date, time, text) from public, anon, authenticated;
grant execute on function public.create_barber_booking(text, text, text, uuid, date, time, text) to service_role;
