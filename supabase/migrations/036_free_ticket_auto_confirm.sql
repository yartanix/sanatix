-- ============================================================
-- Free tickets (price 0) never need a Lite checkout — there's
-- nothing to charge. Before this, create_bookings() always
-- inserted 'pending', so a free-ticket booking only ever became
-- 'confirmed' if something else flipped it (nothing did — see
-- the Lite payment wiring commit this ships alongside). Paid
-- tickets are unaffected: they still insert 'pending' and move to
-- 'confirmed' only via the Lite webhook once actually paid.
-- ============================================================

create or replace function create_bookings(items jsonb)
returns setof bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id        uuid := auth.uid();
  v_item           jsonb;
  v_ticket_type_id uuid;
  v_quantity       integer;
  v_ticket         ticket_types%rowtype;
  v_event_status   event_status;
  v_booking        bookings%rowtype;
  v_total_amount   numeric;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if items is null or jsonb_typeof(items) <> 'array' or jsonb_array_length(items) = 0 then
    raise exception 'No items to book';
  end if;

  for v_item in select * from jsonb_array_elements(items)
  loop
    v_ticket_type_id := (v_item->>'ticket_type_id')::uuid;
    v_quantity        := (v_item->>'quantity')::integer;

    if v_quantity is null or v_quantity < 1 or v_quantity > 10 then
      raise exception 'Invalid quantity for ticket type %', v_ticket_type_id;
    end if;

    -- Row lock serializes concurrent bookings against the same ticket type.
    select * into v_ticket from ticket_types where id = v_ticket_type_id for update;
    if not found then
      raise exception 'Ticket type % not found', v_ticket_type_id;
    end if;

    select status into v_event_status from events where id = v_ticket.event_id;
    if v_event_status is distinct from 'published' then
      raise exception 'Event is not open for booking';
    end if;

    if v_ticket.status <> 'available' then
      raise exception 'Tickets are not currently available for %', v_ticket_type_id;
    end if;

    if v_ticket.sold_quantity + v_quantity > v_ticket.total_quantity then
      raise exception 'Not enough tickets remaining for %', v_ticket_type_id;
    end if;

    update ticket_types
      set sold_quantity = sold_quantity + v_quantity,
          status = case
            when sold_quantity + v_quantity >= total_quantity then 'sold_out'::ticket_status
            else status
          end
      where id = v_ticket_type_id;

    v_total_amount := v_ticket.price * v_quantity;

    insert into bookings (
      user_id, ticket_type_id, event_id, quantity,
      total_amount, currency, status, qr_code
    )
    values (
      v_user_id,
      v_ticket_type_id,
      v_ticket.event_id,
      v_quantity,
      v_total_amount,
      v_ticket.currency,
      case when v_total_amount <= 0 then 'confirmed' else 'pending' end,
      'SNX-' || upper(substr(replace(uuid_generate_v4()::text, '-', ''), 1, 12))
    )
    returning * into v_booking;

    return next v_booking;
  end loop;

  return;
end;
$$;
