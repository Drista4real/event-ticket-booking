package vn.eventbooking;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class EventCatalogTest extends EventCatalogFixture {
    private static final String EVENTS = "/api/v1/events";
    private static final String PUBLIC_EVENTS = "/api/v1/catalog/events";

    @Test
    void catalogRequiresAuthentication() {
        client.get().uri(EVENTS).exchange().expectStatus().isUnauthorized();
        client.get().uri(EVENTS + "/" + UUID.randomUUID() + "/sessions").exchange().expectStatus().isUnauthorized();
    }

    @Test
    void listsEventsIncludingThoseWithoutSessions() {
        fetch(EVENTS).expectStatus().isOk().expectBody().jsonPath("$[*].name")
                .value((List<String> names) -> assertThat(names).contains("Concert", "Festival", "Hội thảo trước V5"));
    }

    @Test
    void upgradeV5BackfillsOnlyExactDemoNamesAndKeepsTheV4Order() {
        assertThat(flyway.info().applied()).filteredOn(migration -> migration.getVersion() != null)
                .extracting(migration -> migration.getVersion().getVersion())
                .contains("5");
        assertThat(jdbc.queryForList("SELECT visibility FROM booking_app.events WHERE id::text LIKE '40000000-%' ORDER BY id",
                String.class)).containsExactly("INTERNAL", "DEMO_ONLY", "INTERNAL");
        fetch("/api/v1/bookings/44000000-0000-0000-0000-000000000001").expectStatus().isOk().expectBody()
                .jsonPath("$.eventName").isEqualTo("Hội thảo trước V5")
                .jsonPath("$.status").isEqualTo("EXPIRED")
                .jsonPath("$.bookedPrice").isEqualTo("120000.00");
    }

    @Test
    void publicCatalogShowsDatesAndPostedPricesButOnlyForPublicEvents() {
        UUID concert = eventId("Concert");
        jdbc.update("UPDATE booking_app.events SET visibility='PUBLIC', image_url='/assets/event.jpg' WHERE id=?", concert);
        UUID workshop = UUID.randomUUID();
        jdbc.update("INSERT INTO booking_app.events(id, name, visibility, image_url) VALUES (?, ?, 'PUBLIC', ?)",
                workshop, "Workshop", "//other.example/event.jpg");
        jdbc.update("INSERT INTO booking_app.event_sessions(id, event_id, starts_at, sale_status) VALUES (?, ?, ?, 'CLOSED')",
                UUID.randomUUID(), workshop, java.sql.Timestamp.from(NOW.plusSeconds(900)));
        anonymous(PUBLIC_EVENTS).expectStatus().isOk().expectBody()
                .jsonPath("$.length()").isEqualTo(2)
                .jsonPath("$[0].name").isEqualTo("Workshop")
                .jsonPath("$[0].nextStartsAt").isEqualTo("2030-12-01T11:15:00Z")
                .jsonPath("$[0].priceFrom").isEmpty().jsonPath("$[0].imageUrl").isEmpty()
                .jsonPath("$[1].eventId").isEqualTo(concert.toString())
                .jsonPath("$[1].nextStartsAt").isEqualTo("2030-12-01T12:00:00Z")
                .jsonPath("$[1].priceFrom").isEqualTo("150000.50")
                .jsonPath("$[1].imageUrl").isEqualTo("/assets/event.jpg");
        anonymous(PUBLIC_EVENTS + "/" + concert).expectStatus().isOk().expectBody()
                .jsonPath("$.name").isEqualTo("Concert")
                .jsonPath("$.sessions.length()").isEqualTo(2)
                .jsonPath("$.sessions[0].startsAt").isEqualTo("2030-12-01T12:00:00Z");
        anonymous(PUBLIC_EVENTS + "/" + workshop).expectStatus().isOk().expectBody().jsonPath("$.sessions").isEmpty();
        anonymous(PUBLIC_EVENTS + "/40000000-0000-0000-0000-000000000001").expectStatus().isNotFound();
        anonymous(PUBLIC_EVENTS + "/40000000-0000-0000-0000-000000000002").expectStatus().isNotFound();
        anonymous(PUBLIC_EVENTS + "/" + UUID.randomUUID()).expectStatus().isNotFound();
        fetch("/api/v1/demo/catalog/events/40000000-0000-0000-0000-000000000002").expectStatus().isNotFound();
        client.post().uri(PUBLIC_EVENTS).exchange().expectStatus().isUnauthorized();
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

    private org.springframework.test.web.servlet.client.RestTestClient.ResponseSpec anonymous(String path) {
        return client.get().uri(path).exchange();
    }
}
