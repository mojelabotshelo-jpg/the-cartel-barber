do $$
declare
  matched_services integer;
  updated_services integer;
begin
  select count(*)
  into matched_services
  from (
    values
      ('Plain Cut - Bald', 30),
      ('Plain Cut - Brush', 30),
      ('Plain Cut - Brush Cut', 45),
      ('Plain Cut - Classic Cut', 45),
      ('Cut & Enhancements - Brush', 45),
      ('Cut & Enhancements - Brush Cut', 60),
      ('Cut & Enhancements - Classic Cut', 60),
      ('Cut & Dye Set - Brush', 75),
      ('Cut & Dye Set - Brush Cut', 90),
      ('Cut & Dye Set - Classic Cut', 105),
      ('Colors & Designs - Plain Color', 90),
      ('Colors & Designs - Bleach', 120),
      ('Colors & Designs - Bleach & Color', 180),
      ('Colors & Designs - Line Design or Trim', 30),
      ('Colors & Designs - Graphic Design', 45)
  ) as approved(name, duration)
  join public.services as service using (name);

  if matched_services <> 15 then
    raise exception 'Expected all 15 approved services to exist; found %. No durations were changed.', matched_services;
  end if;

  update public.services as service
  set duration = approved.duration
  from (
    values
      ('Plain Cut - Bald', 30),
      ('Plain Cut - Brush', 30),
      ('Plain Cut - Brush Cut', 45),
      ('Plain Cut - Classic Cut', 45),
      ('Cut & Enhancements - Brush', 45),
      ('Cut & Enhancements - Brush Cut', 60),
      ('Cut & Enhancements - Classic Cut', 60),
      ('Cut & Dye Set - Brush', 75),
      ('Cut & Dye Set - Brush Cut', 90),
      ('Cut & Dye Set - Classic Cut', 105),
      ('Colors & Designs - Plain Color', 90),
      ('Colors & Designs - Bleach', 120),
      ('Colors & Designs - Bleach & Color', 180),
      ('Colors & Designs - Line Design or Trim', 30),
      ('Colors & Designs - Graphic Design', 45)
  ) as approved(name, duration)
  where service.name = approved.name;

  get diagnostics updated_services = row_count;
  if updated_services <> 15 then
    raise exception 'Expected to update 15 approved services; updated %. Transaction must be rolled back.', updated_services;
  end if;
end;
$$;
