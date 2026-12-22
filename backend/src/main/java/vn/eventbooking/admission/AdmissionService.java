package vn.eventbooking.admission;

import java.time.Clock;
import java.time.Duration;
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
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
class AdmissionService {
    record Entry(UUID code, Instant checkedInAt) {}
    record Session(UUID sessionId, Instant startsAt) {}
    record Event(String name, List<Session> sessions) {}
    record Result(String status, String seatNumber, Instant checkedInAt) {}
    private record Ticket(UUID id, String seat) {}

    private static final Duration WINDOW = Duration.ofHours(2);
    private static final String ACCESS = """
            FROM booking_app.events e
            LEFT JOIN booking_app.event_sessions s ON s.event_id=e.id
            WHERE e.id=? AND e.visibility='PUBLIC' AND (
                EXISTS (SELECT 1 FROM booking_app.admin_accounts WHERE subject=?)
                OR EXISTS (SELECT 1 FROM booking_app.organizer_events o
                           JOIN booking_app.organizer_accounts a ON a.subject=o.owner_subject
                           WHERE o.id=e.id AND o.state='PUBLISHED' AND a.subject=?))
            """;
    private static final String VALID_TICKET = """
            FROM booking_app.tickets t
            JOIN booking_app.bookings b ON b.id=t.booking_id AND b.status='CONFIRMED'
            JOIN booking_app.session_seats s ON s.id=t.session_seat_id
                AND s.status='SOLD' AND s.current_booking_id=b.id
            """;

    private final JdbcTemplate jdbc;
    private final Clock clock;

    AdmissionService(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    Entry entry(UUID owner, UUID ticket) {
        return jdbc.query("SELECT t.entry_code, c.checked_in_at " + VALID_TICKET + """
                LEFT JOIN booking_app.ticket_check_ins c ON c.ticket_id=t.id
                WHERE t.id=? AND b.customer_id=?
                """, (r, n) -> {
            var used = r.getObject("checked_in_at", OffsetDateTime.class);
            return used == null ? new Entry(r.getObject("entry_code", UUID.class), null)
                    : new Entry(null, used.toInstant());
        }, ticket, owner).stream().findFirst().orElseThrow(AdmissionService::notFound);
    }

    Event event(UUID actor, UUID event) {
        ResultSetExtractor<Event> extract = rows -> {
            if (!rows.next()) throw notFound();
            String name = rows.getString("name");
            var sessions = new ArrayList<Session>();
            do {
                var id = rows.getObject("id", UUID.class);
                if (id != null) sessions.add(new Session(id, rows.getObject("starts_at", OffsetDateTime.class).toInstant()));
            } while (rows.next());
            return new Event(name, sessions);
        };
        return jdbc.query("SELECT e.name, s.id, s.starts_at " + ACCESS + " ORDER BY s.starts_at, s.id",
                extract, event, actor, actor);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Result checkIn(UUID actor, UUID event, UUID session, UUID code) {
        Instant start = jdbc.query("SELECT s.starts_at " + ACCESS + " AND s.id=?",
                (r, n) -> r.getObject(1, OffsetDateTime.class).toInstant(), event, actor, actor, session)
                .stream().findFirst().orElseThrow(AdmissionService::notFound);
        Instant now = clock.instant();
        if (now.isBefore(start.minus(WINDOW))) throw conflict("TOO_EARLY");
        if (now.isAfter(start.plus(WINDOW))) throw conflict("TOO_LATE");

        Ticket ticket = jdbc.query("SELECT t.id, p.seat_number " + VALID_TICKET + """
                JOIN booking_app.seats p ON p.id=s.seat_id
                WHERE s.session_id=? AND t.entry_code=?
                """, (r, n) -> new Ticket(r.getObject(1, UUID.class), r.getString(2)), session, code)
                .stream().findFirst().orElseThrow(() -> conflict("INVALID_TICKET"));

        now = now.truncatedTo(ChronoUnit.MICROS);
        int admitted = jdbc.update("""
                INSERT INTO booking_app.ticket_check_ins(ticket_id, checked_by, checked_in_at)
                VALUES (?, ?, ?) ON CONFLICT (ticket_id) DO NOTHING
                """, ticket.id(), actor, OffsetDateTime.ofInstant(now, ZoneOffset.UTC));
        if (admitted == 1) return new Result("CHECKED_IN", ticket.seat(), now);

        // A new statement sees the winning gate's commit after waiting on the unique key.
        Instant first = jdbc.queryForObject("""
                SELECT checked_in_at FROM booking_app.ticket_check_ins WHERE ticket_id=?
                """, (r, n) -> r.getObject(1, OffsetDateTime.class).toInstant(), ticket.id());
        return new Result("ALREADY_USED", ticket.seat(), first);
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND);
    }

    private static ResponseStatusException conflict(String reason) {
        return new ResponseStatusException(HttpStatus.CONFLICT, reason);
    }
}
