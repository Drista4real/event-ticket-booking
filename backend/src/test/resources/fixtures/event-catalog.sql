INSERT INTO booking_app.events (id, name) VALUES (gen_random_uuid(), 'Festival');

WITH concert AS (
    INSERT INTO booking_app.events (id, name) VALUES (gen_random_uuid(), 'Concert') RETURNING id
), sessions AS (
    INSERT INTO booking_app.event_sessions (id, event_id, starts_at, sale_status)
    SELECT gen_random_uuid(), concert.id, show.starts_at::timestamptz, show.sale_status
    FROM concert CROSS JOIN (VALUES ('2030-12-01 21:00+07', 'OPEN'), ('2030-12-01 19:00+07', 'OPEN'),
        ('2030-12-01 20:00+07', 'CLOSED'), ('2030-12-01 18:00+07', 'OPEN'),
        ('2030-12-01 17:00+07', 'OPEN')) AS show(starts_at, sale_status)
    RETURNING id
), venue AS (
    SELECT gen_random_uuid() AS id
), seats AS (
    INSERT INTO booking_app.seats (id, venue_id, seat_number)
    SELECT gen_random_uuid(), venue.id, seat.number FROM venue CROSS JOIN (VALUES ('A01'), ('A02')) AS seat(number)
    RETURNING id
)
INSERT INTO booking_app.session_seats (id, session_id, seat_id, price)
SELECT gen_random_uuid(), sessions.id, seats.id, 150000.50 FROM sessions CROSS JOIN seats;
