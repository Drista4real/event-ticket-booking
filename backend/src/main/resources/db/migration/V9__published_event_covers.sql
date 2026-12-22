-- Public events can predate organizer accounts. Draft covers remain private.
CREATE TABLE booking_app.event_covers (
    event_id uuid PRIMARY KEY REFERENCES booking_app.events (id) ON DELETE CASCADE,
    version uuid NOT NULL DEFAULT gen_random_uuid(),
    content_type varchar(10) NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png')),
    content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 2097152)
);

REVOKE ALL ON booking_app.event_covers FROM PUBLIC;
DO $$
DECLARE
    browser_role text;
BEGIN
    FOR browser_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated')
    LOOP
        EXECUTE format('REVOKE ALL ON booking_app.event_covers FROM %I', browser_role);
    END LOOP;
END
$$;

-- Preserve versions so existing catalog URLs keep working.
WITH published AS (
    DELETE FROM booking_app.organizer_covers c
    USING booking_app.organizer_events o, booking_app.events e
    WHERE c.event_id=o.id AND o.state='PUBLISHED' AND e.id=o.id
    RETURNING c.event_id, c.version, c.content_type, c.content
)
INSERT INTO booking_app.event_covers (event_id, version, content_type, content)
SELECT event_id, version, content_type, content FROM published;
