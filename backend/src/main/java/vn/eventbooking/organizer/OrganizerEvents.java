package vn.eventbooking.organizer;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.dao.support.DataAccessUtils;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

@Service
class OrganizerEvents {
    record Summary(UUID id, String name, String state) {}
    record Event(UUID id, String name, String state, String description, String location) {}
    record Details(UUID id, String name, String state, String description, String location,
                   List<OrganizerSlots.Slot> slots, UUID coverVersion) {}

    private static final Set<String> EDITABLE = Set.of("name", "description", "location");
    private static final RowMapper<Event> EVENT = (row, index) -> new Event(
            row.getObject("id", UUID.class), row.getString("name"), row.getString("state"),
            row.getString("description"), row.getString("location"));

    private final JdbcTemplate jdbc;

    OrganizerEvents(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    boolean canOrganize(UUID subject) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM booking_app.organizer_accounts WHERE subject=?)
                """, Boolean.class, subject));
    }

    List<Summary> list(UUID subject) {
        requireOrganizer(subject);
        return jdbc.query("""
                SELECT id, name, state FROM booking_app.organizer_events
                WHERE owner_subject=? ORDER BY name, id
                """, (row, index) -> new Summary(row.getObject("id", UUID.class),
                row.getString("name"), row.getString("state")), subject);
    }

    Event create(UUID subject, JsonNode name) {
        requireOrganizer(subject);
        return jdbc.queryForObject("""
                INSERT INTO booking_app.organizer_events (id, owner_subject, name) VALUES (?, ?, ?)
                RETURNING id, name, state, description, location
                """, EVENT, UUID.randomUUID(), subject, requiredText(name, "NAME_REQUIRED"));
    }

    Event get(UUID subject, UUID id) {
        requireOrganizer(subject);
        return ownedEvent(subject, id, false);
    }

    Details details(UUID subject, UUID id) {
        Event event = get(subject, id);
        return new Details(event.id(), event.name(), event.state(), event.description(), event.location(),
                slots(id), coverVersion(id));
    }

    List<OrganizerSlots.Slot> slots(UUID id) {
        return jdbc.query("""
                SELECT id, starts_at, seat_count, price_vnd FROM booking_app.organizer_slots
                WHERE event_id=? ORDER BY starts_at NULLS LAST, id
                """, OrganizerSlots.SLOT, id);
    }

    UUID coverVersion(UUID id) {
        return DataAccessUtils.optionalResult(jdbc.query("""
                SELECT version FROM (
                    SELECT event_id, version FROM booking_app.organizer_covers
                    UNION ALL SELECT event_id, version FROM booking_app.event_covers
                ) covers WHERE event_id=?
                """, (row, index) -> row.getObject("version", UUID.class), id)).orElse(null);
    }

    Event lock(UUID subject, UUID id) {
        requireOrganizer(subject);
        return ownedEvent(subject, id, true);
    }

    @Transactional
    public Event update(UUID subject, UUID id, JsonNode changes) {
        Event current = lock(subject, id);
        if (!changes.isObject() || changes.isEmpty() || !EDITABLE.containsAll(changes.propertyNames())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_EVENT_FIELDS");
        }

        if ("PUBLISHED".equals(current.state())) {
            if (changes.has("name") || changes.has("location")) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "PUBLISHED_EVENT_FIELDS_LOCKED");
            }
            return jdbc.queryForObject("""
                    UPDATE booking_app.organizer_events SET description=? WHERE id=? AND owner_subject=?
                    RETURNING id, name, state, description, location
                    """, EVENT, requiredText(changes.get("description"), "DESCRIPTION_REQUIRED"), id, subject);
        }

        String name = changes.has("name") ? requiredText(changes.get("name"), "NAME_REQUIRED") : current.name();
        String description = changes.has("description") ? optionalText(changes.get("description")) : current.description();
        String location = changes.has("location") ? optionalText(changes.get("location")) : current.location();
        return jdbc.queryForObject("""
                UPDATE booking_app.organizer_events SET name=?, description=?, location=?
                WHERE id=? AND owner_subject=?
                RETURNING id, name, state, description, location
                """, EVENT, name, description, location, id, subject);
    }

    private Event ownedEvent(UUID subject, UUID id, boolean lock) {
        String query = """
                SELECT id, name, state, description, location FROM booking_app.organizer_events
                WHERE id=? AND owner_subject=?
                """;
        return DataAccessUtils.optionalResult(jdbc.query(query + (lock ? "FOR UPDATE" : ""), EVENT, id, subject))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    private void requireOrganizer(UUID subject) {
        if (!canOrganize(subject)) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    }

    private static String requiredText(JsonNode value, String errorCode) {
        String text = optionalText(value);
        if (text == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, errorCode);
        return text;
    }

    private static String optionalText(JsonNode value) {
        if (value == null || value.isNull()) return null;
        if (!value.isString()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_EVENT_FIELDS");
        }
        String text = value.stringValue();
        if (text.indexOf('\0') >= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_EVENT_FIELDS");
        }
        int start = 0;
        int end = text.length();
        while (start < end && isSpace(text.charAt(start))) start++;
        while (end > start && isSpace(text.charAt(end - 1))) end--;
        return start == end ? null : text.substring(start, end);
    }

    private static boolean isSpace(char character) {
        return Character.isWhitespace(character) || Character.isSpaceChar(character);
    }
}
