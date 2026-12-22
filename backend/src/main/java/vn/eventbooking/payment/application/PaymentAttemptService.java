package vn.eventbooking.payment.application;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import vn.eventbooking.booking.application.SeatExpiryService;
import vn.eventbooking.booking.application.SeatHoldReceipt;
import vn.eventbooking.booking.persistence.BookingWriter;
import vn.eventbooking.inventory.SessionSeat;
import vn.eventbooking.inventory.SessionSeatRepository;

@Service
public class PaymentAttemptService {
    public record Attempt(UUID attemptId, BigDecimal amount, String currency, String status, Instant expiresAt) {}
    public record Opened(Attempt attempt, boolean created) {}
    public record Ticket(UUID ticketId, UUID sessionId, UUID seatId, String seatNumber) {}
    public record Review(String reference, String reason) {}
    public record Summary(UUID bookingId, String bookingStatus, Instant expiresAt, List<Attempt> attempts,
                          List<Ticket> tickets, List<String> reviewReferences, List<Review> reviews, boolean canRetry) {}

    private final JdbcTemplate jdbc;
    private final SessionSeatRepository inventory;
    private final SeatExpiryService expiry;
    private final BookingWriter bookings;
    private final Clock clock;

    public PaymentAttemptService(JdbcTemplate jdbc, SessionSeatRepository inventory, SeatExpiryService expiry,
                                BookingWriter bookings, Clock clock) {
        this.jdbc = jdbc;
        this.inventory = inventory;
        this.expiry = expiry;
        this.bookings = bookings;
        this.clock = clock;
    }

    private record Locked(List<SessionSeat> seats, SeatHoldReceipt order) {
        boolean eligible() {
            return "PENDING_PAYMENT".equals(order.status()) && seats.size() == order.items().size()
                    && seats.stream().allMatch(seat -> seat.heldBy(order.bookingId()));
        }
    }

    private Locked lock(UUID owner, UUID booking) {
        var seats = inventory.lockSeatsForBooking(owner, booking);
        if (seats.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        expiry.expireIfDue(seats, booking, clock.instant().truncatedTo(ChronoUnit.MICROS));
        return new Locked(seats, bookings.receipt(booking));
    }

    private record KeyedAttempt(String key, Attempt value) {}

    private List<KeyedAttempt> attempts(UUID booking, Instant expires) {
        return jdbc.query("""
                SELECT request_key, id, amount, currency, status FROM booking_app.payment_attempts
                WHERE booking_id=? ORDER BY id
                """, (r, n) -> new KeyedAttempt(r.getString("request_key"), new Attempt(r.getObject("id", UUID.class),
                r.getBigDecimal("amount"), r.getString("currency"), r.getString("status"), expires)), booking);
    }

    // A rejected new attempt can still have expired the old hold.
    @Transactional(noRollbackFor = ResponseStatusException.class)
    public Opened open(UUID owner, UUID booking, String key) {
        Locked current = lock(owner, booking);
        if (key == null || key.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "MISSING_KEY");
        Instant expires = current.order().expiresAt();
        List<KeyedAttempt> previous = attempts(booking, expires);
        for (var prior : previous) {
            if (prior.key().equals(key)) return new Opened(prior.value(), false);
        }
        if (!current.eligible()) throw new ResponseStatusException(HttpStatus.CONFLICT, "HOLD_UNAVAILABLE");
        if (previous.stream().anyMatch(a -> "PENDING".equals(a.value().status()))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "PAYMENT_PENDING");
        }
        Attempt attempt = jdbc.queryForObject("""
                INSERT INTO booking_app.payment_attempts(booking_id, request_key, amount, currency, status)
                VALUES (?, ?, ?, 'VND', 'PENDING') RETURNING id, amount, currency, status
                """, (r, n) -> new Attempt(r.getObject("id", UUID.class), r.getBigDecimal("amount"),
                r.getString("currency"), r.getString("status"), expires), booking, key, current.order().total());
        return new Opened(attempt, true);
    }

    @Transactional
    public Summary summary(UUID owner, UUID booking) {
        Locked current = lock(owner, booking);
        var order = current.order();
        var attempts = attempts(booking, order.expiresAt()).stream().map(KeyedAttempt::value).toList();
        var tickets = jdbc.query("""
                SELECT t.id, s.session_id, s.seat_id, p.seat_number
                FROM booking_app.tickets t
                JOIN booking_app.session_seats s ON s.id=t.session_seat_id
                JOIN booking_app.seats p ON p.id=s.seat_id
                WHERE t.booking_id=? ORDER BY p.seat_number, s.id
                """, (r, n) -> new Ticket(r.getObject("id", UUID.class), r.getObject("session_id", UUID.class),
                r.getObject("seat_id", UUID.class), r.getString("seat_number")), booking);
        var reviews = jdbc.query("""
                SELECT DISTINCT r.reference,
                    CASE WHEN r.reason='HOLD_UNAVAILABLE' AND b.status='EXPIRED' THEN 'HOLD_EXPIRED'
                         ELSE r.reason END AS reason
                FROM booking_app.payment_reviews r
                JOIN booking_app.payment_receipts p ON p.reference=r.reference
                JOIN booking_app.payment_attempts a ON a.id=p.attempt_id
                JOIN booking_app.bookings b ON b.id=a.booking_id
                WHERE a.booking_id=? AND p.reported_booking=CAST(? AS text) AND p.amount=a.amount AND p.currency=a.currency
                    AND p.outcome='SUCCESS' AND r.reason IN ('HOLD_EXPIRED','HOLD_UNAVAILABLE','EXTRA_PAYMENT')
                ORDER BY r.reference, reason
                """, (r, n) -> new Review(r.getString("reference"), r.getString("reason")), booking, booking);
        var references = reviews.stream().map(Review::reference).distinct().toList();
        return new Summary(booking, order.status(), order.expiresAt(), attempts, tickets, references, reviews,
                current.eligible() && attempts.stream().noneMatch(a -> "PENDING".equals(a.status())));
    }
}
