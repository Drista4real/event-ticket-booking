CREATE TABLE booking_app.admin_accounts (
    subject uuid PRIMARY KEY
);

ALTER TABLE booking_app.organizer_accounts
    ADD COLUMN display_name text CHECK (display_name ~ '[^[:space:]]');

CREATE TABLE booking_app.event_sales_stops (
    event_id uuid PRIMARY KEY REFERENCES booking_app.events (id),
    admin_subject uuid NOT NULL,
    stopped_at timestamptz NOT NULL,
    reason text NOT NULL CHECK (reason ~ '[^[:space:]]')
);

REVOKE ALL ON booking_app.admin_accounts, booking_app.event_sales_stops FROM PUBLIC;

-- Supabase can grant privileges to browser roles by default when a table is created.
DO $$
DECLARE
    browser_role text;
BEGIN
    FOR browser_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated')
    LOOP
        EXECUTE format('REVOKE ALL ON booking_app.admin_accounts, booking_app.event_sales_stops FROM %I',
                       browser_role);
    END LOOP;
END
$$;
