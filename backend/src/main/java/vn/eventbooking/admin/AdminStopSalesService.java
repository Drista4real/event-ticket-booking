package vn.eventbooking.admin;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
class AdminStopSalesService {
    record Result(boolean created, AdminEventsQuery.Stop decision) {}

    private final JdbcTemplate jdbc;
    private final Clock clock;

    AdminStopSalesService(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Result stop(UUID eventId, UUID admin, String reason) {
        var locked = jdbc.query("""
                SELECT id FROM booking_app.events WHERE id=? AND visibility='PUBLIC' FOR UPDATE
                """, (row, index) -> row.getObject("id", UUID.class), eventId);
        if (locked.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }

        // Use a new statement so a decision committed while this transaction waited is visible.
        var prior = jdbc.query("""
                SELECT admin_subject, stopped_at, reason FROM booking_app.event_sales_stops WHERE event_id=?
                """, row -> row.next() ? AdminEventsQuery.Stop.read(eventId, row) : null, eventId);
        if (prior != null) {
            return new Result(false, prior);
        }

        var stoppedAt = clock.instant().truncatedTo(ChronoUnit.MICROS);
        jdbc.update("""
                INSERT INTO booking_app.event_sales_stops (event_id, admin_subject, stopped_at, reason)
                VALUES (?, ?, ?, ?)
                """, eventId, admin, OffsetDateTime.ofInstant(stoppedAt, ZoneOffset.UTC), reason);
        return new Result(true, new AdminEventsQuery.Stop(eventId, admin, stoppedAt, reason));
    }
}
