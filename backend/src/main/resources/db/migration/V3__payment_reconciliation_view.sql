-- Operator lookup by transaction reference. Keep original receipt and disputed delivery distinguishable.
CREATE VIEW booking_app.payment_reconciliation AS
SELECT r.reference, r.reason,
       CASE WHEN a.booking_id::text = r.evidence->>'bookingId' THEN a.booking_id END AS booking_id,
       (r.evidence->>'amount')::numeric AS amount, r.evidence->>'currency' AS currency,
       r.evidence, p.outcome AS original_outcome, p.amount AS original_amount,
       p.currency AS original_currency, p.reported_attempt AS original_reported_attempt,
       p.reported_booking AS original_reported_booking, p.gateway_at AS original_gateway_at,
       p.applied_booking_id
FROM booking_app.payment_reviews r
JOIN booking_app.payment_receipts p USING (reference)
LEFT JOIN booking_app.payment_attempts a ON a.id = p.attempt_id AND a.id::text = r.evidence->>'attemptId';

REVOKE ALL PRIVILEGES ON booking_app.payment_reconciliation FROM PUBLIC;
