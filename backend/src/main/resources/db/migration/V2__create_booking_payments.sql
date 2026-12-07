CREATE TABLE booking_app.payment_attempts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id uuid NOT NULL REFERENCES booking_app.bookings(id),
    request_key text NOT NULL CHECK (btrim(request_key) <> ''),
    amount numeric(19, 2) NOT NULL CHECK (amount >= 0),
    currency text NOT NULL CHECK (currency = 'VND'),
    status text NOT NULL CHECK (status IN ('PENDING', 'FAILED', 'SUCCESS')),
    UNIQUE (booking_id, request_key),
    UNIQUE (id, booking_id)
);

CREATE UNIQUE INDEX uq_payment_attempt_pending
    ON booking_app.payment_attempts(booking_id) WHERE status = 'PENDING';

-- Preserve what the gateway reported even if it cannot be matched to a local attempt.
CREATE TABLE booking_app.payment_receipts (
    reference text PRIMARY KEY CHECK (btrim(reference) <> ''),
    attempt_id uuid REFERENCES booking_app.payment_attempts(id),
    reported_attempt text NOT NULL,
    reported_booking text NOT NULL,
    outcome text NOT NULL CHECK (outcome IN ('SUCCESS', 'FAILED')),
    amount numeric NOT NULL,
    currency text NOT NULL,
    gateway_at timestamptz NOT NULL,
    verified_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    applied_booking_id uuid UNIQUE,
    CHECK (applied_booking_id IS NULL OR (attempt_id IS NOT NULL AND outcome = 'SUCCESS')),
    FOREIGN KEY (attempt_id, applied_booking_id) REFERENCES booking_app.payment_attempts(id, booking_id)
);

CREATE TABLE booking_app.tickets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id uuid NOT NULL UNIQUE,
    session_seat_id uuid NOT NULL UNIQUE,
    FOREIGN KEY (booking_id, session_seat_id) REFERENCES booking_app.booking_items(booking_id, session_seat_id)
);

CREATE TABLE booking_app.payment_reviews (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    reference text NOT NULL REFERENCES booking_app.payment_receipts(reference),
    reason text NOT NULL CHECK (btrim(reason) <> ''),
    evidence jsonb NOT NULL CHECK (jsonb_typeof(evidence) = 'object'),
    UNIQUE (reference, reason, evidence)
);
