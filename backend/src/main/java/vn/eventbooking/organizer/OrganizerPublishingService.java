package vn.eventbooking.organizer;

import vn.eventbooking.catalog.CoverUrls;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonInclude;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class OrganizerPublishingService {
    record Published(UUID id, String state) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Issue(String field, UUID slotId, String code) {}

    static final class IncompleteEvent extends RuntimeException {
        private final List<Issue> issues;

        IncompleteEvent(List<Issue> issues) {
            super("The event is not ready to publish");
            this.issues = List.copyOf(issues);
        }

        List<Issue> issues() {
            return issues;
        }
    }

    private final OrganizerEvents events;
    private final JdbcTemplate jdbc;
    private final Clock clock;

    OrganizerPublishingService(OrganizerEvents events, JdbcTemplate jdbc, Clock clock) {
        this.events = events;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Transactional
    public Published publish(UUID subject, UUID id) {
        var event = events.lock(subject, id);
        if ("PUBLISHED".equals(event.state())) return new Published(id, event.state());

        var slots = events.slots(id);
        validate(event, slots, clock.instant());
        UUID coverVersion = events.coverVersion(id);
        String coverUrl = coverVersion == null ? null : CoverUrls.publicUrl(id, coverVersion);

        jdbc.update("""
                INSERT INTO booking_app.events (id, name, visibility, image_url)
                VALUES (?, ?, 'PUBLIC', ?)
                """, id, event.name(), coverUrl);
        jdbc.update("""
                INSERT INTO booking_app.event_sessions (id, event_id, starts_at, sale_status)
                SELECT id, event_id, starts_at, 'OPEN' FROM booking_app.organizer_slots WHERE event_id=?
                """, id);
        if (coverVersion != null) {
            jdbc.update("""
                    WITH draft AS (
                        DELETE FROM booking_app.organizer_covers WHERE event_id=?
                        RETURNING event_id, version, content_type, content
                    )
                    INSERT INTO booking_app.event_covers (event_id, version, content_type, content)
                    SELECT event_id, version, content_type, content FROM draft
                    """, id);
        }
        createInventory(id, slots.stream().mapToInt(OrganizerSlots.Slot::seatCount).max().orElseThrow());
        jdbc.update("UPDATE booking_app.organizer_events SET state='PUBLISHED' WHERE id=?", id);
        return new Published(id, "PUBLISHED");
    }

    private void createInventory(UUID id, int maximumSeats) {
        jdbc.update("""
                INSERT INTO booking_app.seats (id, venue_id, seat_number)
                SELECT gen_random_uuid(), ?, 'A' || CASE WHEN n < 10 THEN '0' || n ELSE n::text END
                FROM generate_series(1, ?) AS numbers(n)
                """, id, maximumSeats);
        jdbc.update("""
                INSERT INTO booking_app.session_seats (id, session_id, seat_id, price)
                SELECT gen_random_uuid(), slot.id, seat.id, slot.price_vnd
                FROM booking_app.organizer_slots slot
                CROSS JOIN LATERAL generate_series(1, slot.seat_count) AS numbers(n)
                JOIN booking_app.seats seat ON seat.venue_id=slot.event_id
                    AND seat.seat_number='A' || CASE WHEN n < 10 THEN '0' || n ELSE n::text END
                WHERE slot.event_id=?
                """, id);
    }

    private static void validate(OrganizerEvents.Event event, List<OrganizerSlots.Slot> slots, Instant now) {
        var issues = new ArrayList<Issue>();
        requireText("name", event.name(), issues);
        requireText("description", event.description(), issues);
        requireText("location", event.location(), issues);
        if (slots.isEmpty()) issues.add(new Issue("slots", null, "REQUIRED"));
        for (var slot : slots) {
            if (slot.startsAt() == null || !slot.startsAt().isAfter(now)) {
                issues.add(new Issue("startsAt", slot.id(), "FUTURE_START_REQUIRED"));
            }
            if (slot.seatCount() == null || slot.seatCount() <= 0) {
                issues.add(new Issue("seatCount", slot.id(), "POSITIVE_INTEGER_REQUIRED"));
            }
            if (slot.priceVnd() == null || slot.priceVnd().signum() <= 0) {
                issues.add(new Issue("priceVnd", slot.id(), "POSITIVE_VND_REQUIRED"));
            }
        }
        if (!issues.isEmpty()) throw new IncompleteEvent(issues);
    }

    private static void requireText(String field, String value, List<Issue> issues) {
        if (value == null || value.isBlank()) issues.add(new Issue(field, null, "REQUIRED"));
    }
}
