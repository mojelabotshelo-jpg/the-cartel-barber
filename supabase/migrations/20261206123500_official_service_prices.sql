do $$
declare
  matched_services integer;
begin
  select count(*)
  into matched_services
  from (
    values
      ('Plain Cut - Bald'),
      ('Plain Cut - Brush'),
      ('Plain Cut - Brush Cut'),
      ('Plain Cut - Classic Cut'),
      ('Cut & Enhancements - Brush'),
      ('Cut & Enhancements - Brush Cut'),
      ('Cut & Enhancements - Classic Cut'),
      ('Cut & Dye Set - Brush'),
      ('Cut & Dye Set - Brush Cut'),
      ('Cut & Dye Set - Classic Cut'),
      ('Colors & Designs - Plain Color'),
      ('Colors & Designs - Bleach'),
      ('Colors & Designs - Bleach & Color'),
      ('Colors & Designs - Line Design or Trim'),
      ('Colors & Designs - Graphic Design')
  ) as official(name)
  join public.services as service using (name);

  if matched_services <> 15 then
    raise exception 'Expected all 15 official services to exist; found %. No service prices were changed.', matched_services;
  end if;
end;
$$;

update public.services as service
set price = official.price
from (
  values
    ('Plain Cut - Bald', 25),
    ('Plain Cut - Brush', 35),
    ('Plain Cut - Brush Cut', 50),
    ('Plain Cut - Classic Cut', 70),
    ('Cut & Enhancements - Brush', 45),
    ('Cut & Enhancements - Brush Cut', 60),
    ('Cut & Enhancements - Classic Cut', 80),
    ('Cut & Dye Set - Brush', 60),
    ('Cut & Dye Set - Brush Cut', 80),
    ('Cut & Dye Set - Classic Cut', 100),
    ('Colors & Designs - Plain Color', 150),
    ('Colors & Designs - Bleach', 250),
    ('Colors & Designs - Bleach & Color', 350),
    ('Colors & Designs - Line Design or Trim', 15),
    ('Colors & Designs - Graphic Design', 25)
) as official(name, price)
where service.name = official.name;
