package vn.eventbooking.payment.persistence;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import vn.eventbooking.payment.gateway.GatewayResult;

@Repository
public class PaymentReviewRepository {
    private final JdbcTemplate jdbc;

    public PaymentReviewRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void record(GatewayResult event, String reason) {
        jdbc.update("""
                INSERT INTO booking_app.payment_reviews(reference, reason, evidence)
                VALUES (?, ?, jsonb_build_object('attemptId', ?::text, 'bookingId', ?::text, 'amount', ?::numeric,
                    'currency', ?::text, 'outcome', ?::text, 'gatewayAt', ?::text))
                ON CONFLICT (reference, reason, evidence) DO NOTHING
                """, event.reference(), reason, event.attemptId().toString(), event.bookingId().toString(),
                event.amount(), event.currency(), event.outcome().name(), event.gatewayAt().toString());
    }
}
