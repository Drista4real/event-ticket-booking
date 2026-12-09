CREATE TABLE booking_app.organizer_accounts (
    subject uuid PRIMARY KEY
);

-- Drafts are separate from the catalog and inventory used by customers.
CREATE TABLE booking_app.organizer_events (
    id uuid PRIMARY KEY,
    owner_subject uuid NOT NULL REFERENCES booking_app.organizer_accounts (subject),
    state varchar(16) NOT NULL DEFAULT 'DRAFT' CHECK (state IN ('DRAFT', 'PUBLISHED')),
    name text NOT NULL CHECK (name ~ '[^[:space:]]'),
    description text,
    location text,
    CONSTRAINT ck_organizer_event_published_details CHECK (
        state = 'DRAFT' OR (
            description IS NOT NULL AND description ~ '[^[:space:]]'
            AND location IS NOT NULL AND location ~ '[^[:space:]]'
        )
    )
);

CREATE INDEX ix_organizer_events_owner ON booking_app.organizer_events (owner_subject, name, id);

CREATE TABLE booking_app.organizer_slots (
    id uuid PRIMARY KEY,
    event_id uuid NOT NULL REFERENCES booking_app.organizer_events (id),
    starts_at timestamptz,
    seat_count integer,
    price_vnd numeric CHECK (price_vnd = trunc(price_vnd) AND abs(price_vnd) < 100000000000000000)
);

CREATE INDEX ix_organizer_slots_event ON booking_app.organizer_slots (event_id);

CREATE TABLE booking_app.organizer_covers (
    event_id uuid PRIMARY KEY REFERENCES booking_app.organizer_events (id),
    version uuid NOT NULL DEFAULT gen_random_uuid(),
    content_type varchar(10) NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png')),
    content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 2097152)
);

REVOKE ALL ON booking_app.organizer_accounts, booking_app.organizer_events,
    booking_app.organizer_slots, booking_app.organizer_covers FROM PUBLIC;

-- Supabase roles need no direct access, even where default grants exist.
DO $$
DECLARE
    browser_role text;
BEGIN
    FOR browser_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated')
    LOOP
        EXECUTE format(
            'REVOKE ALL ON booking_app.organizer_accounts, booking_app.organizer_events,
             booking_app.organizer_slots, booking_app.organizer_covers FROM %I', browser_role
        );
    END LOOP;
END
$$;
