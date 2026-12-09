do $migration$
declare
  target_function regprocedure;
  function_definition text;
  updated_definition text;
begin
  foreach target_function in array array[
    'public.validate_appointment_schedule()'::regprocedure,
    'public.get_available_booking_slots(date, uuid)'::regprocedure,
    'public.create_barber_booking(text, text, text, uuid, date, time, text)'::regprocedure,
    'public.create_barber_booking(text, text, text, uuid, date, time, text, uuid)'::regprocedure
  ] loop
    function_definition := pg_catalog.pg_get_functiondef(target_function::oid);

    if pg_catalog.strpos(function_definition, '17:00') = 0 then
      raise exception 'Expected the existing 17:00 closing rule in %.', target_function;
    end if;

    updated_definition := pg_catalog.replace(function_definition, '17:00', '18:00');
    updated_definition := pg_catalog.replace(
      updated_definition,
      'between 09:00 and 16:00',
      'between 09:00 and 17:00'
    );

    if updated_definition = function_definition
       or pg_catalog.strpos(
         pg_catalog.replace(updated_definition, 'between 09:00 and 17:00', ''),
         '17:00'
       ) > 0
       or pg_catalog.strpos(updated_definition, 'between 09:00 and 16:00') > 0 then
      raise exception 'Could not safely update the closing rule in %.', target_function;
    end if;

    execute updated_definition;
  end loop;
end;
$migration$;
