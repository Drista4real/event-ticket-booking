SET search_path TO pg_catalog, pg_temp;
SET TIME ZONE 'Asia/Ho_Chi_Minh';

CREATE TEMP TABLE demo_input AS
SELECT convert_from(decode(:'demo_manifest', 'base64'), 'UTF8')::jsonb AS document;

CREATE TEMP VIEW demo_run AS
SELECT document->>'projectRef' AS project_ref,
       (document->>'runId')::uuid AS run_id,
       (document->>'showDate')::date AS show_date,
       (document->'guests'->>'lan')::uuid AS lan_id,
       (document->'guests'->>'minh')::uuid AS minh_id
FROM demo_input;

CREATE TEMP TABLE demo_events AS
SELECT (event->>'eventId')::uuid AS id, (event->>'venueId')::uuid AS venue_id,
       event->>'scenario' AS scenario, event->>'name' AS name, event AS definition
FROM demo_input CROSS JOIN LATERAL jsonb_array_elements(document->'events') AS entries(event);

CREATE TEMP TABLE demo_sessions AS
SELECT (session->>'id')::uuid AS id, event.id AS event_id,
       (session->>'time')::time AS slot,
       (run.show_date + (session->>'time')::time) AT TIME ZONE 'Asia/Ho_Chi_Minh' AS starts_at
FROM demo_events event CROSS JOIN demo_run run
CROSS JOIN LATERAL jsonb_array_elements(event.definition->'sessions') AS entries(session);

CREATE TEMP TABLE demo_seats AS
SELECT (seat->>'id')::uuid AS id, event.id AS event_id,
       event.venue_id, event.scenario, seat->>'number' AS number
FROM demo_events event
CROSS JOIN LATERAL jsonb_array_elements(event.definition->'seats') AS entries(seat);

CREATE TEMP TABLE demo_inventory AS
SELECT (seat->>'id')::uuid AS id, event.id AS event_id,
       (seat->>'sessionId')::uuid AS session_id, (seat->>'seatId')::uuid AS seat_id
FROM demo_events event
CROSS JOIN LATERAL jsonb_array_elements(event.definition->'inventory') AS entries(seat);

DO $$
BEGIN
    IF (SELECT document->'version' FROM demo_input) IS DISTINCT FROM '1'::jsonb
        OR EXISTS (
            SELECT 1 FROM demo_run
            WHERE run_id IS NULL OR show_date IS NULL OR lan_id IS NULL OR minh_id IS NULL
                OR lan_id = minh_id OR '00000000-0000-0000-0000-000000000000'::uuid IN (run_id, lan_id, minh_id)
        )
        OR NOT (SELECT count(*) = 3 AND count(DISTINCT id) = 3
                       AND count(DISTINCT venue_id) = 3 AND count(DISTINCT scenario) = 3 FROM demo_events)
        OR EXISTS (
            SELECT 1 FROM demo_events CROSS JOIN demo_run
            WHERE scenario NOT IN ('PURCHASE', 'CONTENTION', 'EXPIRY')
                OR name IS DISTINCT FROM ('Demo đặt vé · ' || run_id || ' · ' || CASE scenario
                    WHEN 'PURCHASE' THEN 'Mua vé'
                    WHEN 'CONTENTION' THEN 'Tranh ghế'
                    WHEN 'EXPIRY' THEN 'Hết hạn' END)
        )
        OR NOT (SELECT count(*) = 6 AND count(DISTINCT id) = 6
                       AND count(DISTINCT (event_id, slot)) = 6 FROM demo_sessions)
        OR EXISTS (SELECT 1 FROM demo_sessions WHERE slot IS NULL OR slot NOT IN (TIME '19:00', TIME '21:00'))
        OR NOT (SELECT count(*) = 4 AND count(DISTINCT id) = 4
                       AND count(DISTINCT (venue_id, number)) = 4 FROM demo_seats)
        OR EXISTS (
            SELECT 1 FROM demo_seats WHERE number IS NULL OR
                NOT (number = 'A01' OR (scenario = 'CONTENTION' AND number = 'A02'))
        )
        OR NOT (SELECT count(*) = 7 AND count(DISTINCT id) = 7
                       AND count(DISTINCT (session_id, seat_id)) = 7 FROM demo_inventory)
        OR EXISTS (
            SELECT 1 FROM demo_inventory inventory
            LEFT JOIN demo_sessions session ON session.id = inventory.session_id
            LEFT JOIN demo_seats seat ON seat.id = inventory.seat_id
            WHERE session.event_id IS DISTINCT FROM inventory.event_id
                OR seat.event_id IS DISTINCT FROM inventory.event_id
                OR (seat.number = 'A02' AND session.slot <> TIME '19:00')
        )
    THEN
        RAISE EXCEPTION 'Manifest relationships are invalid.';
    END IF;
END;
$$;

CREATE TEMP VIEW demo_booking_ids AS
SELECT DISTINCT item.booking_id
FROM booking_app.booking_items item JOIN demo_inventory inventory ON inventory.id = item.session_seat_id;

CREATE TEMP VIEW demo_bookings AS
SELECT booking.*,
       CASE booking.customer_id WHEN run.lan_id THEN 'LAN' WHEN run.minh_id THEN 'MINH' ELSE 'OTHER' END AS role
FROM booking_app.bookings booking JOIN demo_booking_ids scope ON scope.booking_id = booking.id
CROSS JOIN demo_run run;

CREATE TEMP VIEW demo_attempts AS
SELECT attempt.* FROM booking_app.payment_attempts attempt
JOIN demo_booking_ids scope ON scope.booking_id = attempt.booking_id;

CREATE TEMP VIEW demo_receipts AS
SELECT receipt.*, attempt.booking_id FROM booking_app.payment_receipts receipt
JOIN demo_attempts attempt ON attempt.id = receipt.attempt_id;

CREATE TEMP VIEW demo_counts AS
SELECT jsonb_build_object(
    'events', (SELECT count(*) FROM booking_app.events actual JOIN demo_events expected ON expected.id = actual.id),
    'sessions', (SELECT count(*) FROM booking_app.event_sessions actual JOIN demo_sessions expected ON expected.id = actual.id),
    'seats', (SELECT count(*) FROM booking_app.seats actual JOIN demo_seats expected ON expected.id = actual.id),
    'sessionSeats', (SELECT count(*) FROM booking_app.session_seats actual JOIN demo_inventory expected ON expected.id = actual.id),
    'bookings', (SELECT count(*) FROM demo_bookings),
    'bookingItems', (SELECT count(*) FROM booking_app.booking_items item JOIN demo_inventory inventory ON inventory.id = item.session_seat_id),
    'paymentAttempts', (SELECT count(*) FROM demo_attempts),
    'paymentReceipts', (SELECT count(*) FROM demo_receipts),
    'paymentReviews', (SELECT count(*) FROM booking_app.payment_reviews review JOIN demo_receipts receipt USING (reference)),
    'tickets', (SELECT count(*) FROM booking_app.tickets ticket JOIN demo_inventory inventory ON inventory.id = ticket.session_seat_id)
) AS counts;
