ALTER TABLE booking_app.event_sales_stops RENAME TO event_sales_decisions;
ALTER TABLE booking_app.event_sales_decisions RENAME COLUMN stopped_at TO decided_at;

-- Every V7 row is the first stop for its event. Preserve its actor, time and reason.
ALTER TABLE booking_app.event_sales_decisions
    ADD COLUMN revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
    ADD COLUMN kind text NOT NULL DEFAULT 'STOP',
    ADD CONSTRAINT event_sales_decisions_kind_check CHECK (
        (kind = 'STOP' AND revision % 2 = 1) OR (kind = 'REOPEN' AND revision % 2 = 0)
    ),
    DROP CONSTRAINT event_sales_stops_pkey,
    ADD CONSTRAINT event_sales_decisions_pkey PRIMARY KEY (event_id, revision);

ALTER TABLE booking_app.event_sales_decisions
    ALTER COLUMN revision DROP DEFAULT,
    ALTER COLUMN kind DROP DEFAULT;

CREATE VIEW booking_app.current_event_sales_decisions WITH (security_invoker = true) AS
SELECT DISTINCT ON (event_id) event_id, revision, kind, admin_subject, decided_at, reason
FROM booking_app.event_sales_decisions
ORDER BY event_id, revision DESC;

REVOKE ALL ON booking_app.event_sales_decisions, booking_app.current_event_sales_decisions FROM PUBLIC;
REVOKE ALL (event_id, revision, kind, admin_subject, decided_at, reason)
    ON booking_app.event_sales_decisions FROM PUBLIC;

-- Remove default grants on the new view and any inherited column grants from the old table.
DO $$
DECLARE
    browser_role text;
BEGIN
    FOR browser_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated')
    LOOP
        EXECUTE format('REVOKE ALL ON booking_app.event_sales_decisions,
                        booking_app.current_event_sales_decisions FROM %I', browser_role);
        EXECUTE format('REVOKE ALL (event_id, revision, kind, admin_subject, decided_at, reason)
                        ON booking_app.event_sales_decisions FROM %I', browser_role);
    END LOOP;
END
$$;
