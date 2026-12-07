-- One independent event per run, with the same physical A01/A02 offered in two sessions.
DO $$
DECLARE
    demo_event uuid := gen_random_uuid();
    venue uuid := gen_random_uuid();
    tomorrow date := (current_timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 1;
    event_name text := 'Đêm nhạc A01 · ' || demo_event;
BEGIN
    INSERT INTO booking_app.events (id, name) VALUES (demo_event, event_name);
    INSERT INTO booking_app.event_sessions (id, event_id, starts_at, sale_status)
    SELECT gen_random_uuid(), demo_event,
           (tomorrow + local_time) AT TIME ZONE 'Asia/Ho_Chi_Minh', 'OPEN'
    FROM (VALUES (TIME '19:00'), (TIME '21:00')) AS slots(local_time);

    INSERT INTO booking_app.seats (id, venue_id, seat_number)
    VALUES (gen_random_uuid(), venue, 'A01'), (gen_random_uuid(), venue, 'A02');
    INSERT INTO booking_app.session_seats (id, session_id, seat_id, price)
    SELECT gen_random_uuid(), s.id, seat.id, 150000.50
    FROM booking_app.event_sessions s CROSS JOIN booking_app.seats seat
    WHERE s.event_id = demo_event AND seat.venue_id = venue;
    RAISE NOTICE 'Demo: %', event_name;
END;
$$;
