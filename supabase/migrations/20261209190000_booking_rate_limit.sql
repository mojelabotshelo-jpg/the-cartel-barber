-- Booking rate limiting: five attempts per hour per phone and email.
-- Stores keyed hashes only, not customer contact details.

create table public.booking_rate_limits (
  identity_type text not null
    check (identity_type in ('phone', 'email')),
  identity_hash text not null
    check (identity_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null,
  attempt_count integer not null check (attempt_count > 0),
  primary key (identity_type, identity_hash)
);

create index booking_rate_limits_window_idx
  on public.booking_rate_limits (window_started_at);

alter table public.booking_rate_limits enable row level security;

revoke all on table public.booking_rate_limits
  from public, anon, authenticated;

create or replace function public.consume_booking_rate_limit(
  p_phone_hash text,
  p_email_hash text,
  p_max_attempts integer default 5,
  p_window_seconds integer default 3600
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_phone_lock bigint;
  v_email_lock bigint;
  v_phone_count integer;
  v_email_count integer;
  v_window interval;
begin
  if p_phone_hash is null
     or p_phone_hash !~ '^[0-9a-f]{64}$'
     or p_email_hash is null
     or p_email_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid rate-limit identity hash';
  end if;

  if p_max_attempts < 1 or p_max_attempts > 20
     or p_window_seconds < 60 or p_window_seconds > 86400 then
    raise exception 'Invalid rate-limit configuration';
  end if;

  v_window := make_interval(secs => p_window_seconds);

  -- Acquire both identity locks in a consistent order.
  v_phone_lock := hashtextextended('phone:' || p_phone_hash, 0);
  v_email_lock := hashtextextended('email:' || p_email_hash, 0);

  if v_phone_lock < v_email_lock then
    perform pg_advisory_xact_lock(v_phone_lock);
    perform pg_advisory_xact_lock(v_email_lock);
  else
    perform pg_advisory_xact_lock(v_email_lock);
    perform pg_advisory_xact_lock(v_phone_lock);
  end if;

  -- Remove expired records to prevent indefinite table growth.
  delete from public.booking_rate_limits
  where window_started_at < v_now - interval '2 days';

  select attempt_count into v_phone_count
  from public.booking_rate_limits
  where identity_type = 'phone'
    and identity_hash = p_phone_hash
    and window_started_at > v_now - v_window;

  select attempt_count into v_email_count
  from public.booking_rate_limits
  where identity_type = 'email'
    and identity_hash = p_email_hash
    and window_started_at > v_now - v_window;

  if coalesce(v_phone_count, 0) >= p_max_attempts
     or coalesce(v_email_count, 0) >= p_max_attempts then
    return false;
  end if;

  insert into public.booking_rate_limits (
    identity_type, identity_hash, window_started_at, attempt_count
  )
  values ('phone', p_phone_hash, v_now, 1)
  on conflict (identity_type, identity_hash)
  do update set
    window_started_at = case
      when public.booking_rate_limits.window_started_at <= v_now - v_window
        then v_now
      else public.booking_rate_limits.window_started_at
    end,
    attempt_count = case
      when public.booking_rate_limits.window_started_at <= v_now - v_window
        then 1
      else public.booking_rate_limits.attempt_count + 1
    end;

  insert into public.booking_rate_limits (
    identity_type, identity_hash, window_started_at, attempt_count
  )
  values ('email', p_email_hash, v_now, 1)
  on conflict (identity_type, identity_hash)
  do update set
    window_started_at = case
      when public.booking_rate_limits.window_started_at <= v_now - v_window
        then v_now
      else public.booking_rate_limits.window_started_at
    end,
    attempt_count = case
      when public.booking_rate_limits.window_started_at <= v_now - v_window
        then 1
      else public.booking_rate_limits.attempt_count + 1
    end;

  return true;
end;
$$;

revoke all on function public.consume_booking_rate_limit(text, text, integer, integer)
  from public, anon, authenticated;

grant execute on function public.consume_booking_rate_limit(text, text, integer, integer)
  to service_role;