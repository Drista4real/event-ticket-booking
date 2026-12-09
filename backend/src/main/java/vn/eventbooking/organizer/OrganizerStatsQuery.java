package vn.eventbooking.organizer;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.ResultSetExtractor;
import org.springframework.stereotype.Repository;
import org.springframework.web.server.ResponseStatusException;
import vn.eventbooking.inventory.SessionSeatCounts;

@Repository
class OrganizerStatsQuery {
    record Snapshot(Instant asOf, List<SessionStats> sessions) {}
    record SessionStats(UUID sessionId, Instant startsAt, long available, long held, long sold) {}

    private final JdbcTemplate jdbc;
    private final Clock clock;

    OrganizerStatsQuery(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    Snapshot read(UUID subject, UUID eventId) {
        Instant asOf = clock.instant().truncatedTo(ChronoUnit.MICROS);
        ResultSetExtractor<Snapshot> snapshot = rows -> readSnapshot(rows, asOf);
        return jdbc.query("""
                SELECT e.state, s.id AS session_id, s.starts_at, counts.capacity, counts.held, counts.sold
                FROM booking_app.organizer_accounts a
                LEFT JOIN booking_app.organizer_events e ON e.owner_subject=a.subject AND e.id=?
                LEFT JOIN booking_app.event_sessions s ON s.event_id=e.id AND e.state='PUBLISHED'
                """ + SessionSeatCounts.JOIN + """
                WHERE a.subject=?
                ORDER BY s.starts_at, s.id
                """, snapshot, eventId, OffsetDateTime.ofInstant(asOf, ZoneOffset.UTC), subject);
    }

    private static Snapshot readSnapshot(ResultSet rows, Instant asOf) throws SQLException {
        if (!rows.next()) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        String state = rows.getString("state");
        if (state == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        if (!"PUBLISHED".equals(state)) throw new ResponseStatusException(HttpStatus.CONFLICT, "EVENT_NOT_PUBLISHED");

        var sessions = new ArrayList<SessionStats>();
        do {
            UUID id = rows.getObject("session_id", UUID.class);
            if (id == null) break;
            Instant startsAt = rows.getObject("starts_at", OffsetDateTime.class).toInstant();
            var counts = SessionSeatCounts.read(rows);
            sessions.add(new SessionStats(id, startsAt, counts.available(), counts.held(), counts.sold()));
        } while (rows.next());
        return new Snapshot(asOf, List.copyOf(sessions));
    }
}
