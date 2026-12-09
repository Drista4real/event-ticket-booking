package vn.eventbooking;

import java.time.Instant;
import java.util.UUID;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class OrganizerSchemaTest {
    private static final UUID LEGACY_BOOKING = UUID.fromString("10000000-0000-0000-0000-000000000001");
    private static final UUID LEGACY_TICKET = UUID.fromString("30000000-0000-0000-0000-000000000001");
    private static final UUID LAN = UUID.fromString("20000000-0000-0000-0000-000000000001");
    private static final UUID INTERNAL_EVENT = UUID.fromString("40000000-0000-0000-0000-000000000001");

    @Container
    static final PostgreSQLContainer postgres =
            new PostgreSQLContainer(System.getProperty("test.postgres.image", "postgres:18-alpine"));

    @DynamicPropertySource
    static void seedVersionFive(DynamicPropertyRegistry properties) {
        var source = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        Flyway.configure().dataSource(source).schemas("booking_app").target("5").load().migrate();
        new ResourceDatabasePopulator(new ClassPathResource("fixtures/a01.sql"),
                new ClassPathResource("fixtures/hold-inventory.sql"),
                new ClassPathResource("fixtures/sold-early-seat.sql")).execute(source);
        var db = new JdbcTemplate(source);
        db.update("""
                INSERT INTO booking_app.events (id, name, visibility) VALUES
                    (?, 'Suất nội bộ từ V5', 'INTERNAL'),
                    (gen_random_uuid(), 'Danh mục cũ', 'PUBLIC'),
                    (gen_random_uuid(), 'Lượt demo cũ', 'DEMO_ONLY')
                """, INTERNAL_EVENT);
        db.update("""
                UPDATE booking_app.event_sessions SET event_id=?
                WHERE id='00000000-0000-0000-0000-000000000019'
                """, INTERNAL_EVENT);
        db.update("""
                INSERT INTO booking_app.tickets (id, booking_id, session_seat_id)
                SELECT ?, booking_id, session_seat_id FROM booking_app.booking_items WHERE booking_id=?
                """, LEGACY_TICKET, LEGACY_BOOKING);
        db.execute("CREATE ROLE anon NOLOGIN");
        db.execute("CREATE ROLE authenticated NOLOGIN");
        db.execute("GRANT USAGE ON SCHEMA booking_app TO anon, authenticated");
        db.execute("""
                ALTER DEFAULT PRIVILEGES IN SCHEMA booking_app
                GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO anon, authenticated
                """);
        properties.add("spring.datasource.url", postgres::getJdbcUrl);
        properties.add("spring.datasource.username", postgres::getUsername);
        properties.add("spring.datasource.password", postgres::getPassword);
        properties.add("spring.flyway.url", postgres::getJdbcUrl);
        properties.add("spring.flyway.user", postgres::getUsername);
        properties.add("spring.flyway.password", postgres::getPassword);
    }

    @Autowired JdbcTemplate jdbc;
    @Autowired Flyway flyway;
    @Autowired MockMvc mvc;
    @MockitoBean JwtDecoder decoder;

    @Test
    void upgradesVersionFiveAndReturnsTheSameTicketToItsOwner() throws Exception {
        assertThat(flyway.info().applied()).filteredOn(migration -> migration.getVersion() != null)
                .extracting(migration -> migration.getVersion().getVersion())
                .contains("5", "6");
        assertThat(jdbc.queryForList("SELECT visibility FROM booking_app.events", String.class))
                .containsExactlyInAnyOrder("INTERNAL", "PUBLIC", "DEMO_ONLY");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.organizer_events", Integer.class)).isZero();

        stubSession(LAN);
        UUID an = UUID.randomUUID();
        stubSession(an);
        mvc.perform(get("/api/v1/bookings").header("Authorization", "Bearer " + LAN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].bookingId").value(LEGACY_BOOKING.toString()))
                .andExpect(jsonPath("$[0].eventName").value("Suất nội bộ từ V5"))
                .andExpect(jsonPath("$[0].seatNumber").value("A01"))
                .andExpect(jsonPath("$[0].bookedPrice").value("150000.50"))
                .andExpect(jsonPath("$[0].ticketCount").value(1));
        mvc.perform(get("/api/v1/bookings/{id}/payment-summary", LEGACY_BOOKING)
                        .header("Authorization", "Bearer " + LAN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bookingStatus").value("CONFIRMED"))
                .andExpect(jsonPath("$.tickets.length()").value(1))
                .andExpect(jsonPath("$.tickets[0].ticketId").value(LEGACY_TICKET.toString()));
        mvc.perform(get("/api/v1/bookings/{id}/payment-summary", LEGACY_BOOKING)
                        .header("Authorization", "Bearer " + an))
                .andExpect(status().isNotFound());
    }

    @Test
    void enforcesOrganizerAndDraftIdentitiesAndExcludesBrowserRoles() {
        UUID organizer = UUID.randomUUID();
        UUID event = UUID.randomUUID();
        String insert = "INSERT INTO booking_app.organizer_events (id, owner_subject, name) VALUES (?, ?, ?)";
        assertThatThrownBy(() -> jdbc.update(insert, event, organizer, "Workshop"))
                .isInstanceOf(DataIntegrityViolationException.class);
        jdbc.update("INSERT INTO booking_app.organizer_accounts (subject) VALUES (?)", organizer);
        assertThatThrownBy(() -> jdbc.update("INSERT INTO booking_app.organizer_accounts (subject) VALUES (?)", organizer))
                .isInstanceOf(DuplicateKeyException.class);
        assertThatThrownBy(() -> jdbc.update(insert, event, organizer, " \t "))
                .isInstanceOf(DataIntegrityViolationException.class);
        jdbc.update(insert, event, organizer, "Workshop");
        assertThatThrownBy(() -> jdbc.update(insert, event, organizer, "Sự kiện khác"))
                .isInstanceOf(DuplicateKeyException.class);
        assertThat(jdbc.queryForObject("SELECT state FROM booking_app.organizer_events WHERE id=?", String.class, event))
                .isEqualTo("DRAFT");
        jdbc.update("DELETE FROM booking_app.organizer_events WHERE id=?", event);

        for (String role : new String[]{"anon", "authenticated"}) {
            for (String table : new String[]{"organizer_accounts", "organizer_events", "organizer_slots", "organizer_covers"}) {
                assertThat(jdbc.queryForObject("SELECT has_table_privilege(?, ?, 'SELECT, INSERT, UPDATE, DELETE')",
                        Boolean.class, role, "booking_app." + table)).as("%s direct access to %s", role, table).isFalse();
            }
        }
    }

    private void stubSession(UUID user) {
        when(decoder.decode(user.toString())).thenReturn(Jwt.withTokenValue(user.toString()).header("alg", "ES256")
                .subject(user.toString()).expiresAt(Instant.now().plusSeconds(600)).build());
    }
}
