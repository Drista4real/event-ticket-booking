package vn.eventbooking.payment.application;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.eventbooking.booking.application.SeatExpiryService;
import vn.eventbooking.booking.persistence.BookingWriter;
import vn.eventbooking.inventory.SessionSeatRepository;
import vn.eventbooking.payment.persistence.PaymentReviewRepository;
import vn.eventbooking.payment.gateway.GatewayResult;
import vn.eventbooking.payment.gateway.MockPaymentGateway.Outcome;

@Service
public class PaymentResultService {
    private record Target(UUID booking, UUID customer, BigDecimal amount, String currency) {}

    private final JdbcTemplate jdbc;
    private final SessionSeatRepository seats;
    private final SeatExpiryService expiry;
    private final BookingWriter bookings;
    private final Clock clock;
    private final PaymentReviewRepository reviews;

    public PaymentResultService(JdbcTemplate jdbc, SessionSeatRepository seats, SeatExpiryService expiry,
                                BookingWriter bookings, Clock clock, PaymentReviewRepository reviews) {
        this.jdbc = jdbc;
        this.seats = seats;
        this.expiry = expiry;
        this.bookings = bookings;
        this.clock = clock;
        this.reviews = reviews;
    }

    @Transactional
    public void receive(GatewayResult event) {
        if (event.outcome() == Outcome.PENDING) return;
        var target = jdbc.query("""
                SELECT a.booking_id, b.customer_id, a.amount, a.currency FROM booking_app.payment_attempts a
                JOIN booking_app.bookings b ON b.id=a.booking_id WHERE a.id=?
                """, (r, n) -> new Target(r.getObject(1, UUID.class), r.getObject(2, UUID.class),
                r.getBigDecimal(3), r.getString(4)), event.attemptId()).stream().findFirst();

        if (target.isEmpty()) {
            if (insertReceipt(event, null)) reviews.record(event, "UNKNOWN_ATTEMPT");
            else checkReplay(event);
            return;
        }
        Target attempt = target.get();
        // Lock historical rows in the same order as a new hold, even after some were reclaimed.
        var group = seats.lockSeatsForBooking(attempt.customer(), attempt.booking());
        if (group.isEmpty()) throw new IllegalStateException("Payment has no booking items");
        if (!insertReceipt(event, event.attemptId())) {
            checkReplay(event);
            return;
        }
        if (!attempt.booking().equals(event.bookingId()) || attempt.amount().compareTo(event.amount()) != 0
                || !attempt.currency().equals(event.currency())) {
            reviews.record(event, "RESULT_MISMATCH");
            return;
        }
        if (event.outcome() == Outcome.FAILED) {
            jdbc.update("UPDATE booking_app.payment_attempts SET status='FAILED' WHERE id=? AND status='PENDING'", event.attemptId());
            return;
        }

        var now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        expiry.expireIfDue(group, attempt.booking(), now);
        var order = bookings.receipt(attempt.booking());
        jdbc.update("UPDATE booking_app.payment_attempts SET status='SUCCESS' WHERE id=?", event.attemptId());
        if (!"PENDING_PAYMENT".equals(order.status()) || !now.isBefore(order.expiresAt())
                || group.size() != order.items().size() || order.total().compareTo(attempt.amount()) != 0
                || group.stream().anyMatch(seat -> !seat.heldBy(attempt.booking()))) {
            String reason = switch (order.status()) {
                case "EXPIRED" -> "HOLD_EXPIRED";
                case "CONFIRMED" -> "EXTRA_PAYMENT";
                default -> "HOLD_UNAVAILABLE";
            };
            reviews.record(event, reason);
            return;
        }

        group.forEach(seat -> seat.sellTo(attempt.booking()));
        jdbc.update("UPDATE booking_app.bookings SET status='CONFIRMED' WHERE id=?", attempt.booking());
        jdbc.update("UPDATE booking_app.payment_receipts SET applied_booking_id=? WHERE reference=?", attempt.booking(), event.reference());
        int issued = jdbc.update("""
                INSERT INTO booking_app.tickets(booking_id, session_seat_id)
                SELECT booking_id, session_seat_id FROM booking_app.booking_items WHERE booking_id=?
                """, attempt.booking());
        if (issued != group.size()) throw new IllegalStateException("Incomplete ticket issue");
    }

    private boolean insertReceipt(GatewayResult e, UUID linkedAttempt) {
        return jdbc.update("""
                INSERT INTO booking_app.payment_receipts(reference, attempt_id, reported_attempt, reported_booking,
                    outcome, amount, currency, gateway_at, verified_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (reference) DO NOTHING
                """, e.reference(), linkedAttempt, e.attemptId().toString(), e.bookingId().toString(),
                e.outcome().name(), e.amount(), e.currency(), Timestamp.from(e.gatewayAt()), Timestamp.from(clock.instant())) == 1;
    }

    private void checkReplay(GatewayResult e) {
        boolean same = Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT reported_attempt=? AND reported_booking=? AND outcome=? AND amount=? AND currency=?
                    AND gateway_at=? FROM booking_app.payment_receipts WHERE reference=?
                """, Boolean.class, e.attemptId().toString(), e.bookingId().toString(), e.outcome().name(),
                e.amount(), e.currency(), Timestamp.from(e.gatewayAt()), e.reference()));
        if (!same) reviews.record(e, "CONFLICTING_RESULT");
    }
}
