\ir scope.sql

BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE booking_app.events, booking_app.event_sessions, booking_app.seats, booking_app.session_seats
    IN SHARE ROW EXCLUSIVE MODE;
\ir check-scope.sql

\if :demo_exists
    \set demo_status existing
\else
    DO $$
    BEGIN
        IF EXISTS (SELECT 1 FROM demo_sessions WHERE starts_at <= clock_timestamp()) THEN
            RAISE EXCEPTION 'The fixture has already started. Seed with a new manifest.';
        END IF;
    END;
    $$;

    INSERT INTO booking_app.events (id, name, visibility)
    SELECT id, name, 'DEMO_ONLY' FROM demo_events;
    INSERT INTO booking_app.event_sessions (id, event_id, starts_at, sale_status)
    SELECT id, event_id, starts_at, 'OPEN' FROM demo_sessions;
    INSERT INTO booking_app.seats (id, venue_id, seat_number)
    SELECT id, venue_id, number FROM demo_seats;
    INSERT INTO booking_app.session_seats (id, session_id, seat_id, price, status)
    SELECT id, session_id, seat_id, 150000.50, 'AVAILABLE' FROM demo_inventory;
    \set demo_status created
\endif

COMMIT;
SELECT jsonb_build_object(
    'status', :'demo_status', 'projectRef', run.project_ref, 'runId', run.run_id, 'showDate', run.show_date,
    'events', (SELECT jsonb_agg(jsonb_build_object('scenario', scenario, 'eventId', id, 'name', name,
                            'path', '/#/demo/events/' || id) ORDER BY scenario)
               FROM demo_events)
) FROM demo_run run;
