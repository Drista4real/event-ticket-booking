package vn.eventbooking.catalog;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.web.server.ResponseStatusException;

@Repository
class CatalogQuery {
    static final class EventSalesStopped extends RuntimeException {}

    enum Scope {
        LEGACY, PUBLIC, DEMO_ONLY;

        String visibility() {
            return this == LEGACY ? null : name();
        }
    }

    record Event(UUID eventId, String name) {}
    record Session(UUID sessionId, Instant startsAt,
                   @JsonInclude(JsonInclude.Include.NON_NULL)
                   @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal priceVnd) {}
    record ShowTime(UUID sessionId, Instant startsAt) {}
    record EventCard(UUID eventId, String name, String imageUrl, Instant nextStartsAt,
                     @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal priceFrom,
                     @JsonInclude(JsonInclude.Include.NON_NULL) String location,
                     @JsonInclude(JsonInclude.Include.NON_NULL) String category,
                     @JsonInclude(JsonInclude.Include.NON_NULL) String city,
                     @JsonInclude(JsonInclude.Include.NON_NULL) String address, List<ShowTime> sessions) {}
    record EventDetail(UUID eventId, String name, String imageUrl, Instant nextStartsAt,
                       @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal priceFrom, List<Session> sessions,
                       @JsonInclude(JsonInclude.Include.NON_NULL) String description,
                       @JsonInclude(JsonInclude.Include.NON_NULL) String location,
                       @JsonInclude(JsonInclude.Include.NON_NULL) String category,
                       @JsonInclude(JsonInclude.Include.NON_NULL) String city,
                       @JsonInclude(JsonInclude.Include.NON_NULL) String address) {
        EventDetail(EventCard card, List<Session> sessions, String description) {
            this(card.eventId(), card.name(), card.imageUrl(), card.nextStartsAt(), card.priceFrom(), sessions,
                    description, card.location(), card.category(), card.city(), card.address());
        }
    }
    record Cover(String contentType, byte[] content) {}
    record Seat(UUID seatId, String seatNumber, @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal price,
                String currency, String status) {}
    record SessionSeats(UUID sessionId, String saleStatus, Instant serverNow, List<Seat> seats) {}

    private static final String IS_STOPPED = """
            EXISTS (SELECT 1 FROM booking_app.current_event_sales_decisions st
                    WHERE st.event_id=e.id AND st.kind='STOP')""";
    private static final String CARD_QUERY = """
            SELECT e.id, e.name, e.image_url,
                COALESCE(o.category, e.category) AS category, COALESCE(o.city, e.city) AS city,
                COALESCE(o.address, e.address) AS address, COALESCE(o.location, e.location) AS location,
                COALESCE(min(s.starts_at) FILTER (WHERE s.sale_status='OPEN'), min(s.starts_at)) AS next_start,
                min(ss.price) FILTER (WHERE s.sale_status='OPEN') AS price_from,
            """ + IS_STOPPED + """
             AS stopped
            FROM booking_app.events e
            LEFT JOIN booking_app.organizer_events o ON o.id=e.id AND o.state='PUBLISHED'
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
        return db.query("SELECT e.id, e.name FROM booking_app.events e WHERE NOT " + IS_STOPPED + " ORDER BY e.name, e.id",
                (row, index) -> new Event(row.getObject("id", UUID.class), row.getString("name")));
    }

    List<Session> legacySessions(UUID eventId) {
        db.query("SELECT " + IS_STOPPED + " AS stopped FROM booking_app.events e WHERE e.id=?",
                rows -> { requireAvailable(rows); return null; }, eventId);
        return sessions(eventId, Scope.LEGACY, clock.instant());
    }

    List<EventCard> publicEvents() {
        var now = Timestamp.from(clock.instant());
        var cards = new LinkedHashMap<UUID, EventCard>();
        // Aggregate prices before joining the open times. A seat must not multiply a show.
        db.query("WITH cards AS (" + CARD_QUERY + "AND NOT " + IS_STOPPED + """
                GROUP BY e.id, o.id
                HAVING min(s.starts_at) IS NOT NULL
            )
            SELECT c.*, s.id AS session_id, s.starts_at
            FROM cards c
            LEFT JOIN booking_app.event_sessions s
                ON s.event_id=c.id AND s.sale_status='OPEN' AND s.starts_at>?
            ORDER BY c.next_start, c.id, s.starts_at, s.id
            """, row -> {
            UUID id = row.getObject("id", UUID.class);
            EventCard item = cards.get(id);
            if (item == null) {
                item = card(row);
                cards.put(id, item);
            }
            UUID sessionId = row.getObject("session_id", UUID.class);
            if (sessionId != null) {
                item.sessions().add(new ShowTime(sessionId, row.getTimestamp("starts_at").toInstant()));
            }
        }, now, Scope.PUBLIC.visibility(), now);
        return List.copyOf(cards.values());
    }

    EventDetail event(UUID eventId, Scope scope) {
        Instant now = clock.instant();
        var card = db.query(CARD_QUERY + "AND e.id=? GROUP BY e.id, o.id", rows -> {
            requireAvailable(rows);
            return card(rows);
        }, Timestamp.from(now), scope.visibility(), eventId);
        String description = db.queryForObject("""
                SELECT COALESCE(o.description, e.description) FROM booking_app.events e
                LEFT JOIN booking_app.organizer_events o ON o.id=e.id AND o.state='PUBLISHED'
                WHERE e.id=?
                """, String.class, eventId);
        return new EventDetail(card, sessions(eventId, scope, now), description);
    }

    Cover publicCover(UUID eventId, UUID version) {
        return db.query("""
                SELECT cover.content_type, cover.content FROM booking_app.event_covers cover
                JOIN booking_app.events e ON e.id=cover.event_id
                WHERE e.id=? AND e.visibility='PUBLIC' AND cover.version=?
                    AND NOT
                """ + IS_STOPPED, (row, index) -> new Cover(row.getString("content_type"), row.getBytes("content")),
                eventId, version)
                .stream().findFirst().orElseThrow(CatalogQuery::notFound);
    }

    private List<Session> sessions(UUID eventId, Scope scope, Instant now) {
        return db.query("""
                SELECT s.id, s.starts_at, draft_slot.price_vnd FROM booking_app.event_sessions s
                JOIN booking_app.events e ON e.id=s.event_id
                LEFT JOIN booking_app.organizer_slots draft_slot
                    ON draft_slot.id=s.id AND draft_slot.event_id=e.id AND e.visibility='PUBLIC'
                WHERE s.event_id=? AND s.sale_status='OPEN' AND s.starts_at>?
                    AND (?::varchar IS NULL OR e.visibility=?)
                ORDER BY s.starts_at, s.id
                """, (row, index) -> new Session(row.getObject("id", UUID.class), row.getTimestamp("starts_at").toInstant(),
                row.getBigDecimal("price_vnd")),
                eventId, Timestamp.from(now), scope.visibility(), scope.visibility());
    }

    SessionSeats seats(UUID sessionId, Scope scope) {
        Instant now = clock.instant();
        return db.query("""
                SELECT s.sale_status, s.starts_at, p.id AS seat_id, p.seat_number, ss.price,
                    CASE WHEN ss.status='HELD' AND b.status='PENDING_PAYMENT' AND b.expires_at<=?
                         THEN 'AVAILABLE' ELSE ss.status END AS seat_status,
                """ + IS_STOPPED + """
                 AS stopped
                FROM booking_app.event_sessions s
                LEFT JOIN booking_app.events e ON e.id=s.event_id
                LEFT JOIN booking_app.organizer_slots draft_slot ON draft_slot.id=s.id AND draft_slot.event_id=e.id
                LEFT JOIN booking_app.session_seats ss ON ss.session_id=s.id
                LEFT JOIN booking_app.seats p ON p.id=ss.seat_id
                LEFT JOIN booking_app.bookings b ON b.id=ss.current_booking_id
                WHERE s.id=? AND (?::varchar IS NULL OR e.visibility=?)
                ORDER BY CASE WHEN draft_slot.id IS NOT NULL THEN length(p.seat_number) END, p.seat_number, p.id
                """, rows -> {
                    requireAvailable(rows);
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
                CoverUrls.safeImageUrl(row.getString("image_url")), next == null ? null : next.toInstant(),
                row.getBigDecimal("price_from"), row.getString("location"), row.getString("category"),
                row.getString("city"), row.getString("address"), new ArrayList<>());
    }

    private static void requireAvailable(ResultSet rows) throws SQLException {
        if (!rows.next()) {
            throw notFound();
        }
        if (rows.getBoolean("stopped")) {
            throw new EventSalesStopped();
        }
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
}
