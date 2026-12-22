CREATE TABLE booking_app.account_avatars (
    user_id uuid PRIMARY KEY,
    jpeg bytea NOT NULL CHECK (octet_length(jpeg) BETWEEN 1 AND 131072)
);

REVOKE ALL ON booking_app.account_avatars FROM PUBLIC;
DO $$
DECLARE
    browser_role text;
BEGIN
    FOR browser_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated')
    LOOP
        EXECUTE format('REVOKE ALL ON booking_app.account_avatars FROM %I', browser_role);
    END LOOP;
END
$$;
