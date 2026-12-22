package vn.eventbooking;

import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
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
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.contains;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "booking.expiry-cron=-")
@AutoConfigureMockMvc
@Testcontainers
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class EventSalesDecisionSchemaTest {
    private static final UUID WORKSHOP = UUID.fromString("70000000-0000-0000-0000-000000000001");
    private static final UUID COMPARATOR = UUID.fromString("70000000-0000-0000-0000-000000000002");
    private static final UUID STOPPED_OTHER = UUID.fromString("70000000-0000-0000-0000-000000000003");
    private static final UUID ADMIN = UUID.fromString("70000000-0000-0000-0000-000000000011");
    private static final UUID FORMER_ADMIN = UUID.fromString("70000000-0000-0000-0000-000000000012");
    private static final UUID OLD_ORDER = UUID.fromString("10000000-0000-0000-0000-000000000001");
    private static final UUID OLD_OWNER = UUID.fromString("20000000-0000-0000-0000-000000000001");
    private static final UUID OLD_TICKET = UUID.fromString("70000000-0000-0000-0000-000000000021");
    private static final Instant NOW = Instant.parse("2027-01-20T11:30:00Z");
    private static final OffsetDateTime STOPPED_AT = OffsetDateTime.parse("2027-01-20T18:29:57.123456+07:00");
    private static final OffsetDateTime OTHER_STOPPED_AT = STOPPED_AT.minusHours(3);
    private static final String REASON = "Địa điểm cần sửa";
    private static final String OTHER_REASON = "Chờ người tổ chức";
    private static final String JOURNAL = "booking_app.event_sales_decisions";
    private static final String CURRENT = "booking_app.current_event_sales_decisions";
    private static final String INSERT_DECISION = """
            INSERT INTO booking_app.event_sales_decisions
                (event_id, revision, kind, admin_subject, decided_at, reason)
            VALUES (?, ?, ?, ?, ?, ?)
            """;

    private record Decision(UUID eventId, long revision, String kind, UUID admin, Instant at, String reason) {}

    @Container
    static final PostgreSQLContainer postgres =
            new PostgreSQLContainer(System.getProperty("test.postgres.image", "postgres:18-alpine"));

    @DynamicPropertySource
    static void seedVersionSeven(DynamicPropertyRegistry properties) {
        var source = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        Flyway.configure().dataSource(source).schemas("booking_app").target("7").load().migrate();
        new ResourceDatabasePopulator(new ClassPathResource("fixtures/a01.sql"),
                new ClassPathResource("fixtures/hold-inventory.sql"),
                new ClassPathResource("fixtures/sold-early-seat.sql"),
                new ClassPathResource("fixtures/event-sales-v7.sql")).execute(source);
        var db = new JdbcTemplate(source);
        db.update("""
                INSERT INTO booking_app.events (id, name, visibility) VALUES
                    ('01202701-0000-4000-8000-000000000001', 'Workshop làm gốm · Demo tháng 1', 'PUBLIC'),
                    ('01202701-0000-4000-8000-000000000002', 'Sự kiện khác', 'PUBLIC'),
                    ('00500000-0000-4000-8000-000000000003', 'Hội thảo Thiết kế đô thị', 'INTERNAL')
                """);
        db.update("""
                INSERT INTO booking_app.event_sales_stops (event_id, admin_subject, stopped_at, reason)
                VALUES (?, ?, ?, ?), (?, ?, ?, ?)
                """, WORKSHOP, FORMER_ADMIN, STOPPED_AT, REASON, STOPPED_OTHER, ADMIN, OTHER_STOPPED_AT, OTHER_REASON);
        db.update("""
                INSERT INTO booking_app.tickets (id, booking_id, session_seat_id)
                SELECT ?, booking_id, session_seat_id FROM booking_app.booking_items WHERE booking_id=?
                """, OLD_TICKET, OLD_ORDER);
        db.update("INSERT INTO booking_app.organizer_accounts (subject) VALUES (?)", ADMIN);
        db.update("""
                INSERT INTO booking_app.organizer_events (id, owner_subject, name, state, description, location)
                VALUES (?, ?, 'Workshop', 'PUBLISHED', 'Tranh', 'Hà Nội'), (?, ?, 'Nháp', 'DRAFT', NULL, NULL)
                """, STOPPED_OTHER, ADMIN, OLD_OWNER, ADMIN);
        db.update("""
                INSERT INTO booking_app.organizer_covers (event_id, version, content_type, content)
                VALUES (?, ?, 'image/png', decode('89504e47', 'hex')), (?, ?, 'image/png', decode('01', 'hex'))
                """, STOPPED_OTHER, OLD_TICKET, OLD_OWNER, OLD_ORDER);
        properties.add("spring.datasource.url", postgres::getJdbcUrl);
        properties.add("spring.datasource.username", postgres::getUsername);
        properties.add("spring.datasource.password", postgres::getPassword);
    }

    @Autowired JdbcTemplate jdbc;
    @Autowired Flyway flyway;
    @Autowired MockMvc mvc;
    @Autowired TransactionTemplate transactions;
    @MockitoBean JwtDecoder decoder;
    @MockitoBean(name = "bookingClock") Clock clock;

    @BeforeEach
    void signedInCustomersAndAdmin() {
        when(clock.instant()).thenReturn(NOW);
        stubSession("lan", OLD_OWNER);
        stubSession("admin", ADMIN);
        stubSession("minh", UUID.randomUUID());
    }

    @Test
    void discoveryBackfillRequiresTheReservedIdNameAndPublicVisibility() {
        assertThat(jdbc.queryForList("""
                SELECT city FROM booking_app.events WHERE category IS NOT NULL
                """, String.class)).containsExactly("Hà Nội");
        assertThat(jdbc.queryForObject("""
                SELECT location FROM booking_app.events WHERE id='01202701-0000-4000-8000-000000000001'
                """, String.class)).isEqualTo("Xưởng Gốm Mộc");
    }

    @Test
    void upgradesEveryVersionSevenStopWithTheOriginalActorReasonAndInstant() {
        flyway.validate();
        assertThat(flyway.info().current().getVersion().getVersion()).isEqualTo("13");
        assertThat(jdbc.queryForObject("SELECT entry_code FROM booking_app.tickets WHERE id=?",
                UUID.class, OLD_TICKET)).isNotNull().isNotEqualTo(OLD_TICKET);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_app.account_avatars", Long.class)).isZero();
        var decisions = jdbc.query("""
                SELECT event_id, revision, kind, admin_subject, decided_at, reason FROM booking_app.event_sales_decisions
                """, (row, index) -> new Decision(row.getObject("event_id", UUID.class), row.getLong("revision"),
                row.getString("kind"), row.getObject("admin_subject", UUID.class),
                row.getObject("decided_at", OffsetDateTime.class).toInstant(), row.getString("reason")));
        assertThat(decisions).containsExactlyInAnyOrder(
                new Decision(WORKSHOP, 1, "STOP", FORMER_ADMIN, STOPPED_AT.toInstant(), REASON),
                new Decision(STOPPED_OTHER, 1, "STOP", ADMIN, OTHER_STOPPED_AT.toInstant(), OTHER_REASON));
    }

    @Test
    void movesOnlyPublishedBytesAndPreservesTheirVersion() {
        assertThat(jdbc.queryForObject("""
                SELECT encode(content, 'hex') FROM booking_app.event_covers WHERE event_id=? AND version=?
                """, String.class, STOPPED_OTHER, OLD_TICKET)).isEqualTo("89504e47");
        assertThat(jdbc.queryForList("SELECT event_id FROM booking_app.organizer_covers", UUID.class))
                .containsExactly(OLD_OWNER);
        assertThat(jdbc.queryForList("SELECT event_id FROM booking_app.event_covers", UUID.class))
                .containsExactly(STOPPED_OTHER);
    }

    @Test
    void requiresAValidDecisionAndEnforcesRevisionUniquenessPerEvent() {
        assertThatThrownBy(() -> addDecision(WORKSHOP, 1, "STOP", "Lý do khác"))
                .isInstanceOf(DuplicateKeyException.class);
        assertThatThrownBy(() -> addDecision(COMPARATOR, 0, "REOPEN", REASON))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> addDecision(COMPARATOR, 1, "REOPEN", REASON))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> addDecision(COMPARATOR, 1, "UNKNOWN", REASON))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> addDecision(COMPARATOR, 1, "STOP", " \t "))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> addDecision(UUID.randomUUID(), 1, "STOP", REASON))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void keepsSalesHistoryPrivateAndLetsRuntimeReadAndAppend() {
        for (String role : List.of("public_probe", "anon", "authenticated")) {
            for (String relation : List.of(JOURNAL, CURRENT, "booking_app.event_covers",
                    "booking_app.ticket_check_ins")) {
                assertThat(jdbc.queryForObject("""
                        SELECT has_table_privilege(?, ?, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')
                            OR has_any_column_privilege(?, ?, 'SELECT, INSERT, UPDATE, REFERENCES')
                        """, Boolean.class, role, relation, role, relation)).as("%s access to %s", role, relation).isFalse();
            }
        }
        assertThat(jdbc.queryForObject("""
                SELECT has_column_privilege('booking_runtime', ?, 'decided_at', 'INSERT')
                """, Boolean.class, JOURNAL)).isTrue();
        assertThat(jdbc.queryForObject("""
                SELECT has_table_privilege('booking_runtime', ?, 'UPDATE, DELETE, TRUNCATE')
                    OR has_any_column_privilege('booking_runtime', ?, 'UPDATE')
                """, Boolean.class, JOURNAL, JOURNAL)).isFalse();

        jdbc.execute("GRANT SELECT ON booking_app.current_event_sales_decisions TO booking_runtime");
        jdbc.execute("GRANT INSERT (revision, kind) ON booking_app.event_sales_decisions TO booking_runtime");
        transactions.executeWithoutResult(transaction -> {
            jdbc.execute("SET LOCAL ROLE booking_runtime");
            assertThat(currentKind(WORKSHOP)).isEqualTo("STOP");
            addDecision(WORKSHOP, 2, "REOPEN", "Địa điểm đã sẵn sàng");
            assertThat(currentKind(WORKSHOP)).isEqualTo("REOPEN");
            assertThat(currentKind(STOPPED_OTHER)).isEqualTo("STOP");
            transaction.setRollbackOnly();
        });
    }

    @Test
    void aMigratedStopStillBlocksJustTheStoppedWorkshop() throws Exception {
        mvc.perform(get("/api/v1/catalog/events")).andExpect(status().isOk())
                .andExpect(jsonPath("$[*].eventId", contains(COMPARATOR.toString())));
        mvc.perform(get("/api/v1/catalog/events/{id}", WORKSHOP)).andExpect(status().isGone())
                .andExpect(jsonPath("$.code").value("EVENT_SALES_STOPPED"));
        mvc.perform(get("/api/v1/admin/events/{id}", WORKSHOP).header("Authorization", "Bearer admin"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.saleStatus").value("STOPPED"))
                .andExpect(jsonPath("$.stop.adminSubject").value(FORMER_ADMIN.toString()))
                .andExpect(jsonPath("$.stop.stoppedAt").value(STOPPED_AT.toInstant().toString()))
                .andExpect(jsonPath("$.stop.reason").value(REASON))
                .andExpect(jsonPath("$.sessions.length()").value(3))
                .andExpect(jsonPath("$.sessions[0].sold").value(1));
    }

    @Test
    void theOwnerCanStillFindTheOriginalTicketForTheStoppedWorkshop() throws Exception {
        mvc.perform(get("/api/v1/bookings").header("Authorization", "Bearer lan"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].bookingId").value(OLD_ORDER.toString()))
                .andExpect(jsonPath("$[0].ticketCount").value(1));
        mvc.perform(get("/api/v1/bookings/{id}", OLD_ORDER).header("Authorization", "Bearer lan"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.eventId").value(WORKSHOP.toString()))
                .andExpect(jsonPath("$.eventSalesStopped").value(true))
                .andExpect(jsonPath("$.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.seatNumber").value("A01"))
                .andExpect(jsonPath("$.bookedPrice").value("150000.50"));
        mvc.perform(get("/api/v1/bookings/{id}/payment-summary", OLD_ORDER).header("Authorization", "Bearer lan"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.tickets.length()").value(1))
                .andExpect(jsonPath("$.tickets[0].ticketId").value(OLD_TICKET.toString()));
        mvc.perform(get("/api/v1/bookings/{id}/payment-summary", OLD_ORDER).header("Authorization", "Bearer minh"))
                .andExpect(status().isNotFound());
    }

    private void addDecision(UUID event, long revision, String kind, String reason) {
        jdbc.update(INSERT_DECISION, event, revision, kind, ADMIN, STOPPED_AT, reason);
    }

    private String currentKind(UUID event) {
        return jdbc.queryForObject("SELECT kind FROM " + CURRENT + " WHERE event_id=?", String.class, event);
    }

    private void stubSession(String token, UUID user) {
        when(decoder.decode(token)).thenReturn(Jwt.withTokenValue(token).header("alg", "ES256")
                .subject(user.toString()).expiresAt(Instant.now().plusSeconds(600)).build());
    }
}
