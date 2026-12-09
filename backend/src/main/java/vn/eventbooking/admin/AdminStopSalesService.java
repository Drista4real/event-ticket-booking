package vn.eventbooking.admin;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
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
    enum Kind { STOP, REOPEN }
    enum ConflictCode { SALES_STATE_CHANGED, NO_ELIGIBLE_SESSION }

    static final class Conflict extends RuntimeException {
        private final ConflictCode code;

        Conflict(ConflictCode code) {
            super(code.name());
            this.code = code;
        }

        ConflictCode code() {
            return code;
        }
    }

    record Decision(UUID eventId, long revision, Kind kind, UUID adminSubject, Instant decidedAt, String reason) {
        static Decision read(UUID eventId, ResultSet row) throws SQLException {
            return new Decision(eventId, row.getLong("revision"), Kind.valueOf(row.getString("kind")),
                    row.getObject("admin_subject", UUID.class), row.getObject("decided_at", OffsetDateTime.class).toInstant(),
                    row.getString("reason"));
        }
    }
    record Result(boolean created, Decision decision) {}

    private final JdbcTemplate jdbc;
    private final Clock clock;

    AdminStopSalesService(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Result change(UUID eventId, UUID admin, String reason, long expectedRevision, Kind kind) {
        lockPublishedEvent(eventId);
        Decision prior = currentDecision(eventId);
        long revision = prior == null ? 0 : prior.revision();
        if (prior != null && prior.kind() == kind && revision - 1 == expectedRevision) {
            return new Result(false, prior);
        }
        if (revision != expectedRevision || (prior != null && prior.kind() == kind)
                || (prior == null && kind == Kind.REOPEN)) {
            throw new Conflict(ConflictCode.SALES_STATE_CHANGED);
        }

        var decidedAt = clock.instant().truncatedTo(ChronoUnit.MICROS);
        var decidedAtUtc = OffsetDateTime.ofInstant(decidedAt, ZoneOffset.UTC);
        if (kind == Kind.REOPEN && !hasEligibleSession(eventId, decidedAtUtc)) {
            throw new Conflict(ConflictCode.NO_ELIGIBLE_SESSION);
        }
        long nextRevision = revision + 1;
        jdbc.update("""
                INSERT INTO booking_app.event_sales_decisions (event_id, revision, kind, admin_subject, decided_at, reason)
                VALUES (?, ?, ?, ?, ?, ?)
                """, eventId, nextRevision, kind.name(), admin, decidedAtUtc, reason);
        return new Result(true, new Decision(eventId, nextRevision, kind, admin, decidedAt, reason));
    }

    private void lockPublishedEvent(UUID eventId) {
        var locked = jdbc.query("""
                SELECT id FROM booking_app.events WHERE id=? AND visibility='PUBLIC' FOR UPDATE
                """, (row, index) -> row.getObject("id", UUID.class), eventId);
        if (locked.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
    }

    private Decision currentDecision(UUID eventId) {
        // Use a new statement so a decision committed while this transaction waited is visible.
        return jdbc.query("""
                SELECT revision, kind, admin_subject, decided_at, reason
                FROM booking_app.current_event_sales_decisions WHERE event_id=?
                """, row -> row.next() ? Decision.read(eventId, row) : null, eventId);
    }

    private boolean hasEligibleSession(UUID eventId, OffsetDateTime asOf) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM booking_app.event_sessions
                               WHERE event_id=? AND sale_status='OPEN' AND starts_at>?)
                """, Boolean.class, eventId, asOf));
    }
}
