package vn.eventbooking.catalog;

import com.fasterxml.jackson.annotation.JsonFormat;
import java.math.BigDecimal;
import java.net.URI;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.web.server.ResponseStatusException;

@Repository
class CatalogQuery {
    enum Scope {
        LEGACY, PUBLIC, DEMO_ONLY;

        String visibility() {
            return this == LEGACY ? null : name();
        }
    }

    record Event(UUID eventId, String name) {}
    record Session(UUID sessionId, Instant startsAt) {}
    record EventCard(UUID eventId, String name, String imageUrl, Instant nextStartsAt,
                     @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal priceFrom) {}
    record EventDetail(UUID eventId, String name, String imageUrl, Instant nextStartsAt,
                       @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal priceFrom, List<Session> sessions) {
        EventDetail(EventCard card, List<Session> sessions) {
            this(card.eventId(), card.name(), card.imageUrl(), card.nextStartsAt(), card.priceFrom(), sessions);
        }
    }
    record Seat(UUID seatId, String seatNumber, @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal price,
                String currency, String status) {}
    record SessionSeats(UUID sessionId, String saleStatus, Instant serverNow, List<Seat> seats) {}

    private static final String CARD_QUERY = """
            SELECT e.id, e.name, e.image_url, min(s.starts_at) AS next_start,
                min(ss.price) FILTER (WHERE s.sale_status='OPEN') AS price_from
            FROM booking_app.events e
            LEFT JOIN booking_app.event_sessions s ON s.event_id=e.id AND s.starts_at>?
            LEFT JOIN booking_app.session_seats ss ON ss.session_id=s.id
            WHERE e.visibility=?
            """;

    private final JdbcTemplate db;
    private final Clock clock;

    CatalogQuery(JdbcTemplate db, Clock clock) {
        this.db = db;
        this.clock = clock;
    }

    List<Event> legacyEvents() {
        return db.query("SELECT id, name FROM booking_app.events ORDER BY name, id",
                (row, index) -> new Event(row.getObject("id", UUID.class), row.getString("name")));
    }

    List<Session> legacySessions(UUID eventId) {
        boolean exists = Boolean.TRUE.equals(db.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM booking_app.events WHERE id=?)", Boolean.class, eventId));
        if (!exists) {
            throw notFound();
        }
        return sessions(eventId, Scope.LEGACY, clock.instant());
    }

    List<EventCard> publicEvents() {
        return db.query(CARD_QUERY + """
                GROUP BY e.id
                HAVING min(s.starts_at) IS NOT NULL
                ORDER BY next_start, e.id
                """, (row, index) -> card(row), Timestamp.from(clock.instant()), Scope.PUBLIC.visibility());
    }

    EventDetail event(UUID eventId, Scope scope) {
        Instant now = clock.instant();
        var card = db.query(CARD_QUERY + " AND e.id=? GROUP BY e.id",
                (row, index) -> card(row), Timestamp.from(now), scope.visibility(), eventId)
                .stream().findFirst().orElseThrow(CatalogQuery::notFound);
        return new EventDetail(card, sessions(eventId, scope, now));
    }

    private List<Session> sessions(UUID eventId, Scope scope, Instant now) {
        return db.query("""
                SELECT s.id, s.starts_at FROM booking_app.event_sessions s
                JOIN booking_app.events e ON e.id=s.event_id
                WHERE s.event_id=? AND s.sale_status='OPEN' AND s.starts_at>?
                    AND (?::varchar IS NULL OR e.visibility=?)
                ORDER BY s.starts_at, s.id
                """, (row, index) -> new Session(row.getObject("id", UUID.class), row.getTimestamp("starts_at").toInstant()),
                eventId, Timestamp.from(now), scope.visibility(), scope.visibility());
    }

    SessionSeats seats(UUID sessionId, Scope scope) {
        Instant now = clock.instant();
        return db.query("""
                SELECT s.sale_status, s.starts_at, p.id AS seat_id, p.seat_number, ss.price,
                    CASE WHEN ss.status='HELD' AND b.status='PENDING_PAYMENT' AND b.expires_at<=?
                         THEN 'AVAILABLE' ELSE ss.status END AS seat_status
                FROM booking_app.event_sessions s
                LEFT JOIN booking_app.events e ON e.id=s.event_id
                LEFT JOIN booking_app.session_seats ss ON ss.session_id=s.id
                LEFT JOIN booking_app.seats p ON p.id=ss.seat_id
                LEFT JOIN booking_app.bookings b ON b.id=ss.current_booking_id
                WHERE s.id=? AND (?::varchar IS NULL OR e.visibility=?)
                ORDER BY p.seat_number, p.id
                """, rows -> {
                    if (!rows.next()) {
                        throw notFound();
                    }
                    String saleStatus = rows.getTimestamp("starts_at").toInstant().isAfter(now)
                            ? rows.getString("sale_status") : "CLOSED";
                    if (scope != Scope.LEGACY && "CLOSED".equals(saleStatus)) {
                        return new SessionSeats(sessionId, saleStatus, now, List.of());
                    }
                    var seats = new ArrayList<Seat>();
                    do {
                        UUID seatId = rows.getObject("seat_id", UUID.class);
                        if (seatId != null) {
                            seats.add(new Seat(seatId, rows.getString("seat_number"), rows.getBigDecimal("price"),
                                    "VND", rows.getString("seat_status")));
                        }
                    } while (rows.next());
                    return new SessionSeats(sessionId, saleStatus, now, seats);
                }, Timestamp.from(now), sessionId, scope.visibility(), scope.visibility());
    }

    private static EventCard card(ResultSet row) throws SQLException {
        Timestamp next = row.getTimestamp("next_start");
        return new EventCard(row.getObject("id", UUID.class), row.getString("name"),
                safeImageUrl(row.getString("image_url")), next == null ? null : next.toInstant(),
                row.getBigDecimal("price_from"));
    }

    private static String safeImageUrl(String value) {
        if (value == null) {
            return null;
        }
        try {
            URI uri = URI.create(value);
            boolean local = value.startsWith("/") && !value.startsWith("//") && uri.getRawAuthority() == null;
            boolean secureRemote = "https".equalsIgnoreCase(uri.getScheme())
                    && uri.getHost() != null && uri.getRawUserInfo() == null;
            return local || secureRemote ? value : null;
        } catch (IllegalArgumentException invalidUri) {
            return null;
        }
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
}
