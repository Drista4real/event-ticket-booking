package vn.eventbooking.booking.persistence;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import vn.eventbooking.booking.application.BookingDetail;
import vn.eventbooking.booking.application.BookingListEntry;
import vn.eventbooking.booking.application.SeatHoldReceipt;
import vn.eventbooking.booking.application.SeatHoldReceipt.Item;
import vn.eventbooking.inventory.SessionSeat;
import vn.eventbooking.inventory.SessionSeatRepository;

@Repository
public class BookingWriter {
    private final JdbcTemplate jdbc;
    private final SessionSeatRepository inventory;

    public BookingWriter(JdbcTemplate jdbc, SessionSeatRepository inventory) {
        this.inventory = inventory;
        this.jdbc = jdbc;
    }

    public boolean expirePending(UUID bookingId, Instant now) {
        return jdbc.update("""
                UPDATE booking_app.bookings SET status = 'EXPIRED'
                WHERE id = ? AND status = 'PENDING_PAYMENT' AND expires_at <= ?
                """, bookingId, Timestamp.from(now)) == 1;
    }

    private static final String LINES = """
            SELECT b.id, b.status, b.expires_at, s.session_id, s.seat_id, p.seat_number, i.booked_price,
                   COALESCE(e.name, 'Suất cũ') AS event_name, e.id AS event_id, e.visibility,
                   es.starts_at, t.id IS NOT NULL AS ticketed
            FROM booking_app.bookings b
            JOIN booking_app.booking_items i ON i.booking_id=b.id
            JOIN booking_app.session_seats s ON s.id=i.session_seat_id
            JOIN booking_app.seats p ON p.id=s.seat_id
            JOIN booking_app.event_sessions es ON es.id=s.session_id
            LEFT JOIN booking_app.events e ON e.id=es.event_id
            LEFT JOIN booking_app.tickets t ON t.booking_id=b.id AND t.session_seat_id=s.id
            """;

    private record Line(UUID bookingId, UUID sessionId, String status, Instant expiresAt, Item item,
                        String eventName, UUID eventId, String visibility, Instant startsAt,
                        boolean ticketed) {}

    private static final RowMapper<Line> LINE = (r, n) -> new Line(
            r.getObject("id", UUID.class), r.getObject("session_id", UUID.class),
            r.getString("status"), r.getTimestamp("expires_at").toInstant(),
            new Item(r.getObject("seat_id", UUID.class), r.getString("seat_number"), r.getBigDecimal("booked_price")),
            r.getString("event_name"), r.getObject("event_id", UUID.class), r.getString("visibility"),
            r.getTimestamp("starts_at").toInstant(), r.getBoolean("ticketed"));

    private List<Line> lines(UUID bookingId) {
        return jdbc.query(LINES + "WHERE b.id=? ORDER BY p.seat_number, s.id", LINE, bookingId);
    }

    private static SeatHoldReceipt receipt(List<Line> lines) {
        var first = lines.getFirst();
        return new SeatHoldReceipt(first.bookingId(), first.sessionId(), first.item().seatId(),
                first.item().seatNumber(), first.status(), first.expiresAt(), lines.stream().map(Line::item).toList());
    }

    public SeatHoldReceipt receipt(UUID bookingId) {
        return receipt(lines(bookingId));
    }

    public BookingDetail detail(UUID bookingId, Instant now) {
        var lines = lines(bookingId);
        var event = lines.getFirst();
        var order = receipt(lines);
        boolean stopped = event.eventId() != null && inventory.hasSalesStop(event.eventId());
        return new BookingDetail(order, event.eventName(), event.eventId(), event.visibility(), stopped,
                event.startsAt(), order.total(), "VND", now);
    }

    public List<BookingListEntry> findByCustomer(UUID customerId, Instant now) {
        var orders = jdbc.query(LINES + """
                WHERE b.customer_id=? ORDER BY b.held_at DESC, b.id DESC, p.seat_number, s.id
                """, LINE, customerId).stream().collect(
                        Collectors.groupingBy(Line::bookingId, LinkedHashMap::new, Collectors.toList()));
        return orders.values().stream().map(lines -> {
            var order = receipt(lines);
            var event = lines.getFirst();
            boolean overdue = "PENDING_PAYMENT".equals(order.status()) && !order.expiresAt().isAfter(now);
            return new BookingListEntry(order.bookingId(), event.eventName(), order.sessionId(), event.startsAt(),
                    order.seatId(), order.seatNumber(), order.total(), "VND", order.expiresAt(),
                    overdue ? "EXPIRED" : order.status(), (int) lines.stream().filter(Line::ticketed).count(), order.items());
        }).toList();
    }

    public UUID insertPending(UUID customerId, List<SessionSeat> seats, Instant heldAt, Instant expiresAt) {
        UUID bookingId = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO booking_app.bookings (id, customer_id, status, held_at, expires_at)
                VALUES (?, ?, 'PENDING_PAYMENT', ?, ?)
                """, bookingId, customerId, Timestamp.from(heldAt), Timestamp.from(expiresAt));
        jdbc.batchUpdate("""
                INSERT INTO booking_app.booking_items (id, booking_id, session_seat_id, booked_price)
                VALUES (?, ?, ?, ?)
                """, seats, seats.size(), (statement, seat) -> {
            statement.setObject(1, UUID.randomUUID());
            statement.setObject(2, bookingId);
            statement.setObject(3, seat.id());
            statement.setBigDecimal(4, seat.price());
        });
        return bookingId;
    }
}
