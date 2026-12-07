\ir scope.sql

BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
\ir check-scope.sql

SELECT jsonb_build_object(
    'status', CASE WHEN :'demo_exists'::boolean THEN 'ready' ELSE 'absent' END,
    'projectRef', run.project_ref, 'runId', run.run_id, 'showDate', run.show_date,
    'counts', totals.counts,
    'scenarios', (
        SELECT jsonb_agg(jsonb_build_object(
            'scenario', event.scenario, 'eventId', event.id, 'name', event.name,
            'seats', COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                    'id', inventory.id, 'sessionId', session.id, 'startsAt', session.starts_at,
                    'saleStatus', session.sale_status, 'number', seat.seat_number, 'price', inventory.price,
                    'status', inventory.status, 'currentBookingId', owner.id, 'ownerRole', owner.role
                ) ORDER BY session.starts_at, seat.seat_number)
                FROM demo_inventory fixture JOIN booking_app.session_seats inventory ON inventory.id = fixture.id
                JOIN booking_app.event_sessions session ON session.id = inventory.session_id
                JOIN booking_app.seats seat ON seat.id = inventory.seat_id
                LEFT JOIN demo_bookings owner ON owner.id = inventory.current_booking_id
                WHERE fixture.event_id = event.id
            ), '[]'::jsonb),
            'orders', COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                    'bookingId', booking.id, 'ownerRole', booking.role, 'status', booking.status,
                    'expiresAt', booking.expires_at,
                    'tickets', COALESCE((SELECT jsonb_agg(ticket.id ORDER BY ticket.id)
                                         FROM booking_app.tickets ticket WHERE ticket.booking_id = booking.id), '[]'::jsonb),
                    'attempts', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                        'attemptId', attempt.id, 'status', attempt.status, 'amount', attempt.amount, 'currency', attempt.currency
                    ) ORDER BY attempt.id) FROM demo_attempts attempt WHERE attempt.booking_id = booking.id), '[]'::jsonb),
                    'receipts', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                        'reference', receipt.reference, 'outcome', receipt.outcome, 'amount', receipt.amount,
                        'currency', receipt.currency, 'appliedBookingId', receipt.applied_booking_id
                    ) ORDER BY receipt.reference) FROM demo_receipts receipt WHERE receipt.booking_id = booking.id), '[]'::jsonb)
                ) ORDER BY booking.id)
                FROM demo_bookings booking
                WHERE EXISTS (
                    SELECT 1 FROM booking_app.booking_items item
                    JOIN demo_inventory inventory ON inventory.id = item.session_seat_id
                    WHERE item.booking_id = booking.id AND inventory.event_id = event.id
                )
            ), '[]'::jsonb)
        ) ORDER BY event.scenario) FROM demo_events event
    )
)
FROM demo_run run CROSS JOIN demo_counts totals;

COMMIT;
