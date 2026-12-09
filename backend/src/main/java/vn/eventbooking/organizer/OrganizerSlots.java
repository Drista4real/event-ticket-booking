package vn.eventbooking.organizer;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import com.fasterxml.jackson.annotation.JsonFormat;
import org.springframework.dao.support.DataAccessUtils;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

@Service
class OrganizerSlots {
    record Slot(UUID id, Instant startsAt, Integer seatCount,
                @JsonFormat(shape = JsonFormat.Shape.STRING) BigDecimal priceVnd) {}

    static final class InvalidField extends RuntimeException {
        private final String field;

        InvalidField(String field) {
            super("Invalid draft slot field: " + field);
            this.field = field;
        }

        String field() {
            return field;
        }
    }

    static final RowMapper<Slot> SLOT = (row, index) -> {
        Timestamp startsAt = row.getTimestamp("starts_at");
        BigDecimal price = row.getBigDecimal("price_vnd");
        return new Slot(row.getObject("id", UUID.class), startsAt == null ? null : startsAt.toInstant(),
                row.getObject("seat_count", Integer.class), price == null ? null : price.setScale(0));
    };
    private static final Set<String> EDITABLE = Set.of("startsAt", "seatCount", "priceVnd");
    private static final Pattern PRICE = Pattern.compile("-?[0-9]{1,17}");
    private static final ZoneOffset VIETNAM = ZoneOffset.ofHours(7);

    private final JdbcTemplate jdbc;
    private final OrganizerEvents events;

    OrganizerSlots(JdbcTemplate jdbc, OrganizerEvents events) {
        this.jdbc = jdbc;
        this.events = events;
    }

    @Transactional
    public Slot create(UUID subject, UUID eventId, JsonNode data) {
        requireDraft(events.lock(subject, eventId));
        checkFields(data);
        return jdbc.queryForObject("""
                INSERT INTO booking_app.organizer_slots (id, event_id, starts_at, seat_count, price_vnd)
                VALUES (?, ?, ?, ?, ?) RETURNING id, starts_at, seat_count, price_vnd
                """, SLOT, UUID.randomUUID(), eventId, timestamp(startsAt(data.get("startsAt"))),
                seatCount(data.get("seatCount")), price(data.get("priceVnd")));
    }

    @Transactional
    public Slot update(UUID subject, UUID eventId, UUID slotId, JsonNode changes) {
        var event = events.lock(subject, eventId);
        Slot current = find(eventId, slotId);
        requireDraft(event);
        checkFields(changes);
        Instant time = changes.has("startsAt") ? startsAt(changes.get("startsAt")) : current.startsAt();
        Integer count = changes.has("seatCount") ? seatCount(changes.get("seatCount")) : current.seatCount();
        BigDecimal amount = changes.has("priceVnd") ? price(changes.get("priceVnd")) : current.priceVnd();
        return jdbc.queryForObject("""
                UPDATE booking_app.organizer_slots SET starts_at=?, seat_count=?, price_vnd=?
                WHERE event_id=? AND id=? RETURNING id, starts_at, seat_count, price_vnd
                """, SLOT, timestamp(time), count, amount, eventId, slotId);
    }

    @Transactional
    public void delete(UUID subject, UUID eventId, UUID slotId) {
        var event = events.lock(subject, eventId);
        find(eventId, slotId);
        requireDraft(event);
        jdbc.update("DELETE FROM booking_app.organizer_slots WHERE event_id=? AND id=?", eventId, slotId);
    }

    private Slot find(UUID eventId, UUID slotId) {
        return DataAccessUtils.optionalResult(jdbc.query("""
                SELECT id, starts_at, seat_count, price_vnd FROM booking_app.organizer_slots WHERE event_id=? AND id=?
                """, SLOT, eventId, slotId)).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    private static void requireDraft(OrganizerEvents.Event event) {
        if (!"DRAFT".equals(event.state())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "PUBLISHED_EVENT_FIELDS_LOCKED");
        }
    }

    private static void checkFields(JsonNode data) {
        if (!data.isObject() || !EDITABLE.containsAll(data.propertyNames())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_SLOT_FIELDS");
        }
    }

    private static Instant startsAt(JsonNode value) {
        if (value == null || value.isNull()) return null;
        if (!value.isString()) throw new InvalidField("startsAt");
        try {
            OffsetDateTime time = OffsetDateTime.parse(value.stringValue());
            int year = time.withOffsetSameInstant(VIETNAM).getYear();
            if (year < 1 || year > 9999) throw new InvalidField("startsAt");
            return time.toInstant();
        } catch (DateTimeParseException exception) {
            throw new InvalidField("startsAt");
        }
    }

    private static Integer seatCount(JsonNode value) {
        if (value == null || value.isNull()) return null;
        if (!value.isIntegralNumber() || !value.canConvertToInt()) throw new InvalidField("seatCount");
        return value.intValue();
    }

    private static BigDecimal price(JsonNode value) {
        if (value == null || value.isNull()) return null;
        if (!value.isString() || !PRICE.matcher(value.stringValue()).matches()) throw new InvalidField("priceVnd");
        return new BigDecimal(value.stringValue());
    }

    private static Timestamp timestamp(Instant time) {
        return time == null ? null : Timestamp.from(time);
    }
}
