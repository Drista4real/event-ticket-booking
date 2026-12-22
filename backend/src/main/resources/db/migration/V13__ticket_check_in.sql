-- A separate random value for every issued ticket, including existing purchases.
ALTER TABLE booking_app.tickets
    ADD COLUMN entry_code uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE;

CREATE TABLE booking_app.ticket_check_ins (
    ticket_id uuid PRIMARY KEY REFERENCES booking_app.tickets(id) ON DELETE CASCADE,
    checked_by uuid NOT NULL,
    checked_in_at timestamptz NOT NULL
);

REVOKE ALL ON booking_app.ticket_check_ins FROM PUBLIC;
DO $$
DECLARE
    browser_role text;
BEGIN
    FOR browser_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated')
    LOOP
        EXECUTE format('REVOKE ALL ON booking_app.ticket_check_ins FROM %I', browser_role);
    END LOOP;
END $$;
