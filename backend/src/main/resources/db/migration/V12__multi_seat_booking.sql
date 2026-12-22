-- Each sold session seat still has one unique ticket and its composite booking-item FK.
ALTER TABLE booking_app.tickets DROP CONSTRAINT tickets_booking_id_key;
CREATE INDEX ix_tickets_booking_id ON booking_app.tickets(booking_id);

-- Up to six numeric(19,2) prices can require eighteen integer digits.
ALTER TABLE booking_app.payment_attempts ALTER COLUMN amount TYPE numeric(20,2);
