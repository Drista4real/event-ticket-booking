package vn.eventbooking;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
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
import vn.eventbooking.booking.application.SeatHoldService;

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
class AdminSchemaTest {
    private static final UUID PUBLIC_EVENT = UUID.randomUUID();
    private static final UUID EXISTING_ORGANIZER = UUID.randomUUID();
    private static final UUID OLD_ORDER = UUID.fromString("10000000-0000-0000-0000-000000000001");
    private static final UUID OLD_OWNER = UUID.fromString("20000000-0000-0000-0000-000000000001");
    private static final UUID OLD_TICKET = UUID.randomUUID();

    @Container
    static final PostgreSQLContainer postgres =
            new PostgreSQLContainer(System.getProperty("test.postgres.image", "postgres:18-alpine"));

    @DynamicPropertySource
    static void seedVersionSix(DynamicPropertyRegistry properties) {
        var source = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        Flyway.configure().dataSource(source).schemas("booking_app").target("6").load().migrate();
        new ResourceDatabasePopulator(new ClassPathResource("fixtures/a01.sql"),
                new ClassPathResource("fixtures/hold-inventory.sql"),
                new ClassPathResource("fixtures/sold-early-seat.sql")).execute(source);
        var db = new JdbcTemplate(source);
        db.update("""
                INSERT INTO booking_app.events (id, name, visibility) VALUES
                    (?, 'Sự kiện công khai V6', 'PUBLIC'),
                    (gen_random_uuid(), 'Sự kiện nội bộ V6', 'INTERNAL'),
                    (gen_random_uuid(), 'Lượt demo V6', 'DEMO_ONLY')
                """, PUBLIC_EVENT);
        db.update("""
                INSERT INTO booking_app.tickets (id, booking_id, session_seat_id)
                SELECT ?, booking_id, session_seat_id FROM booking_app.booking_items WHERE booking_id=?
                """, OLD_TICKET, OLD_ORDER);
        db.update("INSERT INTO booking_app.organizer_accounts (subject) VALUES (?)", EXISTING_ORGANIZER);
        db.execute("CREATE ROLE anon NOLOGIN");
        db.execute("CREATE ROLE authenticated NOLOGIN");
        db.execute("CREATE ROLE booking_runtime NOLOGIN");
        db.execute("CREATE ROLE public_probe NOLOGIN");
        db.execute("GRANT USAGE ON SCHEMA booking_app TO anon, authenticated, booking_runtime, public_probe");
        db.execute("""
                ALTER DEFAULT PRIVILEGES IN SCHEMA booking_app
                GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO PUBLIC, anon, authenticated
                """);
        properties.add("spring.datasource.url", postgres::getJdbcUrl);
        properties.add("spring.datasource.username", postgres::getUsername);
        properties.add("spring.datasource.password", postgres::getPassword);
        properties.add("spring.flyway.target", () -> "7");
    }

    @Autowired JdbcTemplate jdbc;
    @Autowired Flyway flyway;
    @Autowired MockMvc mvc;
    @Autowired SeatHoldService holds;
    @MockitoBean JwtDecoder decoder;

    @Test
    void upgradesV6WithoutChangingOldTicketsAndUnattachedSessions() throws Exception {
        assertThat(flyway.info().current().getVersion().getVersion()).isEqualTo("7");
        assertThat(jdbc.queryForList("SELECT visibility FROM booking_app.events", String.class))
                .containsExactlyInAnyOrder("PUBLIC", "INTERNAL", "DEMO_ONLY");
        assertThat(jdbc.queryForObject("SELECT display_name FROM booking_app.organizer_accounts WHERE subject=?",
                String.class, EXISTING_ORGANIZER)).isNull();

        UUID stranger = UUID.randomUUID();
        stubSession(OLD_OWNER);
        stubSession(stranger);
        mvc.perform(get("/api/v1/bookings").header("Authorization", "Bearer " + OLD_OWNER))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].bookingId").value(OLD_ORDER.toString()))
                .andExpect(jsonPath("$[0].bookedPrice").value("150000.50"))
                .andExpect(jsonPath("$[0].ticketCount").value(1));
        mvc.perform(get("/api/v1/bookings/{id}/payment-summary", OLD_ORDER)
                        .header("Authorization", "Bearer " + OLD_OWNER))
                .andExpect(status().isOk()).andExpect(jsonPath("$.tickets[0].ticketId").value(OLD_TICKET.toString()));
        mvc.perform(get("/api/v1/bookings/{id}/payment-summary", OLD_ORDER)
                        .header("Authorization", "Bearer " + stranger))
                .andExpect(status().isNotFound());

        UUID unattached = UUID.randomUUID();
        UUID seat = UUID.randomUUID();
        jdbc.update("INSERT INTO booking_app.event_sessions (id, starts_at, sale_status) VALUES (?, ?, 'OPEN')",
                unattached, Timestamp.from(Instant.now().plusSeconds(3600)));
        jdbc.update("INSERT INTO booking_app.seats VALUES (?, ?, 'A01')", seat, unattached);
        jdbc.update("INSERT INTO booking_app.session_seats (id, session_id, seat_id, price) VALUES (?, ?, ?, 150000)",
                UUID.randomUUID(), unattached, seat);
        assertThat(holds.hold(stranger, unattached, seat).sessionId()).isEqualTo(unattached);
    }

    @Test
    void enforcesAccountAndDecisionConstraints() {
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.admin_accounts", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.event_sales_stops", Integer.class)).isZero();
        assertThatThrownBy(() -> jdbc.update("""
                UPDATE booking_app.organizer_accounts SET display_name=? WHERE subject=?
                """, " \t ", EXISTING_ORGANIZER)).isInstanceOf(DataIntegrityViolationException.class);

        UUID admin = UUID.randomUUID();
        String addAdmin = "INSERT INTO booking_app.admin_accounts (subject) VALUES (?)";
        String stop = "INSERT INTO booking_app.event_sales_stops (event_id, admin_subject, stopped_at, reason) VALUES (?, ?, ?, ?)";
        var now = Timestamp.from(Instant.parse("2027-01-20T11:30:00Z"));
        jdbc.update(addAdmin, admin);
        try {
            assertThatThrownBy(() -> jdbc.update(addAdmin, admin)).isInstanceOf(DuplicateKeyException.class);
            assertThatThrownBy(() -> jdbc.update(stop, PUBLIC_EVENT, admin, now, " \t "))
                    .isInstanceOf(DataIntegrityViolationException.class);
            assertThatThrownBy(() -> jdbc.update(stop, UUID.randomUUID(), admin, now, "Trùng sự kiện"))
                    .isInstanceOf(DataIntegrityViolationException.class);
            jdbc.update(stop, PUBLIC_EVENT, admin, now, "Trùng sự kiện");
            assertThatThrownBy(() -> jdbc.update(stop, PUBLIC_EVENT, admin, now, "Lý do mới"))
                    .isInstanceOf(DuplicateKeyException.class);
            jdbc.update("DELETE FROM booking_app.admin_accounts WHERE subject=?", admin);
            assertThat(jdbc.queryForObject("SELECT admin_subject FROM booking_app.event_sales_stops WHERE event_id=?",
                    UUID.class, PUBLIC_EVENT)).isEqualTo(admin);
        } finally {
            jdbc.update("DELETE FROM booking_app.event_sales_stops WHERE event_id=?", PUBLIC_EVENT);
            jdbc.update("DELETE FROM booking_app.admin_accounts WHERE subject=?", admin);
        }
    }

    @Test
    void excludesBrowserRolesDespiteDefaultGrantsAndAllowsAnExplicitReadOnlyRuntimeRole() {
        var tables = List.of("booking_app.admin_accounts", "booking_app.event_sales_stops");
        for (String role : List.of("public_probe", "anon", "authenticated", "booking_runtime")) {
            for (String table : tables) {
                assertThat(hasPrivilege(role, table, "SELECT, INSERT, UPDATE, DELETE"))
                        .as("%s direct access to %s", role, table).isFalse();
            }
        }
        jdbc.execute("GRANT SELECT ON booking_app.admin_accounts, booking_app.event_sales_stops TO booking_runtime");
        for (String table : tables) {
            assertThat(hasPrivilege("booking_runtime", table, "SELECT")).isTrue();
            assertThat(hasPrivilege("booking_runtime", table, "INSERT, UPDATE, DELETE")).isFalse();
        }
    }

    private boolean hasPrivilege(String role, String table, String privilege) {
        return Boolean.TRUE.equals(jdbc.queryForObject("SELECT has_table_privilege(?, ?, ?)",
                Boolean.class, role, table, privilege));
    }

    private void stubSession(UUID user) {
        when(decoder.decode(user.toString())).thenReturn(Jwt.withTokenValue(user.toString()).header("alg", "ES256")
                .subject(user.toString()).expiresAt(Instant.now().plusSeconds(600)).build());
    }
}
