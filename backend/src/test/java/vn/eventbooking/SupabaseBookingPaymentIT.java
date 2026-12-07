package vn.eventbooking;

import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

import com.jayway.jsonpath.JsonPath;
import com.nimbusds.jwt.SignedJWT;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionTemplate;
import vn.eventbooking.payment.gateway.MockPaymentGateway;
import vn.eventbooking.payment.gateway.MockPaymentGateway.Outcome;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static vn.eventbooking.payment.gateway.MockPaymentGateway.Outcome.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "booking.expiry-cron=-")
class SupabaseBookingPaymentIT {
    private static final String SECRET = UUID.randomUUID().toString();
    private static final BigDecimal PRICE = new BigDecimal("150000.00");
    private final UUID session = UUID.randomUUID(), seat = UUID.randomUUID(), inventory = UUID.randomUUID();
    private final String lan = System.getenv("BOOKING_TEST_TOKEN_A"), minh = System.getenv("BOOKING_TEST_TOKEN_B");
    private final HttpClient client = HttpClient.newHttpClient();
    @Autowired JdbcTemplate db;
    @Autowired TransactionTemplate tx;
    @Autowired Flyway flyway;
    @LocalServerPort int port;
    @MockitoBean(name = "bookingClock") Clock clock;

    @DynamicPropertySource
    static void project(DynamicPropertyRegistry properties) {
        SupabaseSeatHoldIT.developmentProject(properties);
        properties.add("booking.mock-gateway.secret", () -> SECRET);
    }

    @BeforeEach
    void prepare() throws Exception {
        assertThat(subject(lan)).isNotEqualTo(subject(minh));
        flyway.validate();
        assertThat(flyway.info().applied()).filteredOn(migration -> migration.getVersion() != null)
                .extracting(migration -> migration.getVersion().getVersion())
                .contains("2", "3", "4");
        when(clock.instant()).thenReturn(Instant.now().truncatedTo(java.time.temporal.ChronoUnit.SECONDS));
        tx.executeWithoutResult(status -> {
            db.update("INSERT INTO booking_app.event_sessions VALUES (?, now()+interval '1 day','OPEN')", session);
            db.update("INSERT INTO booking_app.seats VALUES (?,?,'A01')", seat, UUID.randomUUID());
            db.update("INSERT INTO booking_app.session_seats(id,session_id,seat_id,price) VALUES (?,?,?,?)",
                    inventory, session, seat, PRICE);
        });
    }

    private String subject(String token) throws Exception {
        return SignedJWT.parse(token).getJWTClaimsSet().getSubject();
    }

    @AfterEach
    void cleanup() {
        tx.executeWithoutResult(status -> {
            var bookings = db.queryForList("SELECT booking_id FROM booking_app.booking_items WHERE session_seat_id=?", UUID.class, inventory);
            for (UUID booking : bookings) {
                var refs = db.queryForList("""
                        SELECT p.reference FROM booking_app.payment_receipts p JOIN booking_app.payment_attempts a ON a.id=p.attempt_id
                        WHERE a.booking_id=?
                        """, String.class, booking);
                for (String ref : refs) {
                    db.update("DELETE FROM booking_app.payment_reviews WHERE reference=?", ref);
                    db.update("DELETE FROM booking_app.payment_receipts WHERE reference=?", ref);
                }
                db.update("DELETE FROM booking_app.payment_attempts WHERE booking_id=?", booking);
                db.update("DELETE FROM booking_app.tickets WHERE booking_id=?", booking);
            }
            db.update("DELETE FROM booking_app.booking_items WHERE session_seat_id=?", inventory);
            db.update("DELETE FROM booking_app.session_seats WHERE id=?", inventory);
            bookings.forEach(id -> db.update("DELETE FROM booking_app.bookings WHERE id=?", id));
            db.update("DELETE FROM booking_app.event_sessions WHERE id=?", session);
            db.update("DELETE FROM booking_app.seats WHERE id=?", seat);
        });
        assertThat(db.queryForObject("""
                SELECT (SELECT count(*) FROM booking_app.event_sessions WHERE id=?)
                     + (SELECT count(*) FROM booking_app.seats WHERE id=?)
                     + (SELECT count(*) FROM booking_app.session_seats WHERE id=?)
                     + (SELECT count(*) FROM booking_app.payment_receipts WHERE reference LIKE ?)
                """, Integer.class, session, seat, inventory, session + "%")).isZero();
    }

    private HttpRequest.Builder request(String path) {
        return HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/v1/" + path))
                .timeout(Duration.ofSeconds(45)).header("Content-Type", "application/json");
    }

    private String send(HttpRequest request, int expected) throws Exception {
        var response = client.send(request, HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).as("%s %s", request.method(), request.uri().getPath()).isEqualTo(expected);
        return response.body();
    }

    private UUID hold(String token) throws Exception {
        String body = send(request("sessions/" + session + "/holds").header("Authorization", "Bearer " + token)
                .POST(HttpRequest.BodyPublishers.ofString("{\"seatId\":\"" + seat + "\"}")).build(), 201);
        return UUID.fromString(JsonPath.read(body, "$.bookingId"));
    }

    private String open(UUID booking, String token, String key, int expected) throws Exception {
        return send(request("bookings/" + booking + "/payments").header("Authorization", "Bearer " + token)
                .header("Idempotency-Key", key).POST(HttpRequest.BodyPublishers.noBody()).build(), expected);
    }

    private String summary(UUID booking, String token, int expected) throws Exception {
        return send(request("bookings/" + booking + "/payment-summary").header("Authorization", "Bearer " + token)
                .GET().build(), expected);
    }

    private void deliver(UUID booking, UUID attempt, String ref, Outcome outcome) throws Exception {
        var event = new MockPaymentGateway(SECRET, clock).result(ref, attempt, booking, PRICE, outcome);
        send(request("payment-gateway/results").header("X-Gateway-Signature", event.signature())
                .POST(HttpRequest.BodyPublishers.ofString(event.body())).build(), 200);
    }

    private void field(String body, String path, Object expected) {
        Object actual = JsonPath.read(body, path);
        assertThat(actual).as(path).isEqualTo(expected);
    }

    private void sold(UUID booking, int charges) throws Exception {
        String body = summary(booking, lan, 200);
        field(body, "$.bookingStatus", "CONFIRMED");
        field(body, "$.tickets.length()", 1);
        field(body, "$.tickets[0].seatId", seat.toString());
        field(body, "$.tickets[0].sessionId", session.toString());
        assertThat(db.queryForObject("""
                SELECT b.customer_id FROM booking_app.session_seats s JOIN booking_app.bookings b ON b.id=s.current_booking_id
                WHERE s.id=? AND s.status='SOLD' AND b.id=?
                """, UUID.class, inventory, booking)).isEqualTo(UUID.fromString(subject(lan)));
        assertThat(db.queryForObject("""
                SELECT count(*) FROM booking_app.payment_receipts p JOIN booking_app.payment_attempts a ON a.id=p.attempt_id
                WHERE a.booking_id=? AND p.outcome='SUCCESS'
                """, Integer.class, booking)).isEqualTo(charges);
        assertThat(db.queryForObject("SELECT count(*) FROM booking_app.payment_receipts WHERE applied_booking_id=?", Integer.class, booking)).isOne();
    }

    @Test
    void onTimePurchaseAndOwnerOnlyAccess() throws Exception {
        UUID booking = hold(lan);
        UUID attempt = UUID.fromString(JsonPath.read(open(booking, lan, "pay", 201), "$.attemptId"));
        open(booking, minh, "other", 404);
        summary(booking, minh, 404);
        deliver(booking, attempt, session.toString(), SUCCESS);
        deliver(booking, attempt, session.toString(), SUCCESS);
        sold(booking, 1);
    }

    @Test
    void expiredPendingThenLateChargePreservesNewHolder() throws Exception {
        UUID booking = hold(lan);
        String opened = open(booking, lan, "late", 201);
        UUID attempt = UUID.fromString(JsonPath.read(opened, "$.attemptId"));
        Instant deadline = Instant.parse(JsonPath.read(opened, "$.expiresAt"));
        when(clock.instant()).thenReturn(deadline);
        UUID newBooking = hold(minh);
        String pending = summary(booking, lan, 200);
        field(pending, "$.bookingStatus", "EXPIRED");
        field(pending, "$.attempts[0].attemptId", attempt.toString());
        field(pending, "$.attempts[0].status", "PENDING");
        field(pending, "$.tickets.length()", 0);
        field(pending, "$.reviews.length()", 0);
        open(booking, lan, "retry", 409);
        deliver(booking, attempt, session.toString(), SUCCESS);
        String late = summary(booking, lan, 200);
        field(late, "$.bookingStatus", "EXPIRED");
        field(late, "$.attempts[0].status", "SUCCESS");
        field(late, "$.tickets.length()", 0);
        field(late, "$.reviews[0].reason", "HOLD_EXPIRED");
        review("HOLD_EXPIRED", booking, session.toString());
        assertThat(db.queryForObject("SELECT current_booking_id FROM booking_app.session_seats WHERE id=? AND status='HELD'",
                UUID.class, inventory)).isEqualTo(newBooking);
        field(summary(newBooking, minh, 200), "$.bookingStatus", "PENDING_PAYMENT");
    }

    private void review(String reason, UUID booking, String reference) {
        // Exercise the operator grant on this database. Role and grants disappear on rollback.
        var admin = flyway.getConfiguration().getDataSource();
        var lookup = new JdbcTemplate(admin);
        new TransactionTemplate(new DataSourceTransactionManager(admin)).executeWithoutResult(status -> {
            String role = "review_test_" + session.toString().replace("-", "");
            lookup.execute("CREATE ROLE " + role + " NOLOGIN");
            lookup.execute("GRANT USAGE ON SCHEMA booking_app TO " + role);
            lookup.execute("GRANT SELECT ON booking_app.payment_reconciliation TO " + role);
            lookup.execute("GRANT " + role + " TO CURRENT_USER");
            lookup.execute("SET LOCAL ROLE " + role);
            assertThat(lookup.queryForObject("""
                    SELECT booking_id FROM booking_app.payment_reconciliation
                    WHERE reference=? AND reason=? AND amount=? AND currency='VND'
                    """, UUID.class, reference, reason, PRICE)).isEqualTo(booking);
            assertThat(lookup.queryForObject("""
                    SELECT has_table_privilege(current_user,'booking_app.payment_reconciliation','UPDATE')
                        OR has_table_privilege(current_user,'booking_app.payment_reviews','SELECT')
                    """, Boolean.class)).isFalse();
            status.setRollbackOnly();
        });
    }

    @Test
    void retryPendingReplayAndExcessPayment() throws Exception {
        UUID booking = hold(lan);
        String first = open(booking, lan, "first", 201);
        UUID failed = UUID.fromString(JsonPath.read(first, "$.attemptId"));
        deliver(booking, failed, session + "-failed", FAILED);
        String retry = open(booking, lan, "retry", 201);
        field(retry, "$.expiresAt", JsonPath.read(first, "$.expiresAt"));
        UUID attempt = UUID.fromString(JsonPath.read(retry, "$.attemptId"));
        deliver(booking, attempt, session + "-pending", PENDING);
        open(booking, lan, "third", 409);
        field(summary(booking, lan, 200), "$.tickets.length()", 0);
        deliver(booking, attempt, session + "-paid", SUCCESS);
        deliver(booking, attempt, session + "-paid", SUCCESS);
        deliver(booking, attempt, session + "-extra", SUCCESS);
        sold(booking, 2);
        review("EXTRA_PAYMENT", booking, session + "-extra");
    }
}
