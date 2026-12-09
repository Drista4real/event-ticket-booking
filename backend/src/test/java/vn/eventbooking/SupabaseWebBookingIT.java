package vn.eventbooking;

import java.math.BigDecimal;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

import com.nimbusds.jwt.SignedJWT;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

/** Opt in with -Dtest=SupabaseWebBookingIT after building the frontend dependencies. */
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"booking.expiry-cron=-", "server.address=127.0.0.1", "booking.mock-gateway.web-outcome=PENDING"})
class SupabaseWebBookingIT {
    private static final String GATEWAY_SECRET = UUID.randomUUID().toString();
    private static final BigDecimal PRICE = new BigDecimal("150000.50");
    private static final ZoneId VIETNAM = ZoneId.of("Asia/Ho_Chi_Minh");

    private record Show(UUID event, UUID early, UUID late, UUID venue, UUID a01, UUID a02, String name) {
        static Show create(String name) {
            return new Show(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                    UUID.randomUUID(), UUID.randomUUID(), name);
        }
    }

    private record Order(UUID id, UUID customer, String status, boolean currentOwner) {}

    private final String run = "web003-" + UUID.randomUUID();
    private final UUID emptyEvent = UUID.randomUUID();
    private final String emptyName = run + " empty";
    private final Show purchase = Show.create(run + " SC01");
    private final Show contention = Show.create(run + " SC02");
    private final Show latePayment = Show.create(run + " SC03");
    private final Show accountSwitch = Show.create(run + " SC04");
    private final List<Show> shows = List.of(purchase, contention, latePayment, accountSwitch);

    @Autowired JdbcTemplate db;
    @Autowired TransactionTemplate transactions;
    @Autowired Flyway flyway;
    @LocalServerPort int backendPort;
    @MockitoBean(name = "bookingClock") Clock clock;
    @TempDir Path scratch;

    @DynamicPropertySource
    static void project(DynamicPropertyRegistry properties) {
        SupabaseSeatHoldIT.developmentProject(properties);
        properties.add("booking.mock-gateway.secret", () -> GATEWAY_SECRET);
    }

    @Test
    void supabaseWebJourneyAndCommittedRows() throws Exception {
        String authUrl = required("VITE_SUPABASE_URL");
        assertThat(authUrl).isEqualTo("https://" + required("BOOKING_DEV_PROJECT_REF") + ".supabase.co");
        String key = required("VITE_SUPABASE_PUBLISHABLE_KEY");
        if (!key.startsWith("sb_publishable_")) {
            assertThat(SignedJWT.parse(key).getJWTClaimsSet().getStringClaim("role")).isEqualTo("anon");
        }
        UUID lan = subject("BOOKING_TEST_TOKEN_A");
        UUID minh = subject("BOOKING_TEST_TOKEN_B");
        assertThat(lan).isNotEqualTo(minh);
        flyway.validate();
        assertThat(flyway.info().applied()).filteredOn(migration -> migration.getVersion() != null)
                .extracting(migration -> migration.getVersion().getVersion())
                .contains("5");
        String version = flyway.info().current().getVersion().getVersion();
        System.out.printf("Web acceptance fixture %s, Flyway V%s, PostgreSQL %s%n",
                run, version, db.queryForObject("SHOW server_version", String.class));

        Path clockFile = scratch.resolve("booking-clock.txt");
        // Only the loopback Spring process used by this test reads the override.
        when(clock.instant()).thenAnswer(invocation ->
                Files.exists(clockFile) ? Instant.parse(Files.readString(clockFile).trim()) : Instant.now());
        seed();
        runBrowser(clockFile);

        verifyPurchased(purchase, lan, scratch.resolve("SC01-ticket.txt"));
        verifyPurchased(accountSwitch, lan, scratch.resolve("SC04-ticket.txt"));
        var winner = ordersFor(contention.early(), contention.a01());
        var alternate = ordersFor(contention.early(), contention.a02());
        assertThat(winner).singleElement().satisfies(order -> {
            assertThat(order.status()).isEqualTo("PENDING_PAYMENT");
            assertThat(order.currentOwner()).isTrue();
        });
        assertThat(alternate).singleElement().satisfies(order -> {
            assertThat(order.customer()).isIn(lan, minh).isNotEqualTo(winner.getFirst().customer());
            assertThat(order.currentOwner()).isTrue();
        });
        assertThat(winner.getFirst().customer()).isIn(lan, minh);
        assertThat(ordersFor(contention.late(), contention.a01())).isEmpty();
        System.out.printf("SC02 SQL: A01 winner %s, the other customer holds A02, no 21:00 A01 order%n",
                winner.getFirst().customer().equals(lan) ? "Lan" : "Minh");

        var afterExpiry = ordersFor(latePayment.early(), latePayment.a01());
        assertThat(afterExpiry).hasSize(2);
        var expired = afterExpiry.stream().filter(order -> order.customer().equals(lan)).findFirst().orElseThrow();
        var replacement = afterExpiry.stream().filter(order -> order.customer().equals(minh)).findFirst().orElseThrow();
        assertThat(expired.status()).isEqualTo("EXPIRED");
        assertThat(expired.currentOwner()).isFalse();
        assertThat(replacement.status()).isEqualTo("PENDING_PAYMENT");
        assertThat(replacement.currentOwner()).isTrue();
        assertThat(db.queryForList("SELECT status FROM booking_app.payment_attempts WHERE booking_id=?",
                String.class, expired.id())).containsExactlyInAnyOrder("FAILED", "SUCCESS");
        assertThat(db.queryForObject("SELECT count(*) FROM booking_app.tickets WHERE booking_id=?",
                Integer.class, expired.id())).isZero();
        assertThat(db.queryForObject("""
                SELECT count(*) FROM booking_app.payment_reconciliation
                WHERE booking_id=? AND reference=? AND reason='HOLD_EXPIRED' AND amount=? AND currency='VND'
                """, Integer.class, expired.id(), run + "-SC03-late", PRICE)).isOne();
        assertThat(db.queryForObject("SELECT count(*) FROM booking_app.payment_receipts WHERE applied_booking_id=?",
                Integer.class, expired.id())).isZero();
        System.out.println("SC03 SQL: Lan EXPIRED with 0 tickets and 1 late review; Minh retains A01");
    }

    private void seed() {
        var date = ZonedDateTime.now(VIETNAM).toLocalDate().plusDays(1);
        transactions.executeWithoutResult(tx -> {
            db.update("INSERT INTO booking_app.events(id,name,visibility) VALUES (?,?,'PUBLIC')", emptyEvent, emptyName);
            for (var show : shows) {
                db.update("INSERT INTO booking_app.events(id,name,visibility) VALUES (?,?,'PUBLIC')", show.event(), show.name());
                var time19 = Timestamp.from(date.atTime(LocalTime.of(19, 0)).atZone(VIETNAM).toInstant());
                var time21 = Timestamp.from(date.atTime(LocalTime.of(21, 0)).atZone(VIETNAM).toInstant());
                db.update("""
                        INSERT INTO booking_app.event_sessions(id,event_id,starts_at,sale_status)
                        VALUES (?,?,?,'OPEN'),(?,?,?,'OPEN')
                        """, show.early(), show.event(), time19, show.late(), show.event(), time21);
                db.update("INSERT INTO booking_app.seats(id,venue_id,seat_number) VALUES (?,?,'A01')", show.a01(), show.venue());
                for (UUID session : List.of(show.early(), show.late())) {
                    addSeat(session, show.a01());
                }
                if (show.equals(contention)) {
                    db.update("INSERT INTO booking_app.seats(id,venue_id,seat_number) VALUES (?,?,'A02')", show.a02(), show.venue());
                    addSeat(show.early(), show.a02());
                }
            }
        });
    }

    private void addSeat(UUID session, UUID seat) {
        db.update("INSERT INTO booking_app.session_seats(id,session_id,seat_id,price) VALUES (?,?,?,?)",
                UUID.randomUUID(), session, seat, PRICE);
    }

    private List<Order> ordersFor(UUID session, UUID seat) {
        return db.query("""
                SELECT b.id, b.customer_id, b.status, COALESCE(s.current_booking_id=b.id, false) AS current_owner
                FROM booking_app.session_seats s JOIN booking_app.booking_items i ON i.session_seat_id=s.id
                JOIN booking_app.bookings b ON b.id=i.booking_id WHERE s.session_id=? AND s.seat_id=?
                """, (rs, row) -> new Order(rs.getObject("id", UUID.class), rs.getObject("customer_id", UUID.class),
                rs.getString("status"), rs.getBoolean("current_owner")), session, seat);
    }

    private void verifyPurchased(Show show, UUID owner, Path evidence) throws Exception {
        var orders = ordersFor(show.early(), show.a01());
        assertThat(orders).singleElement().satisfies(order -> {
            assertThat(order.customer()).isEqualTo(owner);
            assertThat(order.status()).isEqualTo("CONFIRMED");
            assertThat(order.currentOwner()).isTrue();
        });
        UUID booking = orders.getFirst().id();
        assertThat(db.queryForObject("""
                SELECT t.id FROM booking_app.tickets t JOIN booking_app.session_seats s ON t.session_seat_id=s.id
                WHERE t.booking_id=? AND s.session_id=? AND s.seat_id=? AND s.status='SOLD'
                """, UUID.class, booking, show.early(), show.a01()))
                .isEqualTo(UUID.fromString(Files.readString(evidence).trim()));
        assertThat(db.queryForObject("""
                SELECT count(*) FROM booking_app.payment_receipts
                WHERE applied_booking_id=? AND amount=? AND currency='VND' AND outcome='SUCCESS'
                """, Integer.class, booking, PRICE)).isOne();
        assertThat(db.queryForObject("""
                SELECT count(*) FROM booking_app.payment_receipts p
                JOIN booking_app.payment_attempts a ON a.id=p.attempt_id WHERE a.booking_id=?
                """, Integer.class, booking)).isOne();
        System.out.printf("%s SQL: one applied receipt and one ticket matching the browser, A01 SOLD to Lan%n", show.name());
    }

    private void runBrowser(Path clockFile) throws Exception {
        Path frontend = Path.of("..", "frontend").toAbsolutePath().normalize();
        int webPort;
        try (var socket = new ServerSocket(0, 1, InetAddress.getByName("127.0.0.1"))) {
            webPort = socket.getLocalPort();
        }
        Path output = scratch.resolve("playwright.log");
        var process = new ProcessBuilder("node", "node_modules/@playwright/test/cli.js", "test",
                "--config", "integration/supabase-web.config.ts")
                .directory(frontend.toFile()).redirectErrorStream(true).redirectOutput(output.toFile());
        var env = process.environment();
        env.keySet().removeIf(name -> name.startsWith("SPRING_") || name.startsWith("BOOKING_TEST_TOKEN_")
                || name.startsWith("SUPABASE_"));
        env.put("BOOKING_WEB_BASE_URL", "http://127.0.0.1:" + webPort);
        env.put("BACKEND_URL", "http://127.0.0.1:" + backendPort);
        env.put("BOOKING_WEB_GATEWAY_SECRET", GATEWAY_SECRET);
        env.put("BOOKING_WEB_EXPECTED_RUN", run);
        env.put("BOOKING_WEB_EMPTY_EVENT_ID", emptyEvent.toString());
        env.put("BOOKING_WEB_FIXTURE_CLOCK", clockFile.toString());
        env.put("BOOKING_WEB_EVIDENCE_DIR", scratch.toString());
        var browser = process.start();
        try {
            if (!browser.waitFor(8, TimeUnit.MINUTES)) throw new AssertionError("Playwright acceptance timed out");
            assertThat(browser.exitValue()).as("Playwright acceptance exit code").isZero();
        } finally {
            if (browser.isAlive()) {
                browser.descendants().forEach(ProcessHandle::destroyForcibly);
                browser.destroyForcibly().waitFor(20, TimeUnit.SECONDS);
            }
            String log = Files.readString(output);
            for (String name : List.of("BOOKING_WEB_LAN_EMAIL", "BOOKING_WEB_LAN_PASSWORD",
                    "BOOKING_WEB_MINH_EMAIL", "BOOKING_WEB_MINH_PASSWORD")) {
                String value = System.getenv(name);
                if (value != null && !value.isEmpty()) log = log.replace(value, "[redacted]");
            }
            System.out.print(log.replace(GATEWAY_SECRET, "[redacted]"));
        }
    }

    @AfterEach
    void cleanOnlyThisRun() {
        var sql = new NamedParameterJdbcTemplate(db);
        var args = new MapSqlParameterSource()
                .addValue("sessions", shows.stream().flatMap(show -> Stream.of(show.early(), show.late())).toList())
                .addValue("events", Stream.concat(shows.stream().map(Show::event), Stream.of(emptyEvent)).toList())
                .addValue("venues", shows.stream().map(Show::venue).toList())
                .addValue("prefix", run + "-%");
        var bookings = transactions.execute(tx -> {
            var ids = sql.queryForList("""
                    SELECT i.booking_id FROM booking_app.booking_items i
                    JOIN booking_app.session_seats s ON s.id=i.session_seat_id WHERE s.session_id IN (:sessions)
                    """, args, UUID.class);
            args.addValue("bookings", ids);
            sql.update("DELETE FROM booking_app.payment_reviews WHERE reference LIKE :prefix", args);
            sql.update("DELETE FROM booking_app.payment_receipts WHERE reference LIKE :prefix", args);
            if (!ids.isEmpty()) {
                sql.update("""
                        DELETE FROM booking_app.payment_reviews r USING booking_app.payment_receipts p,
                        booking_app.payment_attempts a
                        WHERE r.reference=p.reference AND p.attempt_id=a.id AND a.booking_id IN (:bookings)
                        """, args);
                sql.update("""
                        DELETE FROM booking_app.payment_receipts p USING booking_app.payment_attempts a
                        WHERE p.attempt_id=a.id AND a.booking_id IN (:bookings)
                        """, args);
                sql.update("DELETE FROM booking_app.payment_attempts WHERE booking_id IN (:bookings)", args);
                sql.update("DELETE FROM booking_app.tickets WHERE booking_id IN (:bookings)", args);
                sql.update("DELETE FROM booking_app.booking_items WHERE booking_id IN (:bookings)", args);
            }
            sql.update("DELETE FROM booking_app.session_seats WHERE session_id IN (:sessions)", args);
            sql.update("DELETE FROM booking_app.event_sessions WHERE id IN (:sessions)", args);
            sql.update("DELETE FROM booking_app.seats WHERE venue_id IN (:venues)", args);
            sql.update("DELETE FROM booking_app.events WHERE id IN (:events)", args);
            if (!ids.isEmpty()) sql.update("DELETE FROM booking_app.bookings WHERE id IN (:bookings)", args);
            return ids;
        });
        assertThat(sql.queryForObject("""
                SELECT (SELECT count(*) FROM booking_app.events WHERE id IN (:events))
                     + (SELECT count(*) FROM booking_app.event_sessions WHERE id IN (:sessions))
                     + (SELECT count(*) FROM booking_app.session_seats WHERE session_id IN (:sessions))
                     + (SELECT count(*) FROM booking_app.seats WHERE venue_id IN (:venues))
                     + (SELECT count(*) FROM booking_app.payment_receipts WHERE reference LIKE :prefix)
                     + (SELECT count(*) FROM booking_app.payment_reviews WHERE reference LIKE :prefix)
                """, args, Integer.class)).isZero();
        if (!bookings.isEmpty()) {
            assertThat(sql.queryForObject("""
                    SELECT (SELECT count(*) FROM booking_app.bookings WHERE id IN (:bookings))
                         + (SELECT count(*) FROM booking_app.booking_items WHERE booking_id IN (:bookings))
                         + (SELECT count(*) FROM booking_app.tickets WHERE booking_id IN (:bookings))
                         + (SELECT count(*) FROM booking_app.payment_attempts WHERE booking_id IN (:bookings))
                    """, args, Integer.class)).isZero();
        }
        System.out.printf("Cleanup %s: 0 remaining fixture rows (%d fixture orders removed)%n", run, bookings.size());
    }

    private static UUID subject(String variable) throws Exception {
        return UUID.fromString(SignedJWT.parse(required(variable)).getJWTClaimsSet().getSubject());
    }

    private static String required(String variable) {
        String value = System.getenv(variable);
        if (value == null || value.isBlank()) throw new IllegalArgumentException("Missing setting " + variable);
        return value;
    }
}
