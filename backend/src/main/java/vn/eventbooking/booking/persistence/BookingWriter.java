package vn.eventbooking.booking.persistence;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import vn.eventbooking.booking.application.BookingDetail;
import vn.eventbooking.booking.application.BookingListEntry;
import vn.eventbooking.booking.application.SeatHoldReceipt;

@Repository
public class BookingWriter {
    private final JdbcTemplate jdbc;

    public BookingWriter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public boolean expirePending(UUID bookingId, Instant now) {
        return jdbc.update("""
                UPDATE booking_app.bookings SET status = 'EXPIRED'
                WHERE id = ? AND status = 'PENDING_PAYMENT' AND expires_at <= ?
                """, bookingId, Timestamp.from(now)) == 1;
    }

    public SeatHoldReceipt receipt(UUID bookingId) {
        return jdbc.queryForObject("""
                SELECT s.session_id, s.seat_id, p.seat_number, b.status, b.expires_at
                FROM booking_app.bookings b JOIN booking_app.booking_items i ON i.booking_id = b.id
                JOIN booking_app.session_seats s ON s.id = i.session_seat_id
                JOIN booking_app.seats p ON p.id = s.seat_id
                WHERE b.id = ?
                """, (row, index) -> new SeatHoldReceipt(bookingId, row.getObject("session_id", UUID.class),
                row.getObject("seat_id", UUID.class), row.getString("seat_number"), row.getString("status"),
                row.getTimestamp("expires_at").toInstant()), bookingId);
    }

    public BookingDetail detail(UUID bookingId, Instant now) {
        return jdbc.queryForObject("""
                SELECT s.session_id, s.seat_id, p.seat_number, b.status, b.expires_at,
                       COALESCE(e.name, 'Suất cũ') AS event_name, e.id AS event_id, e.visibility AS event_visibility,
                       EXISTS (SELECT 1 FROM booking_app.current_event_sales_decisions st
                               WHERE st.event_id=e.id AND st.kind='STOP')
                           AS event_sales_stopped,
                       es.starts_at, i.booked_price
                FROM booking_app.bookings b JOIN booking_app.booking_items i ON i.booking_id=b.id
                JOIN booking_app.session_seats s ON s.id=i.session_seat_id
                JOIN booking_app.seats p ON p.id=s.seat_id
                JOIN booking_app.event_sessions es ON es.id=s.session_id
                LEFT JOIN booking_app.events e ON e.id=es.event_id
                WHERE b.id=?
                """, (row, index) -> new BookingDetail(new SeatHoldReceipt(bookingId,
                row.getObject("session_id", UUID.class), row.getObject("seat_id", UUID.class),
                row.getString("seat_number"), row.getString("status"), row.getTimestamp("expires_at").toInstant()),
                row.getString("event_name"), row.getObject("event_id", UUID.class),
                row.getString("event_visibility"), row.getBoolean("event_sales_stopped"),
                row.getTimestamp("starts_at").toInstant(),
                row.getBigDecimal("booked_price"), "VND", now), bookingId);
    }

    public List<BookingListEntry> findByCustomer(UUID customerId, Instant now) {
        return jdbc.query("""
                SELECT b.id, COALESCE(e.name, 'Suất cũ') AS event_name, es.id AS session_id, es.starts_at,
                       s.seat_id, p.seat_number, i.booked_price, b.expires_at,
                       CASE WHEN b.status='PENDING_PAYMENT' AND b.expires_at<=? THEN 'EXPIRED'
                            ELSE b.status END AS status,
                       CASE WHEN t.id IS NULL THEN 0 ELSE 1 END AS ticket_count
                FROM booking_app.bookings b
                JOIN booking_app.booking_items i ON i.booking_id=b.id
                JOIN booking_app.session_seats s ON s.id=i.session_seat_id
                JOIN booking_app.seats p ON p.id=s.seat_id
                JOIN booking_app.event_sessions es ON es.id=s.session_id
                LEFT JOIN booking_app.events e ON e.id=es.event_id
                LEFT JOIN booking_app.tickets t ON t.booking_id=b.id
                WHERE b.customer_id=?
                ORDER BY b.held_at DESC, b.id DESC
                """, (row, index) -> new BookingListEntry(row.getObject("id", UUID.class), row.getString("event_name"),
                row.getObject("session_id", UUID.class), row.getTimestamp("starts_at").toInstant(),
                row.getObject("seat_id", UUID.class), row.getString("seat_number"), row.getBigDecimal("booked_price"),
                "VND", row.getTimestamp("expires_at").toInstant(), row.getString("status"),
                row.getInt("ticket_count")), Timestamp.from(now), customerId);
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
