package vn.eventbooking;

import java.time.Clock;
import java.time.Instant;
import java.util.UUID;

import org.flywaydb.core.Flyway;
import javax.sql.DataSource;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.client.RestTestClient;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
class EventCatalogTest {
    private static final String EVENTS = "/api/v1/events";
    private static final String CUSTOMER = PaymentTestFixture.LINH.toString();
    private static final Instant NOW = Instant.parse("2030-12-01T11:00:00Z");

    @Container
    static final PostgreSQLContainer postgres =
            new PostgreSQLContainer(System.getProperty("test.postgres.image", "postgres:18-alpine"));

    @DynamicPropertySource
    static void upgradeLegacyDatabase(DynamicPropertyRegistry properties) {
        var source = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        Flyway.configure().dataSource(source).schemas("booking_app").target("3").load().migrate();
        new ResourceDatabasePopulator(new ClassPathResource("fixtures/a01.sql"),
                new ClassPathResource("fixtures/hold-inventory.sql"),
                new ClassPathResource("fixtures/sold-early-seat.sql")).execute(source);
        properties.add("spring.datasource.url", postgres::getJdbcUrl);
        properties.add("spring.datasource.username", postgres::getUsername);
        properties.add("spring.datasource.password", postgres::getPassword);
        properties.add("spring.flyway.url", postgres::getJdbcUrl);
        properties.add("spring.flyway.user", postgres::getUsername);
        properties.add("spring.flyway.password", postgres::getPassword);
    }

    @BeforeAll
    static void catalogFixture(@Autowired DataSource source) {
        new ResourceDatabasePopulator(new ClassPathResource("fixtures/event-catalog.sql")).execute(source);
    }

    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;
    @Autowired Flyway flyway;
    @MockitoBean JwtDecoder decoder;
    @MockitoBean(name = "bookingClock") Clock clock;
    RestTestClient client;

    @BeforeEach
    void customerSession() {
        client = RestTestClient.bindToServer().baseUrl("http://127.0.0.1:" + port).build();
        when(clock.instant()).thenReturn(NOW);
        when(decoder.decode(CUSTOMER)).thenReturn(Jwt.withTokenValue(CUSTOMER).header("alg", "ES256")
                .subject(CUSTOMER).expiresAt(NOW.plusSeconds(600)).build());
    }

    private RestTestClient.ResponseSpec fetch(String path) {
        return client.get().uri(path).header("Authorization", "Bearer " + CUSTOMER).exchange();
    }

    @Test
    void ownerReadsBookingCreatedUnderV3AfterUpgrade() {
        assertThat(flyway.info().applied()).filteredOn(migration -> migration.getVersion() != null)
                .extracting(migration -> migration.getVersion().getVersion())
                .contains("4");
        fetch("/api/v1/bookings/10000000-0000-0000-0000-000000000001").expectStatus().isOk()
                .expectBody().jsonPath("$.status").isEqualTo("CONFIRMED")
                .jsonPath("$.seatNumber").isEqualTo("A01");
    }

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
