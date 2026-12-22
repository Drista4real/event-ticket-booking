package vn.eventbooking.admin;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import vn.eventbooking.admin.AdminStopSalesService.Decision;
import vn.eventbooking.booking.api.ApiIds;
import vn.eventbooking.catalog.CoverUrls;
import vn.eventbooking.inventory.SessionSeatCounts;

@Repository
class AdminEventsQuery {
    enum SaleStatus { OPEN, CLOSED, STOPPED }

    record Organizer(UUID subject, String displayName) {}
    record Event(UUID eventId, String name, Organizer organizer, SaleStatus saleStatus) {}
    record Cover(UUID version, String imageUrl) {}
    record Detail(UUID eventId, String name, Organizer organizer, SaleStatus saleStatus, Instant asOf,
                  List<Session> sessions, Stop stop, long revision, List<Decision> history, Cover cover) {}
    record Session(UUID sessionId, Instant startsAt, SaleStatus saleStatus, long available, long held, long sold,
                   boolean eligibleIfReopened) {}
    record Stop(UUID eventId, UUID adminSubject, Instant stoppedAt, String reason) {
        static Stop read(UUID eventId, ResultSet row) throws SQLException {
            UUID actor = row.getObject("admin_subject", UUID.class);
            return actor == null ? null : new Stop(eventId, actor,
                    row.getObject("decided_at", OffsetDateTime.class).toInstant(), row.getString("reason"));
        }
    }

    private static final String EVENT_SOURCE = """
            FROM booking_app.events e
            LEFT JOIN booking_app.organizer_events o ON o.id=e.id AND o.state='PUBLISHED'
            LEFT JOIN booking_app.organizer_accounts a ON a.subject=o.owner_subject
            LEFT JOIN booking_app.current_event_sales_decisions d ON d.event_id=e.id
            """;

    private final JdbcTemplate jdbc;
    private final Clock clock;

    AdminEventsQuery(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    List<Event> search(String query) {
        String sql = """
                SELECT e.id AS event_id, e.name, o.owner_subject, a.display_name,
                    CASE WHEN d.kind='STOP' THEN 'STOPPED'
                         WHEN EXISTS (SELECT 1 FROM booking_app.event_sessions s
                                      WHERE s.event_id=e.id AND s.sale_status='OPEN' AND s.starts_at>?)
                         THEN 'OPEN' ELSE 'CLOSED' END AS sale_status
                """ + EVENT_SOURCE + "WHERE e.visibility='PUBLIC'\n";
        var args = new ArrayList<Object>();
        args.add(OffsetDateTime.ofInstant(now(), ZoneOffset.UTC));
        if (ApiIds.isUuid(query)) {
            sql += "AND e.id=?\n";
            args.add(UUID.fromString(query));
        } else if (!query.isEmpty()) {
            sql += "AND strpos(lower(e.name), lower(?)) > 0\n";
            args.add(query);
        }

        return jdbc.query(sql + "ORDER BY e.name, e.id", (row, index) -> new Event(
                row.getObject("event_id", UUID.class), row.getString("name"), organizer(row),
                SaleStatus.valueOf(row.getString("sale_status"))), args.toArray());
    }

    // Read both queries on the same snapshot without joining every decision to every session.
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Optional<Detail> detail(UUID eventId) {
        Instant asOf = now();
        return jdbc.query("""
                SELECT e.id AS event_id, e.name, o.owner_subject, a.display_name,
                    e.image_url, c.version AS cover_version,
                    d.kind, COALESCE(d.revision, 0) AS revision, d.admin_subject, d.decided_at, d.reason,
                    s.id AS session_id, s.starts_at, s.sale_status,
                    counts.capacity, counts.held, counts.sold
                """ + EVENT_SOURCE + """
                LEFT JOIN booking_app.event_covers c ON c.event_id=e.id
                LEFT JOIN booking_app.event_sessions s ON s.event_id=e.id
                """ + SessionSeatCounts.JOIN + """
                WHERE e.visibility='PUBLIC' AND e.id=?
                ORDER BY s.starts_at, s.id
                """, rows -> rows.next() ? Optional.of(readDetail(rows, asOf, history(eventId))) : Optional.empty(),
                OffsetDateTime.ofInstant(asOf, ZoneOffset.UTC), eventId);
    }

    private List<Decision> history(UUID eventId) {
        return jdbc.query("""
                SELECT revision, kind, admin_subject, decided_at, reason
                FROM booking_app.event_sales_decisions WHERE event_id=? ORDER BY revision
                """, (row, index) -> Decision.read(eventId, row), eventId);
    }

    private static Detail readDetail(ResultSet rows, Instant asOf, List<Decision> history) throws SQLException {
        UUID eventId = rows.getObject("event_id", UUID.class);
        String name = rows.getString("name");
        Organizer organizer = organizer(rows);
        Cover cover = new Cover(rows.getObject("cover_version", UUID.class),
                CoverUrls.safeImageUrl(rows.getString("image_url")));
        long revision = rows.getLong("revision");
        Stop stop = "STOP".equals(rows.getString("kind")) ? Stop.read(eventId, rows) : null;
        SaleStatus eventStatus = stop == null ? SaleStatus.CLOSED : SaleStatus.STOPPED;
        var sessions = new ArrayList<Session>();
        do {
            UUID id = rows.getObject("session_id", UUID.class);
            if (id == null) break;
            Instant startsAt = rows.getObject("starts_at", OffsetDateTime.class).toInstant();
            boolean eligible = "OPEN".equals(rows.getString("sale_status")) && startsAt.isAfter(asOf);
            boolean open = stop == null && eligible;
            SaleStatus sessionStatus = open ? SaleStatus.OPEN : SaleStatus.CLOSED;
            if (open) eventStatus = SaleStatus.OPEN;
            var seats = SessionSeatCounts.read(rows);
            sessions.add(new Session(id, startsAt, sessionStatus, seats.available(), seats.held(), seats.sold(), eligible));
        } while (rows.next());
        return new Detail(eventId, name, organizer, eventStatus, asOf, List.copyOf(sessions), stop, revision, List.copyOf(history), cover);
    }

    private static Organizer organizer(ResultSet row) throws SQLException {
        UUID subject = row.getObject("owner_subject", UUID.class);
        return subject == null ? null : new Organizer(subject, row.getString("display_name"));
    }

    private Instant now() {
        return clock.instant().truncatedTo(ChronoUnit.MICROS);
    }
}
