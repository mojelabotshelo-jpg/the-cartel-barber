alter table public.services enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'services'
      and policyname = 'Anyone can view active services'
  ) then
    execute 'create policy "Anyone can view active services" on public.services for select to anon, authenticated using (active)';
  end if;
end;
$$;

grant select on table public.services to anon, authenticated;
