package vn.eventbooking.booking.persistence;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class BookingWriter {
    private final JdbcTemplate jdbc;

    public BookingWriter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public UUID insertPending(UUID customerId, UUID sessionSeatId, BigDecimal price,
                              Instant heldAt, Instant expiresAt) {
        UUID bookingId = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO booking_app.bookings (id, customer_id, status, held_at, expires_at)
                VALUES (?, ?, 'PENDING_PAYMENT', ?, ?)
                """, bookingId, customerId, Timestamp.from(heldAt), Timestamp.from(expiresAt));
        jdbc.update("""
                INSERT INTO booking_app.booking_items (id, booking_id, session_seat_id, booked_price)
                VALUES (?, ?, ?, ?)
                """, UUID.randomUUID(), bookingId, sessionSeatId, price);
        return bookingId;
    }
}
