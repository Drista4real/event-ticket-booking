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

    public PaymentResultService(JdbcTemplate jdbc, SessionSeatRepository seats, SeatExpiryService expiry,
                                BookingWriter bookings, Clock clock) {
        this.jdbc = jdbc;
        this.seats = seats;
        this.expiry = expiry;
        this.bookings = bookings;
        this.clock = clock;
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
            if (insertReceipt(event, null)) review(event, "UNKNOWN_ATTEMPT");
            else checkReplay(event);
            return;
        }
        Target attempt = target.get();
        // All booking transitions serialize on the historical session-seat row, including expiry and re-holds.
        var seat = seats.lockSeatForBooking(attempt.customer(), attempt.booking()).orElseThrow();
        if (!insertReceipt(event, event.attemptId())) {
            checkReplay(event);
            return;
        }
        if (!attempt.booking().equals(event.bookingId()) || attempt.amount().compareTo(event.amount()) != 0
                || !attempt.currency().equals(event.currency())) {
            review(event, "RESULT_MISMATCH");
            return;
        }
        if (event.outcome() == Outcome.FAILED) {
            jdbc.update("UPDATE booking_app.payment_attempts SET status='FAILED' WHERE id=? AND status='PENDING'", event.attemptId());
            return;
        }

        var now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        expiry.expireIfDue(seat, attempt.booking(), now);
        var order = bookings.receipt(attempt.booking());
        jdbc.update("UPDATE booking_app.payment_attempts SET status='SUCCESS' WHERE id=?", event.attemptId());
        if (!"PENDING_PAYMENT".equals(order.status()) || !now.isBefore(order.expiresAt())
                || !"HELD".equals(seat.status()) || !attempt.booking().equals(seat.currentBookingId())) {
            String reason = switch (order.status()) {
                case "EXPIRED" -> "HOLD_EXPIRED";
                case "CONFIRMED" -> "EXTRA_PAYMENT";
                default -> "HOLD_UNAVAILABLE";
            };
            review(event, reason);
            return;
        }

        seat.sellTo(attempt.booking());
        jdbc.update("UPDATE booking_app.bookings SET status='CONFIRMED' WHERE id=?", attempt.booking());
        jdbc.update("UPDATE booking_app.payment_receipts SET applied_booking_id=? WHERE reference=?", attempt.booking(), event.reference());
        jdbc.update("INSERT INTO booking_app.tickets(booking_id, session_seat_id) VALUES (?,?)", attempt.booking(), seat.id());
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
        if (!same) review(e, "CONFLICTING_RESULT");
    }

    private void review(GatewayResult e, String reason) {
        jdbc.update("""
                INSERT INTO booking_app.payment_reviews(reference, reason, evidence)
                VALUES (?, ?, jsonb_build_object('attemptId', ?::text, 'bookingId', ?::text, 'amount', ?::numeric,
                    'currency', ?::text, 'outcome', ?::text, 'gatewayAt', ?::text)) ON CONFLICT DO NOTHING
                """, e.reference(), reason, e.attemptId().toString(), e.bookingId().toString(), e.amount(),
                e.currency(), e.outcome().name(), e.gatewayAt().toString());
    }
}
