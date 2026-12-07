package vn.eventbooking.catalog;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/events")
class EventCatalogController {
    private final JdbcTemplate db;
    private final Clock clock;

    EventCatalogController(JdbcTemplate db, Clock clock) {
        this.db = db;
        this.clock = clock;
    }

    record Event(UUID eventId, String name) {}
    record Session(UUID sessionId, Instant startsAt) {}

    @GetMapping
    List<Event> events() {
        return db.query("SELECT id, name FROM booking_app.events ORDER BY name, id",
                (row, index) -> new Event(row.getObject("id", UUID.class), row.getString("name")));
    }

    @GetMapping("/{eventId}/sessions")
    List<Session> sessions(@PathVariable UUID eventId) {
        boolean exists = Boolean.TRUE.equals(db.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM booking_app.events WHERE id=?)", Boolean.class, eventId));
        if (!exists) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        return db.query("""
                SELECT id, starts_at FROM booking_app.event_sessions
                WHERE event_id=? AND sale_status='OPEN' AND starts_at>?
                ORDER BY starts_at, id
                """, (row, index) -> new Session(row.getObject("id", UUID.class),
                        row.getTimestamp("starts_at").toInstant()), eventId, Timestamp.from(clock.instant()));
    }
}
