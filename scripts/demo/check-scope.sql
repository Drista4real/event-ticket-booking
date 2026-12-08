DO $$
DECLARE
    fixture_rows integer;
BEGIN
    -- The stored event name anchors the run. The adjacent rows must match both IDs and relationships.
    IF EXISTS (
        SELECT 1 FROM booking_app.events actual
        JOIN demo_events expected ON actual.id = expected.id OR actual.name = expected.name
        WHERE actual.id <> expected.id OR actual.name <> expected.name OR actual.visibility <> 'DEMO_ONLY'
    ) OR EXISTS (
        SELECT 1 FROM booking_app.event_sessions actual
        WHERE (actual.id IN (SELECT id FROM demo_sessions) OR actual.event_id IN (SELECT id FROM demo_events))
            AND NOT EXISTS (
                SELECT 1 FROM demo_sessions expected
                WHERE (expected.id, expected.event_id, expected.starts_at) = (actual.id, actual.event_id, actual.starts_at)
            )
    ) OR EXISTS (
        SELECT 1 FROM booking_app.seats actual
        WHERE (actual.id IN (SELECT id FROM demo_seats) OR actual.venue_id IN (SELECT venue_id FROM demo_events))
            AND NOT EXISTS (
                SELECT 1 FROM demo_seats expected
                WHERE (expected.id, expected.venue_id, expected.number) = (actual.id, actual.venue_id, actual.seat_number)
            )
    ) OR EXISTS (
        SELECT 1 FROM booking_app.session_seats actual
        WHERE (actual.id IN (SELECT id FROM demo_inventory) OR actual.session_id IN (SELECT id FROM demo_sessions)
            OR actual.seat_id IN (SELECT id FROM demo_seats))
            AND NOT EXISTS (
                SELECT 1 FROM demo_inventory expected
                WHERE (expected.id, expected.session_id, expected.seat_id) = (actual.id, actual.session_id, actual.seat_id)
                    AND actual.price = 150000.50
            )
    ) THEN
        RAISE EXCEPTION 'Manifest does not match stored fixture.';
    END IF;

    SELECT sum(value::integer) INTO fixture_rows
    FROM demo_counts CROSS JOIN LATERAL jsonb_each_text(counts)
    WHERE key IN ('events', 'sessions', 'seats', 'sessionSeats');
    IF fixture_rows NOT IN (0, 20) THEN
        RAISE EXCEPTION 'Manifest does not match stored fixture. The stored fixture is incomplete.';
    END IF;

    IF EXISTS (
        SELECT 1 FROM booking_app.booking_items item JOIN demo_booking_ids scope USING (booking_id)
        WHERE NOT EXISTS (SELECT 1 FROM demo_inventory inventory WHERE inventory.id = item.session_seat_id)
    ) THEN
        RAISE EXCEPTION 'Booking spans across the fixture and unrelated seats.';
    END IF;
END;
$$;

SELECT EXISTS (
    SELECT 1 FROM booking_app.events actual JOIN demo_events expected ON expected.id = actual.id
) AS demo_exists \gset
