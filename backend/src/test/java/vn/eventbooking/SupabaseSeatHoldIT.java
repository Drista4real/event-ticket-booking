package vn.eventbooking;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

import com.jayway.jsonpath.JsonPath;
import com.nimbusds.jwt.SignedJWT;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;

import static org.assertj.core.api.Assertions.assertThat;

/** Opt in with -Dtest=SupabaseSeatHoldIT on the designated development project. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class SupabaseSeatHoldIT {
    @DynamicPropertySource
    static void developmentProject(DynamicPropertyRegistry properties) {
        String ref = required("BOOKING_DEV_PROJECT_REF");
        String issuer = "https://" + ref + ".supabase.co/auth/v1";
        for (String prefix : List.of("SPRING_DATASOURCE_", "SPRING_FLYWAY_")) {
            URI db = URI.create(required(prefix + "URL").substring("jdbc:".length()));
            String username = required(prefix + (prefix.equals("SPRING_FLYWAY_") ? "USER" : "USERNAME"));
            boolean direct = ("db." + ref + ".supabase.co").equals(db.getHost());
            boolean pooler = db.getHost() != null && db.getHost().endsWith(".pooler.supabase.com")
                    && username.endsWith("." + ref) && db.getPort() == 5432;
            if (!(direct || pooler) || !"/postgres".equals(db.getPath())
                    || !List.of(db.getQuery() == null ? new String[0] : db.getQuery().split("&"))
                            .contains("sslmode=verify-full")) {
                throw new IllegalArgumentException("Check development project, database and TLS for " + prefix + "URL");
            }
        }
        required("BOOKING_TEST_TOKEN_A");
        required("BOOKING_TEST_TOKEN_B");
        properties.add("spring.security.oauth2.resourceserver.jwt.issuer-uri", () -> issuer);
        properties.add("spring.security.oauth2.resourceserver.jwt.jwk-set-uri", () -> issuer + "/.well-known/jwks.json");
    }

    @Autowired Flyway flyway;
    @Autowired JdbcTemplate jdbc;
    @Autowired TransactionTemplate transactions;
    @LocalServerPort int port;
    private final HttpClient client = HttpClient.newHttpClient();

    @Test
    void twoSupabaseCustomersCompeteForOneSeat() throws Exception {
        flyway.validate();
        String first = required("BOOKING_TEST_TOKEN_A");
        String second = required("BOOKING_TEST_TOKEN_B");
        UUID firstCustomer = subject(first);
        UUID secondCustomer = subject(second);
        assertThat(firstCustomer).isNotEqualTo(secondCustomer);

        UUID session = UUID.randomUUID();
        UUID seat = UUID.randomUUID();
        UUID inventory = UUID.randomUUID();
        transactions.executeWithoutResult(tx -> {
            jdbc.update("INSERT INTO booking_app.event_sessions VALUES (?, now() + interval '1 day', 'OPEN')", session);
            jdbc.update("INSERT INTO booking_app.seats (id, venue_id, seat_number) VALUES (?, ?, 'A01')", seat, UUID.randomUUID());
            jdbc.update("INSERT INTO booking_app.session_seats (id, session_id, seat_id, price) VALUES (?, ?, ?, 150000)",
                    inventory, session, seat);
        });
        try {
            var a = hold(session, seat, first);
            var b = hold(session, seat, second);
            CompletableFuture.allOf(a, b).join();
            var left = a.join();
            var right = b.join();
            assertThat(List.of(left.statusCode(), right.statusCode())).containsExactlyInAnyOrder(201, 409);
            boolean firstWon = left.statusCode() == 201;
            var winner = firstWon ? left : right;
            var loser = firstWon ? right : left;
            assertThat((String) JsonPath.read(loser.body(), "$.code")).isEqualTo("SEAT_HELD");
            UUID id = UUID.fromString(JsonPath.read(winner.body(), "$.bookingId"));
            assertThat((String) JsonPath.read(winner.body(), "$.seatNumber")).isEqualTo("A01");
            var own = booking(id, firstWon ? first : second);
            assertThat(own.statusCode()).isEqualTo(200);
            assertThat((String) JsonPath.read(own.body(), "$.bookingId")).isEqualTo(id.toString());
            assertThat((String) JsonPath.read(own.body(), "$.status")).isEqualTo("PENDING_PAYMENT");
            assertThat(booking(id, firstWon ? second : first).statusCode()).isEqualTo(404);
            assertThat(jdbc.queryForList("""
                    SELECT b.customer_id FROM booking_app.booking_items i
                    JOIN booking_app.bookings b ON b.id=i.booking_id
                    WHERE i.session_seat_id=?
                    """, UUID.class, inventory)).containsExactly(firstWon ? firstCustomer : secondCustomer);
            assertThat(jdbc.queryForObject("""
                    SELECT current_booking_id FROM booking_app.session_seats
                    WHERE id=? AND status='HELD'
                    """, UUID.class, inventory)).isEqualTo(id);
            System.out.printf("T012: winner=%s POST=201, other POST=409 SEAT_HELD; owner GET=200, "
                    + "other GET=404; one booking item, matching customer and HELD seat.%n", firstWon ? "A" : "B");
        } finally {
            transactions.executeWithoutResult(tx -> {
                List<UUID> ids = jdbc.queryForList("SELECT booking_id FROM booking_app.booking_items WHERE session_seat_id=?",
                        UUID.class, inventory);
                jdbc.update("DELETE FROM booking_app.booking_items WHERE session_seat_id=?", inventory);
                jdbc.update("DELETE FROM booking_app.session_seats WHERE id=?", inventory);
                ids.forEach(id -> jdbc.update("DELETE FROM booking_app.bookings WHERE id=?", id));
                jdbc.update("DELETE FROM booking_app.event_sessions WHERE id=?", session);
                jdbc.update("DELETE FROM booking_app.seats WHERE id=?", seat);
            });
        }
    }

    private CompletableFuture<HttpResponse<String>> hold(UUID session, UUID seat, String token) {
        var request = request("/sessions/" + session + "/holds", token).header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString("{\"seatId\":\"" + seat + "\"}")).build();
        return client.sendAsync(request, HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> booking(UUID id, String token) throws Exception {
        return client.send(request("/bookings/" + id, token).GET().build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpRequest.Builder request(String path, String token) {
        return HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/v1" + path))
                .header("Authorization", "Bearer " + token);
    }

    private static UUID subject(String token) throws Exception {
        return UUID.fromString(SignedJWT.parse(token).getJWTClaimsSet().getSubject());
    }

    private static String required(String name) {
        String value = System.getenv(name);
        if (value == null || value.isBlank()) throw new IllegalStateException("Set " + name);
        return value;
    }
}
