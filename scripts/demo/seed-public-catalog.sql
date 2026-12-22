SET search_path TO pg_catalog, pg_temp;
SET TIME ZONE 'Asia/Ho_Chi_Minh';

BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE booking_app.events, booking_app.event_sessions, booking_app.seats, booking_app.session_seats
    IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE public_events AS
SELECT event_id::uuid AS id, name, days_ahead, price, category, city, location, address, description
FROM (VALUES
    ('00500000-0000-4000-8000-000000000001', 'Workshop làm gốm', 1, 150000.00,
     'WORKSHOP', 'Hà Nội', 'Xưởng Gốm Mộc', '12 phố Trúc Bạch',
     'Tự tay tạo hình và trang trí một chiếc cốc gốm dưới sự hướng dẫn của nghệ nhân tại xưởng.'),
    ('00500000-0000-4000-8000-000000000002', 'Đêm nhạc Ánh Dương', 2, 250000.00,
     'MUSIC', 'TP. HCM', 'Sân khấu Ánh Dương', '28 đường Nguyễn Du',
     'Thưởng thức các ca khúc pop và acoustic cùng ban nhạc trong một đêm diễn trực tiếp.'),
    ('00500000-0000-4000-8000-000000000003', 'Hội thảo Thiết kế đô thị', 3, 120000.00,
     'CONFERENCE', 'Đà Nẵng', 'Trung tâm Hội nghị', '20 đường Bạch Đằng',
     'Cùng các kiến trúc sư thảo luận về không gian công cộng và những tuyến phố dành cho người đi bộ.')
) AS sample(event_id, name, days_ahead, price, category, city, location, address, description);

CREATE TEMP TABLE public_sessions AS
SELECT md5(event.id || '/session/' || slots.slot)::uuid AS id, event.id AS event_id,
       (CURRENT_DATE + event.days_ahead + slots.slot) AT TIME ZONE 'Asia/Ho_Chi_Minh' AS starts_at
FROM public_events event
CROSS JOIN (VALUES (TIME '19:00'), (TIME '21:00')) AS slots(slot)
WHERE slots.slot = TIME '19:00' OR event.days_ahead = 1;

CREATE TEMP TABLE public_seats AS
SELECT md5(event.id || '/seat/' || seats.number)::uuid AS id, event.id AS event_id,
       md5(event.id || '/venue')::uuid AS venue_id, seats.number
FROM public_events event CROSS JOIN (VALUES ('A01'), ('A02')) AS seats(number);

CREATE TEMP TABLE public_inventory AS
SELECT md5(session.id || '/' || seat.id)::uuid AS id, session.id AS session_id, seat.id AS seat_id, event.price
FROM public_events event JOIN public_sessions session ON session.event_id = event.id
JOIN public_seats seat ON seat.event_id = event.id;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM booking_app.events actual JOIN public_events expected USING (id)
        WHERE (actual.name, actual.visibility) IS DISTINCT FROM (expected.name, 'PUBLIC')
    ) OR EXISTS (
        SELECT 1 FROM booking_app.event_sessions actual JOIN public_sessions expected USING (id)
        WHERE actual.event_id IS DISTINCT FROM expected.event_id
    ) OR EXISTS (
        SELECT 1 FROM booking_app.seats actual JOIN public_seats expected USING (id)
        WHERE (actual.venue_id, actual.seat_number) IS DISTINCT FROM (expected.venue_id, expected.number)
    ) OR EXISTS (
        SELECT 1 FROM booking_app.session_seats actual JOIN public_inventory expected USING (id)
        WHERE (actual.session_id, actual.seat_id) IS DISTINCT FROM (expected.session_id, expected.seat_id)
    ) THEN
        RAISE EXCEPTION 'Public catalog IDs already belong to different data.';
    END IF;
END;
$$;

INSERT INTO booking_app.events(id, name, visibility, category, city, location, address, description)
SELECT id, name, 'PUBLIC', category, city, location, address, description
FROM public_events ON CONFLICT (id) DO NOTHING;
INSERT INTO booking_app.event_sessions(id, event_id, starts_at, sale_status)
SELECT id, event_id, starts_at, 'OPEN' FROM public_sessions ON CONFLICT (id) DO NOTHING;
INSERT INTO booking_app.seats(id, venue_id, seat_number)
SELECT id, venue_id, number FROM public_seats ON CONFLICT (id) DO NOTHING;
INSERT INTO booking_app.session_seats(id, session_id, seat_id, price)
SELECT id, session_id, seat_id, price FROM public_inventory ON CONFLICT (id) DO NOTHING;
COMMIT;

SELECT jsonb_build_object('events',
    jsonb_agg(jsonb_build_object('eventId', id, 'name', name, 'path', '/#/events/' || id) ORDER BY days_ahead))
FROM public_events;
