package vn.eventbooking;

import java.util.UUID;

import org.junit.jupiter.api.Test;

class EventCatalogTest extends EventCatalogFixture {
    private static final String EVENTS = "/api/v1/events";

    @Test
    void catalogRequiresAuthentication() {
        client.get().uri(EVENTS).exchange().expectStatus().isUnauthorized();
        client.get().uri(EVENTS + "/" + UUID.randomUUID() + "/sessions").exchange().expectStatus().isUnauthorized();
    }

    @Test
    void listsEventsIncludingThoseWithoutSessions() {
        fetch(EVENTS).expectStatus().isOk().expectBody().json("""
                [{"eventId":"%s","name":"Concert"},{"eventId":"%s","name":"Festival"}]
                """.formatted(eventId("Concert"), eventId("Festival")));
    }

    @Test
    void sessionsAreScopedUpcomingOpenAndChronological() {
        UUID event = eventId("Concert");
        var ids = jdbc.queryForList("""
                SELECT id FROM booking_app.event_sessions
                WHERE event_id=? AND starts_at IN ('2030-12-01 19:00+07','2030-12-01 21:00+07')
                ORDER BY starts_at
                """, UUID.class, event);
        fetch(EVENTS + "/" + event + "/sessions").expectStatus().isOk().expectBody()
                .jsonPath("$.length()").isEqualTo(2)
                .jsonPath("$[0].sessionId").isEqualTo(ids.getFirst().toString())
                .jsonPath("$[0].startsAt").isEqualTo("2030-12-01T12:00:00Z")
                .jsonPath("$[1].sessionId").isEqualTo(ids.getLast().toString())
                .jsonPath("$[1].startsAt").isEqualTo("2030-12-01T14:00:00Z");
        fetch(EVENTS + "/" + eventId("Festival") + "/sessions").expectStatus().isOk().expectBody().json("[]");
        fetch(EVENTS + "/" + UUID.randomUUID() + "/sessions").expectStatus().isNotFound();
    }

    private UUID eventId(String name) {
        return jdbc.queryForObject("SELECT id FROM booking_app.events WHERE name=?", UUID.class, name);
    }
}
