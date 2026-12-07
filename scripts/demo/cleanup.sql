\ir scope.sql

\if :demo_apply
    BEGIN;
    SET LOCAL lock_timeout = '5s';
    -- Keep validation and deletes consistent while the demo app can still be running.
    LOCK TABLE booking_app.events, booking_app.event_sessions, booking_app.seats, booking_app.session_seats,
        booking_app.bookings, booking_app.booking_items, booking_app.payment_attempts,
        booking_app.payment_receipts, booking_app.payment_reviews, booking_app.tickets IN SHARE ROW EXCLUSIVE MODE;
    \set demo_status applied
\else
    BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
    \set demo_status preview
\endif

\ir check-scope.sql
SELECT counts AS demo_before FROM demo_counts \gset

\if :demo_apply
    -- Keep the booking IDs after their inventory links are removed.
    CREATE TEMP TABLE demo_delete_bookings ON COMMIT DROP AS SELECT booking_id FROM demo_booking_ids;

    DELETE FROM booking_app.payment_reviews review USING demo_receipts receipt WHERE review.reference = receipt.reference;
    DELETE FROM booking_app.payment_receipts actual USING demo_receipts receipt WHERE actual.reference = receipt.reference;
    DELETE FROM booking_app.tickets ticket USING demo_delete_bookings scope WHERE ticket.booking_id = scope.booking_id;
    DELETE FROM booking_app.payment_attempts attempt USING demo_delete_bookings scope WHERE attempt.booking_id = scope.booking_id;
    DELETE FROM booking_app.booking_items item USING demo_delete_bookings scope WHERE item.booking_id = scope.booking_id;
    DELETE FROM booking_app.bookings booking USING demo_delete_bookings scope WHERE booking.id = scope.booking_id;
    DELETE FROM booking_app.session_seats actual USING demo_inventory expected WHERE actual.id = expected.id;
    DELETE FROM booking_app.event_sessions actual USING demo_sessions expected WHERE actual.id = expected.id;
    DELETE FROM booking_app.seats actual USING demo_seats expected WHERE actual.id = expected.id;
    DELETE FROM booking_app.events actual USING demo_events expected WHERE actual.id = expected.id;

    \ir check-scope.sql
\endif

SELECT jsonb_build_object(
    'status', :'demo_status', 'projectRef', run.project_ref, 'runId', run.run_id,
    'events', (SELECT jsonb_agg(id ORDER BY scenario) FROM demo_events),
    'counts', :'demo_before'::jsonb, 'remaining', totals.counts
) AS demo_report
FROM demo_run run CROSS JOIN demo_counts totals \gset

COMMIT;
SELECT :'demo_report';
