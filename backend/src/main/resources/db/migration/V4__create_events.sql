CREATE TABLE booking_app.events (
    id uuid PRIMARY KEY,
    name text NOT NULL CHECK (name ~ '[^[:space:]]')
);

ALTER TABLE booking_app.event_sessions
    ADD COLUMN event_id uuid REFERENCES booking_app.events (id);

CREATE INDEX ix_event_sessions_open_by_event_time
    ON booking_app.event_sessions (event_id, starts_at, id)
    WHERE sale_status = 'OPEN';
