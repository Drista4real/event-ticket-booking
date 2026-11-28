CREATE TABLE booking_app.event_sessions (
    id uuid PRIMARY KEY,
    starts_at timestamptz NOT NULL,
    sale_status varchar(16) NOT NULL CHECK (sale_status IN ('OPEN', 'CLOSED'))
);

CREATE TABLE booking_app.seats (
    id uuid PRIMARY KEY,
    venue_id uuid NOT NULL,
    seat_number varchar(32) NOT NULL,
    UNIQUE (venue_id, seat_number)
);

CREATE TABLE booking_app.bookings (
    id uuid PRIMARY KEY,
    customer_id uuid NOT NULL,
    status varchar(24) NOT NULL CHECK (status IN ('PENDING_PAYMENT', 'CONFIRMED', 'EXPIRED')),
    held_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL CHECK (expires_at > held_at)
);

CREATE INDEX ix_bookings_pending_expiry ON booking_app.bookings (expires_at)
    WHERE status = 'PENDING_PAYMENT';

CREATE TABLE booking_app.session_seats (
    id uuid PRIMARY KEY,
    session_id uuid NOT NULL REFERENCES booking_app.event_sessions (id),
    seat_id uuid NOT NULL REFERENCES booking_app.seats (id),
    price numeric(19, 2) NOT NULL CHECK (price >= 0),
    status varchar(16) NOT NULL DEFAULT 'AVAILABLE',
    current_booking_id uuid,
    CONSTRAINT uq_session_seats_session_seat UNIQUE (session_id, seat_id),
    CONSTRAINT ck_session_seats_owner CHECK (
        (status = 'AVAILABLE' AND current_booking_id IS NULL) OR
        (status IN ('HELD', 'SOLD') AND current_booking_id IS NOT NULL)
    )
);

CREATE TABLE booking_app.booking_items (
    id uuid PRIMARY KEY,
    booking_id uuid NOT NULL REFERENCES booking_app.bookings (id),
    session_seat_id uuid NOT NULL REFERENCES booking_app.session_seats (id),
    booked_price numeric(19, 2) NOT NULL CHECK (booked_price >= 0),
    UNIQUE (booking_id, session_seat_id)
);

-- A hold or sale must point to the booking item for this particular session seat.
ALTER TABLE booking_app.session_seats
    ADD CONSTRAINT fk_session_seats_current_item
    FOREIGN KEY (current_booking_id, id)
    REFERENCES booking_app.booking_items (booking_id, session_seat_id)
    DEFERRABLE INITIALLY DEFERRED;
