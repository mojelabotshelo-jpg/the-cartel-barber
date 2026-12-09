alter table public.appointments
  add column if not exists booking_request_id uuid,
  add column if not exists barber_email_status text not null default 'pending',
  add column if not exists barber_email_error text;

create unique index if not exists appointments_booking_request_id_unique
  on public.appointments (booking_request_id)
  where booking_request_id is not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.appointments'::regclass
      and conname = 'appointments_barber_email_status_check'
  ) then
    alter table public.appointments
      add constraint appointments_barber_email_status_check
      check (barber_email_status in ('pending', 'sending', 'sent', 'failed'));
  end if;
end;
$$;

create or replace function public.create_barber_booking(
  p_full_name text,
  p_phone text,
  p_email text,
  p_service_id uuid,
  p_date date,
  p_time time,
  p_notes text,
  p_request_id uuid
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
  if p_request_id is null then
    raise exception using errcode = '22023', message = 'A booking request ID is required.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_request_id::text, 0)
  );

  select appointment.*
  into created_appointment
  from public.appointments as appointment
  where appointment.booking_request_id = p_request_id;

  if found then
    if created_appointment.full_name is distinct from trim(p_full_name)
       or created_appointment.phone is distinct from trim(p_phone)
       or created_appointment.email is distinct from lower(trim(p_email))
       or created_appointment.service_id is distinct from p_service_id
       or created_appointment.appointment_date is distinct from p_date
       or created_appointment.appointment_time is distinct from p_time
       or created_appointment.notes is distinct from coalesce(trim(p_notes), '') then
      raise exception using
        errcode = '22023',
        message = 'This booking request ID has already been used with different details.';
    end if;

    select service.*
    into selected_service
    from public.services as service
    where service.id = created_appointment.service_id;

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
  end if;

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
    duration_minutes,
    booking_request_id
  )
  values (
    trim(p_full_name),
    trim(p_phone),
    lower(trim(p_email)),
    selected_service.id,
    p_date,
    p_time,
    coalesce(trim(p_notes), ''),
    selected_service.duration,
    p_request_id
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

create or replace function public.claim_barber_email_notification(
  p_appointment_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.appointments
  set barber_email_status = 'sending',
      barber_email_error = null
  where id = p_appointment_id
    and barber_email_status = 'pending';

  return found;
end;
$$;

create or replace function public.finish_barber_email_notification(
  p_appointment_id uuid,
  p_status text,
  p_error text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_status is null or p_status not in ('sent', 'failed') then
    raise exception using errcode = '22023', message = 'Invalid email notification result.';
  end if;

  update public.appointments
  set barber_email_status = p_status,
      barber_email_error = case
        when p_status = 'failed' then left(coalesce(p_error, 'Email delivery failed.'), 500)
        else null
      end
  where id = p_appointment_id
    and barber_email_status = 'sending';

  if not found then
    raise exception using errcode = 'P0002', message = 'Email notification claim was not found.';
  end if;
end;
$$;

revoke all on function public.create_barber_booking(text, text, text, uuid, date, time, text, uuid) from public, anon, authenticated;
grant execute on function public.create_barber_booking(text, text, text, uuid, date, time, text, uuid) to service_role;

revoke all on function public.claim_barber_email_notification(uuid) from public, anon, authenticated;
grant execute on function public.claim_barber_email_notification(uuid) to service_role;

revoke all on function public.finish_barber_email_notification(uuid, text, text) from public, anon, authenticated;
grant execute on function public.finish_barber_email_notification(uuid, text, text) to service_role;
