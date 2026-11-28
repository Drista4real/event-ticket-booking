INSERT INTO booking_app.bookings (id, customer_id, status, held_at, expires_at)
VALUES ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
        'CONFIRMED', '2026-12-01 17:00:00+07', '2026-12-01 17:10:00+07');

INSERT INTO booking_app.booking_items (id, booking_id, session_seat_id, booked_price)
SELECT gen_random_uuid(), '10000000-0000-0000-0000-000000000001', id, price
FROM booking_app.session_seats WHERE session_id = '00000000-0000-0000-0000-000000000019';

UPDATE booking_app.session_seats SET status = 'SOLD', current_booking_id = '10000000-0000-0000-0000-000000000001'
WHERE session_id = '00000000-0000-0000-0000-000000000019';
