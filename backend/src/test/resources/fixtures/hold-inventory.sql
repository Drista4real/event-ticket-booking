INSERT INTO booking_app.session_seats (id, session_id, seat_id, price)
SELECT gen_random_uuid(), s.id, p.id, 150000.50
FROM booking_app.event_sessions s CROSS JOIN booking_app.seats p;
