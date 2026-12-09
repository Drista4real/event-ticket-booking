INSERT INTO booking_app.events (id, name, visibility)
VALUES ('70000000-0000-0000-0000-000000000001', 'Workshop làm gốm', 'PUBLIC'),
       ('70000000-0000-0000-0000-000000000002', 'Workshop làm gốm', 'PUBLIC'),
       ('70000000-0000-0000-0000-000000000003', 'Workshop in tranh', 'PUBLIC');

-- Reuse the confirmed A01 order from sold-early-seat.sql for the past session.
UPDATE booking_app.event_sessions SET event_id = '70000000-0000-0000-0000-000000000001'
WHERE id = '00000000-0000-0000-0000-000000000019';

INSERT INTO booking_app.event_sessions (id, event_id, starts_at, sale_status)
VALUES ('70000000-0000-0000-0000-000000000031', '70000000-0000-0000-0000-000000000001',
        '2027-01-20 19:00:00+07', 'OPEN'),
       ('70000000-0000-0000-0000-000000000032', '70000000-0000-0000-0000-000000000001',
        '2027-01-20 21:00:00+07', 'CLOSED'),
       ('70000000-0000-0000-0000-000000000033', '70000000-0000-0000-0000-000000000002',
        '2027-01-20 19:00:00+07', 'OPEN');

INSERT INTO booking_app.admin_accounts (subject) VALUES ('70000000-0000-0000-0000-000000000011');

CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE booking_runtime NOLOGIN;
CREATE ROLE public_probe NOLOGIN;
GRANT USAGE ON SCHEMA booking_app TO anon, authenticated, booking_runtime, public_probe;

ALTER DEFAULT PRIVILEGES IN SCHEMA booking_app
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO PUBLIC, anon, authenticated;
GRANT SELECT (reason) ON booking_app.event_sales_stops TO PUBLIC, anon, authenticated;

GRANT SELECT ON booking_app.event_sales_stops TO booking_runtime;
GRANT INSERT (event_id, admin_subject, stopped_at, reason) ON booking_app.event_sales_stops TO booking_runtime;
