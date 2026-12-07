package vn.eventbooking.catalog;

import com.fasterxml.jackson.annotation.JsonFormat;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
class SessionSeatsController {
    private final JdbcTemplate db;
    private final Clock clock;

    SessionSeatsController(JdbcTemplate db, Clock clock) {
        this.db = db;
        this.clock = clock;
    }

    record Seat(UUID seatId, String seatNumber, @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal price,
                String currency, String status) {}
    record SessionSeats(UUID sessionId, String saleStatus, Instant serverNow, List<Seat> seats) {}

    @GetMapping("/api/v1/sessions/{sessionId}/seats")
    SessionSeats seats(@PathVariable UUID sessionId) {
        Instant now = clock.instant();
        return db.query("""
                SELECT s.sale_status, s.starts_at, p.id AS seat_id, p.seat_number, ss.price,
                    CASE WHEN ss.status='HELD' AND b.status='PENDING_PAYMENT' AND b.expires_at<=?
                         THEN 'AVAILABLE' ELSE ss.status END AS seat_status
                FROM booking_app.event_sessions s
                LEFT JOIN booking_app.session_seats ss ON ss.session_id=s.id
                LEFT JOIN booking_app.seats p ON p.id=ss.seat_id
                LEFT JOIN booking_app.bookings b ON b.id=ss.current_booking_id
                WHERE s.id=? ORDER BY p.seat_number, p.id
                """, rows -> {
            if (!rows.next()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
            String status = rows.getTimestamp("starts_at").toInstant().isAfter(now)
                    ? rows.getString("sale_status") : "CLOSED";
            var seats = new ArrayList<Seat>();
            do {
                UUID seatId = rows.getObject("seat_id", UUID.class);
                if (seatId != null) {
                    seats.add(new Seat(seatId, rows.getString("seat_number"), rows.getBigDecimal("price"),
                            "VND", rows.getString("seat_status")));
                }
            } while (rows.next());
            return new SessionSeats(sessionId, status, now, seats);
        }, Timestamp.from(now), sessionId);
    }
}
